// Readings that look failed: the text clearly describes a scored duty in dated work, yet nothing was found.
import { readFileSync, readdirSync } from 'node:fs';
import { buildRows } from '../src/lib/report';

const records = readdirSync('data/cache').map((f) => JSON.parse(readFileSync(`data/cache/${f}`, 'utf8')));
const { rows } = buildRows(records);
for (const r of rows) {
  const record = records.find((x) => x.file === r.file);
  const text = record.text as string;
  const jobs = r.facts.jobs;
  const undated = jobs.filter((j) => !j.start.year).length;
  const years = (text.match(/\b(19|20)\d{2}\b/g) ?? []).length;
  const duties = jobs.reduce((n, j) => n + j.duties.length, 0);
  const signals = (text.match(/payroll|invoic|accounts? receivable|collections/gi) ?? []).length;
  const why = !jobs.length ? 'no jobs' : undated === jobs.length && years >= 2 ? 'no dates read' : !duties && signals >= 3 ? `no duties, ${signals} mentions` : '';
  if (why) console.log(`${r.file} | ${why} | ${jobs.length} jobs | ${record.model.split('/')[1]}`);
}
