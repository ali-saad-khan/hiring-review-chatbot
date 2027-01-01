import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { extractFacts } from '@/lib/extract';
import { MODELS, RateLimited } from '@/lib/groq';
import { readPdf } from '@/lib/pdf';

export const maxDuration = 300;
const ORDER = [MODELS[0], MODELS[2], MODELS[1]];

export async function POST(request: Request) {
  const file = (await request.formData()).get('file');
  if (!(file instanceof File)) return Response.json({ error: 'No file' }, { status: 400 });
  const unreadable = (reason: string) => Response.json({ unreadable: { file: file.name, reason } });
  if (file.size > 4_000_000) return unreadable('File is larger than 4 MB');

  const bytes = new Uint8Array(await file.arrayBuffer());
  const hash = createHash('sha256').update(bytes).digest('hex');
  try {
    const cached = JSON.parse(await readFile(path.join(process.cwd(), 'data/cache', `${hash}.json`), 'utf8'));
    return Response.json({ record: { file: file.name, hash, model: cached.model, text: cached.text, facts: cached.facts } });
  } catch {
    // not extracted before
  }

  const pdf = await readPdf(bytes);
  if (!pdf.ok) return unreadable(pdf.reason);

  let retryAfter = 30;
  // The smallest model mislabels duties more often, so it is only the last resort.
  for (const model of ORDER) {
    try {
      const { facts } = await extractFacts(pdf.text, model);
      return Response.json({ record: { file: file.name, hash, model, text: pdf.text, facts } });
    } catch (error) {
      if (error instanceof RateLimited) retryAfter = Math.max(5, Math.min(retryAfter, error.retryAfter));
      else console.error(model, error);
    }
  }
  // Not the file's fault, so the browser retries instead of calling it unreadable.
  return Response.json({ error: 'The free AI quota is busy', retryAfter }, { status: 429 });
}
