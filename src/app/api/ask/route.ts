import { askBatch, askOne } from '@/lib/ask';
import { RateLimited } from '@/lib/groq';
import { asksPersonal, candidatesNamed } from '@/lib/who';

export const maxDuration = 120;

export async function POST(request: Request) {
  const { question, records, unreadable = [], file } = await request.json();
  if (typeof question !== 'string' || !question.trim() || !records?.length) {
    return Response.json({ error: 'Upload resumes and type a question' }, { status: 400 });
  }
  if (asksPersonal(question)) {
    return Response.json({ summary: 'Age, gender, nationality, photo and other personal details are ignored by this tool, so I do not answer questions about them.', claims: [] });
  }
  try {
    // A question that names one candidate is about that candidate, whatever the dropdown says.
    const selected = records.find((r: { file: string }) => r.file === file);
    const named = selected ? [] : candidatesNamed(question, records as { file: string; facts: { candidate_name: string } }[]);
    if (named.length > 1) {
      return Response.json({ summary: `Several candidates match that name: ${named.map((r) => r.file).join(', ')}. Choose one in the list and ask again.`, claims: [] });
    }
    const target = selected ?? records.find((r: { file: string }) => r.file === named[0]?.file);
    return Response.json(target ? await askOne(question.slice(0, 500), target) : await askBatch(question.slice(0, 500), records, unreadable));
  } catch (error) {
    console.error(error);
    const busy = error instanceof RateLimited;
    return Response.json({ error: busy ? 'The free AI quota is busy, try again in a minute' : 'Could not answer that question' }, { status: busy ? 429 : 500 });
  }
}
