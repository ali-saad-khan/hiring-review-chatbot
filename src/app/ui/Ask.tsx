'use client';

import { useState } from 'react';
import type { Answer, Claim } from '@/lib/ask';
import { Badge } from './Badge';
import { post, type Review } from './useReview';

const EXAMPLES = [
  'Who has at least 12 months issuing customer invoices for physical products?',
  'Who has an accounting degree and hands-on payroll?',
  'Who are the top 5 candidates?',
];

function ClaimItem({ claim, name }: { claim: Claim; name: string }) {
  return (
    <li>
      <p><Badge value={claim.label}>{claim.label}</Badge> {claim.claim.replace(`${name}: `, '')}</p>
      {claim.quote && (
        <figure className="quote">
          <blockquote>{claim.quote}</blockquote>
          <figcaption>{claim.file}{claim.section && ` · ${claim.section}`}</figcaption>
        </figure>
      )}
      {!claim.quote && <p className="muted">{claim.file}</p>}
    </li>
  );
}

export function Ask({ review, onOpen }: { review: Review; onOpen: (file: string) => void }) {
  const [question, setQuestion] = useState('');
  const [target, setTarget] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [asking, setAsking] = useState(false);
  const single = review.records.some((r) => r.file === target) ? target : '';

  async function ask(text: string) {
    setQuestion(text);
    setAsking(true);
    setAnswer(null);
    try {
      const res = await post('/api/ask', { question: text, records: review.records, unreadable: review.unreadable, file: single });
      const body = await res.json();
      setAnswer(res.ok ? body : { summary: body.error, claims: [] });
    } catch {
      setAnswer({ summary: 'The question could not be answered. Please try again.', claims: [] });
    } finally {
      setAsking(false);
    }
  }

  const nameOf = (file: string) => review.rows.find((r) => r.file === file)?.name ?? file;
  const groups = (claims: Claim[]) => [...new Set(claims.map((c) => c.file))].map((file) => ({ file, claims: claims.filter((c) => c.file === file) }));
  const all = answer ? groups(answer.claims) : [];
  const found = all.filter((g) => g.claims.some((c) => !c.label.startsWith('Not')));
  const missing = all.filter((g) => !found.includes(g));

  const group = (g: (typeof all)[number]) => (
    <article key={g.file}>
      <h3><button className="name" onClick={() => onOpen(g.file)}>{nameOf(g.file)}</button></h3>
      <ul>{g.claims.map((c, i) => <ClaimItem key={i} claim={c} name={nameOf(g.file)} />)}</ul>
    </article>
  );

  return (
    <div className="ask">
      <form onSubmit={(e) => { e.preventDefault(); ask(question); }}>
        <select aria-label="Which resumes" value={single} onChange={(e) => setTarget(e.target.value)}>
          <option value="">All resumes</option>
          {[...review.records].sort((a, b) => a.file.localeCompare(b.file)).map((r) => <option key={r.hash} value={r.file}>{r.file}</option>)}
        </select>
        <input type="text" aria-label="Question" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about one candidate or the whole batch" />
        <button className="primary" disabled={asking || review.busy || !question.trim()}>{asking ? 'Checking' : 'Ask'}</button>
      </form>

      {!answer && !asking && (
        <div className="examples">
          {EXAMPLES.map((e) => <button key={e} onClick={() => ask(e)}>{e}</button>)}
        </div>
      )}
      {asking && <div className="skeleton" role="status" aria-label="Checking the resumes"><span /><span /><span /></div>}
      {answer && (
        <div aria-live="polite">
          <p className="summary">{answer.summary}</p>
          {found.map(group)}
          {missing.length > 0 && (
            <details>
              <summary>Not found in reviewed documents ({missing.length})</summary>
              {missing.map(group)}
            </details>
          )}
        </div>
      )}
    </div>
  );
}
