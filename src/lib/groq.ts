export const MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'] as const;

export class RateLimited extends Error {
  constructor(message: string, readonly retryAfter: number, readonly daily: boolean) {
    super(message);
  }
}

export function apiKey(): string {
  const key = (process.env.GROQ_API_KEY ?? '').trim().replace(/^["']|["']$/g, '');
  if (!key) throw new Error('GROQ_API_KEY is not set');
  return key;
}

export async function chatJson<T>(opts: {
  model: string;
  system: string;
  user: string;
  schema: object;
  name: string;
  maxTokens: number;
}): Promise<{ data: T; tokens: number }> {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: opts.model,
      temperature: 0,
      max_completion_tokens: opts.maxTokens,
      ...(opts.model.startsWith('openai/') ? { reasoning_effort: 'low' } : { reasoning_effort: 'none' }),
      messages: [
        { role: 'system', content: opts.system },
        { role: 'user', content: opts.user },
      ],
      response_format: { type: 'json_schema', json_schema: { name: opts.name, strict: true, schema: opts.schema } },
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 500);
    if (res.status === 429) {
      throw new RateLimited(body, Number(res.headers.get('retry-after') ?? 30), /per day|\(TPD\)|\(RPD\)/i.test(body));
    }
    throw new Error(`Groq ${res.status}: ${body}`);
  }
  const json = await res.json();
  return { data: JSON.parse(json.choices[0].message.content) as T, tokens: json.usage?.total_tokens ?? 0 };
}
