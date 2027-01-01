// Writes output/ranking.xlsx from data/cache. Usage: tsx scripts/export.ts
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { readPdf } from '../src/lib/pdf';
import { buildRows, toWorkbook, type Record_, type Unreadable } from '../src/lib/report';

const records: Record_[] = [];
const missing: Unreadable[] = [];
for (const file of readdirSync('resumes').sort()) {
  const bytes = readFileSync(`resumes/${file}`);
  const path = `data/cache/${createHash('sha256').update(bytes).digest('hex')}.json`;
  if (existsSync(path)) {
    records.push({ ...JSON.parse(readFileSync(path, 'utf8')), file });
  } else {
    const pdf = await readPdf(bytes);
    missing.push({ file, reason: pdf.ok ? 'Not processed yet' : pdf.reason });
  }
}
const { rows, unreadable } = buildRows(records);
writeFileSync('output/ranking.xlsx', Buffer.from(await toWorkbook(rows, [...unreadable, ...missing])));
console.log(`${rows.length} ranked, ${unreadable.length + missing.length} not assessed, ${rows.filter((r) => r.score.bothGates).length} meet both gates`);
