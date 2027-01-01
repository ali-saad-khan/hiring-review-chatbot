// Every invoicing and payroll quote, plus text the extraction may have missed. Usage: tsx scripts/audit.ts
import { readFileSync, readdirSync } from 'node:fs';
import { buildRows } from '../src/lib/report';

const records = readdirSync('data/cache').map((f) => JSON.parse(readFileSync(`data/cache/${f}`, 'utf8')));
const { rows } = buildRows(records);
const one = (s = '') => s.replace(/\s+/g, ' ').slice(0, 130);
for (const key of ['invoicing', 'payroll'] as const) {
  console.log(`\n== ${key}`);
  for (const r of rows) {
    const c = r.score[key];
    if (c.points) console.log(`${c.rating[0]} ${r.file.slice(0, -4)}: ${one(c.quote)}`);
  }
}
console.log('\n== possible misses');
for (const r of rows) {
  const text = records.find((x) => x.file === r.file).text as string;
  const lines = text.split('\n');
  const inv = lines.find((l) => /(customer|client|sales)\b.{0,30}invoic|invoic\w*.{0,30}(customer|client)|(prepar|generat|issu|creat|process)\w* (\w+ )?(sales |customer )?invoices/i.test(l) && !/vendor|supplier|payable/i.test(l));
  if (inv && !r.score.invoicing.points && !r.score.excludedByTenure.some((e) => e.startsWith('customer'))) console.log(`INV ${r.file.slice(0, -4)}: ${one(inv)}`);
  const pay = lines.find((l) => /(process|prepar|run|ran|administer)\w*.{0,30}payroll/i.test(l));
  if (pay && !r.score.payroll.points && !r.score.excludedByTenure.some((e) => e.startsWith('payroll'))) console.log(`PAY ${r.file.slice(0, -4)}: ${one(pay)}`);
  const xl = lines.find((l) => /pivot|[vxh][ -]?look[ -]?up|index[ -/&]*match|power ?query/i.test(l));
  if (xl && r.score.excelGate === 'Unverified') console.log(`XL  ${r.file.slice(0, -4)}: ${one(xl)}`);
}
