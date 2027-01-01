// Deterministic implementation of "Scoring Rules – Excel & Cost Accountant". No AI in this file.
import type { Degree, DutyType, ExcelEvidence, Facts, Job } from './types';

export const EVALUATION = { year: 2026, month: 12 };
export const MIN_MONTHS = 12;

export type Rating = 'Yes' | 'Maybe' | 'No';
export type Gate = 'Met' | 'Unverified' | 'Documented mismatch';

export interface Tenure {
  min: number | null;
  max: number | null;
  status: 'qualifies' | 'too_short' | 'unverified';
  label: string;
}

export interface CriterionResult {
  rating: Rating;
  points: number;
  reason: string;
  quote?: string;
  employer?: string;
  title?: string;
  section?: string;
}

export type Criterion = 'invoicing' | 'ar' | 'payroll' | 'degreeGate' | 'excelGate';

/** A person's override. The list is kept as the record of every change. */
export interface Correction {
  criterion: Criterion;
  from: string;
  to: string;
  reason: string;
  at: string;
}

export interface Score {
  invoicing: CriterionResult;
  ar: CriterionResult;
  arCombined: number;
  payroll: CriterionResult;
  vendorAp: Rating;
  vendorApEvidence: CriterionResult;
  degreeGate: Gate;
  excelGate: Gate;
  bothGates: boolean;
  total: number;
  excludedByTenure: string[];
}

/** Elapsed calendar months. A missing month gives a range instead of a guess. */
export function tenure(job: Job): Tenure {
  const start = job.start;
  const end = job.present ? { year: EVALUATION.year, month: EVALUATION.month } : job.end;
  if (!start.year || !end.year) {
    return { min: null, max: null, status: 'unverified', label: 'dates not stated' };
  }
  const span = (sm: number, em: number) => (end.year! - start.year!) * 12 + (em - sm);
  const min = Math.max(0, span(start.month ?? 12, end.month ?? 1));
  const max = Math.max(0, span(start.month ?? 1, end.month ?? 12));
  const status = min >= MIN_MONTHS ? 'qualifies' : max < MIN_MONTHS ? 'too_short' : 'unverified';
  const label = min === max ? `${min} months` : `between ${min} and ${max} months`;
  return { min, max, status, label };
}

const jobName = (j: Job) => `${j.title || 'Untitled role'} at ${j.employer || 'unnamed employer'}`;

interface Rule {
  name: string;
  full: number;
  yes: DutyType[];
  maybe: DutyType[];
  missingFact: string;
}

const RULES = {
  invoicing: {
    name: 'customer materials invoicing',
    full: 65,
    yes: ['invoicing_materials'],
    maybe: ['invoicing_unclear'],
    missingFact: 'unclear whether invoices included materials or covered labor/services only',
  },
  ar: {
    name: 'AR follow-through',
    full: 10,
    yes: ['ar_followthrough'],
    maybe: [],
    missingFact: '',
  },
  payroll: {
    name: 'payroll',
    full: 25,
    yes: ['payroll_hands_on'],
    maybe: ['payroll_adjacent'],
    missingFact: 'unclear whether the candidate processed payroll directly',
  },
  vendorAp: {
    name: 'vendor AP',
    full: 1, // displayed only, never added to the total
    yes: ['vendor_ap'],
    maybe: ['vendor_ap_unclear'],
    missingFact: 'vendor invoice work is only implied',
  },
} satisfies Record<string, Rule>;

/** Strongest rating from any single job. Jobs never stack. */
function rate(jobs: Job[], rule: Rule, excluded: string[]): CriterionResult {
  let best: CriterionResult = { rating: 'No', points: 0, reason: `No qualifying ${rule.name} found` };
  for (const job of jobs) {
    const yes = job.duties.find((d) => rule.yes.includes(d.type));
    const duty = yes ?? job.duties.find((d) => rule.maybe.includes(d.type));
    if (!duty) continue;

    const t = tenure(job);
    if (t.status === 'too_short') {
      excluded.push(`${rule.name}: ${jobName(job)} (${t.label}) excluded by tenure`);
      continue;
    }
    // Tenure that cannot be proven is never a full Yes.
    const rating: Rating = yes && t.status === 'qualifies' ? 'Yes' : 'Maybe';
    const missing = [
      yes ? '' : rule.missingFact,
      t.status === 'unverified' ? `job length not provable (${t.label})` : '',
    ].filter(Boolean).join('; ');
    const points = rating === 'Yes' ? rule.full : rule.full / 2;
    if (points > best.points) {
      best = {
        rating,
        points,
        reason: missing || `Documented in a job of ${t.label}`,
        quote: duty.quote,
        employer: job.employer,
        title: job.title,
        section: job.section,
      };
    }
  }
  return best;
}

