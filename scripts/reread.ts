// Second reading of named resumes with the stronger model; findings from both readings are combined.
// Usage: tsx scripts/reread.ts "Name.pdf" ...
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extractFacts, merge } from '../src/lib/extract';

process.loadEnvFile('.env');
for (const f of readdirSync('data/cache')) {
  const record = JSON.parse(readFileSync(`data/cache/${f}`, 'utf8'));
  if (!process.argv.includes(record.file)) continue;
  for (const model of (process.env.MODELS?.split(',') ?? ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'])) {
    try {
      const { facts } = await extractFacts(record.text, model);
      writeFileSync(`data/cache/${f}`, JSON.stringify({ ...record, reread: model, facts: merge([record.facts, facts]) }, null, 1));
      console.log('reread', model, record.file);
      break;
    } catch (error) {
      console.log('failed', model, record.file, (error as Error).message.slice(0, 120));
    }
  }
  await new Promise((r) => setTimeout(r, 20_000));
}
