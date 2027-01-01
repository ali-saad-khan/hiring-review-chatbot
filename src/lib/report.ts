// Turns extracted records into ranked rows and the Excel workbook.
import ExcelJS from 'exceljs';
import { rank, score, tenure, type Correction, type CriterionResult, type Score } from './scoring';
import type { Facts } from './types';
import { normalise, suspiciousText, verify } from './verify';

export interface Record_ {
  file: string;
  model: string;
  text: string;
  facts: Facts;
  corrections?: Correction[];
}

export interface Unreadable {
  file: string;
  reason: string;
}

export interface Row {
  file: string;
  name: string;
  model: string;
  facts: Facts;
  score: Score;
  flags: string[];
  corrections: Correction[];
}

export function buildRows(records: Record_[]) {
  const unreadable: Unreadable[] = [];
  const rows: Row[] = [];
  for (const record of records) {
    const { facts, dropped } = verify(record.facts, record.text);
    if (!facts.is_resume) {
      unreadable.push({ file: record.file, reason: 'The document does not appear to be a resume' });
      continue;
    }
    const flags: string[] = [];
    const tricks = suspiciousText(record.text);
    if (tricks.length) flags.push(`Instruction-like text ignored: "${tricks.join('", "')}"`);
    if (dropped.length) flags.push(`${dropped.length} unsupported AI claim(s) discarded`);
    const corrections = record.corrections ?? [];
    const s = score(facts, corrections);
    flags.push(...corrections.map((c) => `Reviewer changed ${c.criterion} from ${c.from} to ${c.to}: ${c.reason} (${c.at})`));
    flags.push(...s.excludedByTenure);
    // A possible miss by the model is shown for a person to check, never scored.
    for (const [label, result, mention] of [
      ['payroll', s.payroll, /(process|prepar|run|administer|reconcil)\w*[^.\n]{0,30}payroll|payroll (processing|analyst|administrator|specialist|clerk)/i],
      ['receivables', s.ar, /accounts? receivable|\bA\/R\b|cash application/i],
      ['customer invoicing', s.invoicing, /(customer|client|sales) invoic|invoic\w* (to )?(customers|clients)/i],
    ] as const) {
      if (!result.points && mention.test(record.text)) flags.push(`Check by hand: resume mentions ${label}, but no qualifying duty was read in a job of 12 months or more`);
    }
    const inResume = facts.candidate_name && normalise(record.text).includes(normalise(facts.candidate_name));
    rows.push({
      file: record.file,
      name: inResume ? facts.candidate_name : record.file.replace(/\.pdf$/i, ''),
      model: record.model,
      facts,
      score: s,
      flags,
      corrections,
    });
  }
  for (const row of rows) {
    const twins = rows.filter((o) => o !== row && normalise(o.name) === normalise(row.name));
    if (twins.length) row.flags.unshift(`Possible duplicate of ${twins.map((t) => t.file).join(', ')}`);
  }
  return { rows: rank(rows), unreadable };
}

const RULES_TEXT: [string, string][] = [
  ['Evaluation date', 'December 16, 2026 for ongoing ("Present") jobs'],
  ['Customer materials invoicing (65)', 'Personally prepared or issued customer invoices for physical products or materials. Labor, rent or service-only billing earns 0. Unclear goods = Maybe.'],
  ['AR follow-through (10)', 'Customer account reconciliation, cash application or collections. GL/bank reconciliation and vendor work do not count.'],
  ['Payroll (25)', 'Direct, hands-on payroll. Tax support or oversight only = Maybe.'],
  ['Ratings', 'Yes = full points, Maybe = half (missing fact stated), No = 0'],
  ['Tenure', 'One job of at least 12 elapsed calendar months. Short jobs are never added together.'],
  ['Year-only dates (assumption)', 'Month numbers are not guessed. If a job cannot be proven to last 12 months, its duty is rated Maybe at most.'],
  ['Combining jobs', 'Strongest rating from any single job. No stacking.'],
  ['Vendor AP', 'Displayed, 0 points'],
  ['Accounting degree gate', 'Met: completed bachelor\'s naming Accounting. Mismatch: bachelor\'s naming another field. Otherwise Unverified.'],
  ['Advanced Excel gate', 'Met: Power Query, PivotTables with advanced lookups, or a described Excel build. Generic mention = Unverified (assumption: one lone technique is also Unverified).'],
  ['Ranking', 'Both gates met first, then total. Ties share a rank, listed by last name; the next rank skips.'],
  ['Division of work', 'AI extracts jobs, dates and quoted duties. Code verifies each quote against the resume and calculates every rating, gate, total and rank.'],
];

