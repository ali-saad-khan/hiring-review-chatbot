import { askBatch, askOne } from '@/lib/ask';
import { RateLimited } from '@/lib/groq';

export const maxDuration = 120;

export async function POST(request: Request) {
  const { question, records, unreadable = [], file } = await request.json();
  if (typeof question !== 'string' || !question.trim() || !records?.length) {
    return Response.json({ error: 'Upload resumes and type a question' }, { status: 400 });
  }
  try {
    // A question that names one candidate is about that candidate, whatever the dropdown says.
    const asked = question.toLowerCase();
    const named = records.filter((r: { facts: { candidate_name: string } }) => r.facts.candidate_name.length > 4 && asked.includes(r.facts.candidate_name.toLowerCase()));
    const target = records.find((r: { file: string }) => r.file === file) ?? (named.length === 1 ? named[0] : undefined);
    return Response.json(target ? await askOne(question.slice(0, 500), target) : await askBatch(question.slice(0, 500), records, unreadable));
  } catch (error) {
    console.error(error);
    const busy = error instanceof RateLimited;
    return Response.json({ error: busy ? 'The free AI quota is busy, try again in a minute' : 'Could not answer that question' }, { status: busy ? 429 : 500 });
  }
}
