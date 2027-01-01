// Prints extracted facts, computed score and dropped quotes. Usage: tsx scripts/inspect.ts [name part] [--text]
import { readFileSync, readdirSync } from 'node:fs';
import { score } from '../src/lib/scoring';
import { verify } from '../src/lib/verify';

const want = process.argv[2] ?? '';
for (const f of readdirSync('data/cache')) {
  const r = JSON.parse(readFileSync(`data/cache/${f}`, 'utf8'));
  if (!r.file.includes(want)) continue;
  const { facts, dropped } = verify(r.facts, r.text);
  const s = score(facts);
  console.log(`\n=== ${r.file} [${r.model}] total ${s.total} inv ${s.invoicing.rating} ar ${s.ar.rating} pay ${s.payroll.rating} ap ${s.vendorAp} degree ${s.degreeGate} excel ${s.excelGate}`);
  for (const j of facts.jobs) console.log(`  ${j.title} | ${j.employer} | ${j.start.raw} - ${j.present ? 'Present' : j.end.raw} | ${j.duties.map((d) => `${d.type}: "${d.quote.slice(0, 90)}"`).join(' ; ')}`);
  console.log('  degrees:', facts.degrees.map((d) => d.quote).join(' | '), '\n  excel:', facts.excel.map((e) => `${e.kind}: ${e.quote.slice(0, 80)}`).join(' | '));
  if (dropped.length) console.log('  DROPPED:', dropped.map((d) => d.slice(0, 80)));
  if (process.argv.includes('--text')) console.log('--- TEXT ---\n' + r.text);
}