export async function toWorkbook(rows: (Row & { rank: number })[], unreadable: Unreadable[]) {
  const book = new ExcelJS.Workbook();
  const sheet = (name: string, columns: [string, number][]) => {
    const ws = book.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = columns.map(([header, width]) => ({ header, width }));
    ws.getRow(1).font = { bold: true };
    return ws;
  };

  const ranking = sheet('Ranking', [['Rank', 6], ['Candidate', 28], ['Resume file', 32], ['Materials invoicing', 18], ['AR follow-through', 17], ['Combined AR (75)', 16], ['Payroll (25)', 12], ['Vendor AP (0 pts)', 15], ['Accounting degree', 20], ['Advanced Excel', 20], ['Total', 8], ['Notes / missing facts', 90]]);
  const cell = (c: CriterionResult) => `${c.rating} (${c.points.toFixed(2)})`;
  for (const r of rows) {
    const s = r.score;
    const missing = [s.invoicing, s.ar, s.payroll].filter((c) => c.rating === 'Maybe').map((c) => c.reason);
    ranking.addRow([r.rank, r.name, r.file, cell(s.invoicing), cell(s.ar), s.arCombined, cell(s.payroll), s.vendorAp, s.degreeGate, s.excelGate, s.total, [...missing, ...r.flags].join(' | ')]).getCell(11).numFmt = '0.00';
  }
  ranking.getColumn(6).numFmt = '0.00';
  ranking.autoFilter = `A1:L${rows.length + 1}`;

  const evidence = sheet('Evidence', [['Candidate', 28], ['Resume file', 32], ['Criterion', 22], ['Employer', 30], ['Job title', 30], ['Dates as written', 30], ['Calculated tenure', 24], ['Section', 22], ['Quote from resume', 100], ['Tenure status', 22]]);
  for (const r of rows) {
    for (const job of r.facts.jobs) {
      for (const duty of job.duties) {
        evidence.addRow([r.name, r.file, duty.type.replaceAll('_', ' '), job.employer, job.title, `${job.start.raw} – ${job.present ? 'Present' : job.end.raw}`, tenure(job).label, job.section, duty.quote, { qualifies: 'meets 12 months', too_short: 'excluded by tenure', unverified: '12 months not provable' }[tenure(job).status]]);
      }
    }
    for (const d of r.facts.degrees) evidence.addRow([r.name, r.file, 'degree', '', '', '', '', d.section, d.quote]);
    for (const c of r.corrections) evidence.addRow([r.name, r.file, `reviewer correction: ${c.criterion}`, '', '', c.at, '', '', `${c.from} -> ${c.to}: ${c.reason}`]);
    for (const e of r.facts.excel) evidence.addRow([r.name, r.file, `excel (${e.kind})`, '', '', '', '', e.section, e.quote]);
  }

  const rules = sheet('Scoring Rules', [['Rule', 36], ['How it is applied', 140]]);
  for (const line of RULES_TEXT) rules.addRow(line).alignment = { wrapText: true, vertical: 'top' };

  // The brief asks for three tabs, so unreadable files are listed below the ranking.
  if (unreadable.length) {
    ranking.addRow([]);
    ranking.addRow(['', 'Not assessed (never scored as zero)']).font = { bold: true };
    for (const u of unreadable) ranking.addRow(['', '', u.file, u.reason]);
  }

  return book.xlsx.writeBuffer();
}
