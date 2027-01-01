import { askBatch, askOne } from '@/lib/ask';
import { RateLimited } from '@/lib/groq';

export const maxDuration = 120;

export async function POST(request: Request) {
  const { question, records, unreadable = [], file } = await request.json();
  if (typeof question !== 'string' || !question.trim() || !records?.length) {
    return Response.json({ error: 'Upload resumes and type a question' }, { status: 400 });
  }
  try {
    const target = records.find((r: { file: string }) => r.file === file);
    return Response.json(target ? await askOne(question.slice(0, 500), target) : await askBatch(question.slice(0, 500), records, unreadable));
  } catch (error) {
    console.error(error);
    const busy = error instanceof RateLimited;
    return Response.json({ error: busy ? 'The free AI quota is busy, try again in a minute' : 'Could not answer that question' }, { status: busy ? 429 : 500 });
  }
}
