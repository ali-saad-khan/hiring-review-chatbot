// Consistency of every row against the rules, plus receivables and degree judgements to eyeball. Usage: tsx scripts/check.ts
import { readFileSync, readdirSync } from 'node:fs';
import { buildRows } from '../src/lib/report';
import { lastName } from '../src/lib/scoring';

const records = readdirSync('data/cache').map((f) => JSON.parse(readFileSync(`data/cache/${f}`, 'utf8')));
const { rows } = buildRows(records);
const bad: string[] = [];
rows.forEach((r, i) => {
  const s = r.score;
  const p = rows[i - 1];
  if (s.total !== s.invoicing.points + s.ar.points + s.payroll.points) bad.push(`total ${r.file}`);
  if (p && !p.score.bothGates && s.bothGates) bad.push(`gate order ${r.file}`);
  if (p && p.score.bothGates === s.bothGates) {
    if (p.score.total < s.total) bad.push(`score order ${r.file}`);
    if (p.score.total === s.total && (p.rank !== r.rank || lastName(p.name) > lastName(r.name))) bad.push(`tie ${r.file} ${p.name}/${r.name}`);
  }
  if ((!p || p.rank !== r.rank) && r.rank !== i + 1) bad.push(`rank ${r.file}`);
});
console.log('rows', rows.length, 'rule violations', bad.length, bad.slice(0, 5));
const one = (s = '') => s.replace(/\s+/g, ' ').slice(0, 95);
console.log('== AR counted');
for (const r of rows) if (r.score.ar.points) console.log(`${r.score.ar.rating[0]} ${r.file.slice(0, -4)}: ${one(r.score.ar.quote)}`);
console.log('== AR zero but resume mentions it');
for (const r of rows) {
  const text = records.find((x) => x.file === r.file).text as string;
  const line = text.split('\n').find((l) => /accounts? receivable|\bA\/R\b|cash application|collections?\b|customer payments/i.test(l) && /(manag|process|appl|post|reconcil|collect|follow|handl|perform|maintain)\w*/i.test(l));
  if (line && !r.score.ar.points && !r.score.excludedByTenure.some((e) => e.startsWith('AR'))) console.log(`${r.file.slice(0, -4)}: ${one(line)}`);
}
console.log('== degree not Met but resume says accounting');
for (const r of rows) {
  const text = records.find((x) => x.file === r.file).text as string;
  const m = text.match(/(bachelor|b\.?b\.?a|b\.?s\b|b\.?a\b)[^\n]{0,60}account\w+|(major|concentration)[^\n]{0,20}account\w+/i);
  if (m && r.score.degreeGate !== 'Met') console.log(`${r.score.degreeGate[0]} ${r.file.slice(0, -4)}: ${one(m[0])} || ${one(r.facts.degrees.map((d) => `${d.level}:${d.quote}`).join(' ; '))}`);
}
