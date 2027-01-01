// Summary of results and rows worth checking by hand. Usage: tsx scripts/review.ts
import { readFileSync, readdirSync } from 'node:fs';
import { buildRows } from '../src/lib/report';

const { rows } = buildRows(readdirSync('data/cache').map((f) => JSON.parse(readFileSync(`data/cache/${f}`, 'utf8'))));
const count = (k: (r: (typeof rows)[number]) => string) => JSON.stringify(rows.reduce<Record<string, number>>((a, r) => ({ ...a, [k(r)]: (a[k(r)] ?? 0) + 1 }), {}));
console.log('model', count((r) => r.model));
console.log('degree', count((r) => r.score.degreeGate), 'excel', count((r) => r.score.excelGate));
console.log('invoicing', count((r) => r.score.invoicing.rating), 'ar', count((r) => r.score.ar.rating), 'payroll', count((r) => r.score.payroll.rating));
console.log('no jobs found', rows.filter((r) => !r.facts.jobs.length).map((r) => r.file));
console.log('flagged instructions', rows.filter((r) => r.flags.some((f) => f.startsWith('Instruction'))).map((r) => `${r.file}: ${r.flags.find((f) => f.startsWith('Instruction'))}`));
console.log('duplicates', rows.filter((r) => r.flags.some((f) => f.startsWith('Possible'))).map((r) => r.file));
for (const r of rows.slice(0, 15)) {
  console.log(`\n#${r.rank} ${r.file} ${r.score.total} [${r.model.split('/')[1]}] gates ${r.score.degreeGate}/${r.score.excelGate}`);
  for (const [k, c] of Object.entries({ inv: r.score.invoicing, ar: r.score.ar, pay: r.score.payroll })) if (c.points) console.log(`  ${k} ${c.rating}: "${c.quote?.replace(/\s+/g, ' ').slice(0, 150)}"`);
}