export function degreeGate(degrees: Degree[]): Gate {
  const bachelors = degrees.filter((d) => d.level === 'bachelor' && d.completed);
  // The words of the degree decide, not the model's flag.
  if (bachelors.some((d) => /account(ing|ancy)/i.test(d.quote) && !/minor\s+(in\s+)?account|accounting\s+minor/i.test(d.quote))) {
    return 'Met';
  }
  // A mismatch needs a named field; a bare "Bachelor's degree" is unclear.
  const namedOtherField = bachelors.some(
    (d) => !/account/i.test(d.quote) && /(\bin\b|\bof\s+(business|commerce|finance|arts\s+in|science\s+in)|major)/i.test(d.quote),
  );
  return namedOtherField ? 'Documented mismatch' : 'Unverified';
}

const LOOKUPS = /\b[vxh]?[\s-]?look[\s-]?ups?\b|index[\s\-\/&+]*match/i;
const PIVOTS = /pivot/i;
const POWER_QUERY = /power\s?query/i;

export function excelGate(evidence: ExcelEvidence[]): Gate {
  if (evidence.some((e) => e.kind === 'does_not_use')) return 'Documented mismatch';
  const text = evidence.map((e) => e.quote).join(' \n ');
  if (POWER_QUERY.test(text)) return 'Met';
  if (PIVOTS.test(text) && LOOKUPS.test(text)) return 'Met';
  if (evidence.some((e) => e.kind === 'workflow')) return 'Met';
  return 'Unverified';
}

export function score(facts: Facts, corrections: Correction[] = []): Score {
  const excluded: string[] = [];
  const invoicing = rate(facts.jobs, RULES.invoicing, excluded);
  const ar = rate(facts.jobs, RULES.ar, excluded);
  const payroll = rate(facts.jobs, RULES.payroll, excluded);

  const vendorApEvidence = rate(facts.jobs, RULES.vendorAp, excluded);
  const vendorAp = vendorApEvidence.rating;

  const degree = degreeGate(facts.degrees);
  const excel = excelGate(facts.excel);
  const gates = { degreeGate: degree, excelGate: excel };
  const rated = { invoicing, ar, payroll };
  for (const c of corrections) {
    if (c.criterion === 'degreeGate' || c.criterion === 'excelGate') gates[c.criterion] = c.to as Gate;
    else {
      const rating = c.to as Rating;
      const full = RULES[c.criterion].full;
      rated[c.criterion] = { ...rated[c.criterion], rating, points: rating === 'Yes' ? full : rating === 'Maybe' ? full / 2 : 0, reason: `Reviewer correction: ${c.reason}` };
    }
  }
  const arCombined = rated.invoicing.points + rated.ar.points;
  return {
    invoicing: rated.invoicing,
    ar: rated.ar,
    arCombined,
    payroll: rated.payroll,
    vendorAp,
    vendorApEvidence,
    degreeGate: gates.degreeGate,
    excelGate: gates.excelGate,
    bothGates: gates.degreeGate === 'Met' && gates.excelGate === 'Met',
    total: Math.round((arCombined + rated.payroll.points) * 100) / 100,
    excludedByTenure: excluded,
  };
}

const SUFFIX = /^(jr|sr|ii|iii|iv|cpa|mba|cma|ea)\.?$/i;

export function lastName(name: string): string {
  const parts = name
    .replace(/\(.*?\)/g, ' ')
    .split(',')[0]
    .split(/\s+/)
    .filter((p) => p && !SUFFIX.test(p));
  return (parts.at(-1) ?? name).toLowerCase();
}

/** Both-gates group first, then total; ties share a rank (1, 2, 3, 3, 5). */
export function rank<T extends { name: string; score: Score }>(rows: T[]): (T & { rank: number })[] {
  const sorted = [...rows].sort(
    (a, b) =>
      Number(b.score.bothGates) - Number(a.score.bothGates) ||
      b.score.total - a.score.total ||
      lastName(a.name).localeCompare(lastName(b.name)) ||
      a.name.localeCompare(b.name),
  );
  let current = 0;
  return sorted.map((row, i) => {
    const prev = sorted[i - 1];
    if (!prev || prev.score.bothGates !== row.score.bothGates || prev.score.total !== row.score.total) current = i + 1;
    return { ...row, rank: current };
  });
}
