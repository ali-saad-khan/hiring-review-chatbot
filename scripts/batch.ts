// Extracts facts for every PDF in resumes/. Resumable: results are cached by file hash in data/cache.
// Usage: npm run batch -- [limit]
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extractFacts } from '../src/lib/extract';
import { MODELS, RateLimited } from '../src/lib/groq';
import { readPdf } from '../src/lib/pdf';

process.loadEnvFile('.env');
const limit = Number(process.argv[2] ?? Infinity);
const sleep = (s: number) => new Promise((r) => setTimeout(r, s * 1000));

const queue: { file: string; hash: string; text: string; tries: number }[] = [];
for (const file of readdirSync('resumes').sort()) {
  const bytes = readFileSync(`resumes/${file}`);
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (existsSync(`data/cache/${hash}.json`)) continue;
  const pdf = await readPdf(bytes);
  if (!pdf.ok) {
    console.log('UNREADABLE', file, pdf.reason);
    continue;
  }
  queue.push({ file, hash, text: pdf.text, tries: 0 });
}
queue.length = Math.min(queue.length, limit);
queue.sort((a, b) => a.text.length - b.text.length);
console.log(`${queue.length} to extract`);

let done = 0;
await Promise.all(
  // gpt-oss-20b mislabels duties, so it only joins when asked for (MODELS=...).
  (process.env.MODELS?.split(',') ?? MODELS.filter((m) => m !== 'openai/gpt-oss-20b')).map(async (model) => {
    const next = () => (model.startsWith('qwen') ? queue.shift() : queue.pop());
    for (let item = next(); item; item = next()) {
      const started = Date.now();
      try {
        const { facts, tokens } = await extractFacts(item.text, model);
        writeFileSync(`data/cache/${item.hash}.json`, JSON.stringify({ file: item.file, model, tokens, text: item.text, facts }, null, 1));
        console.log(`${++done} ok ${model} ${tokens}t ${item.file}`);
        // Stay under the per-minute token and request limits.
        await sleep(Math.max(0, Math.max(6.5, (tokens / 7500) * 60) - (Date.now() - started) / 1000));
      } catch (error) {
        queue.push(item);
        if (error instanceof RateLimited) {
          if (error.daily) {
            console.log(`${model}: daily limit reached: ${error.message.slice(0, 200)}`);
            return;
          }
          console.log(`${model}: rate limited, waiting ${error.retryAfter}s: ${error.message.match(/on [^:]*: Limit \d+[^.]*/)?.[0] ?? ''}`);
          await sleep(error.retryAfter + 1);
        } else {
          console.log(`fail ${model} ${item.file}: ${(error as Error).message.slice(0, 200)}`);
          if (++item.tries >= 3) queue.splice(queue.indexOf(item), 1);
          await sleep(15);
        }
      }
    }
  }),
);
console.log(`finished: ${done} extracted, ${queue.length} left`);
