'use client';

import { useEffect, useRef, useState } from 'react';
import type { CriterionResult, Criterion } from '@/lib/scoring';
import { Badge } from './Badge';
import type { Ranked, Review } from './useReview';

const RATINGS = ['Yes', 'Maybe', 'No'];
const GATES = ['Met', 'Unverified', 'Documented mismatch'];

function Quote({ text, source }: { text: string; source: string }) {
  return (
    <figure className="quote">
      <blockquote>{text}</blockquote>
      <figcaption>{source}</figcaption>
    </figure>
  );
}

const jobSource = (c: CriterionResult) => [c.section, c.title, c.employer].filter(Boolean).join(' · ');

function Correct({ current, options, onSave }: { current: string; options: string[]; onSave: (to: string, reason: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [failed, setFailed] = useState(false);
  if (!open) return <button className="link" onClick={() => { setTo(options.find((o) => o !== current)!); setOpen(true); }}>Correct</button>;
  return (
    <form
      className="correct"
      onSubmit={async (e) => {
        e.preventDefault();
        const saved = await onSave(to, reason.trim());
        setFailed(!saved);
        if (saved) { setOpen(false); setReason(''); }
      }}
    >
      <label>New value <select value={to} onChange={(e) => setTo(e.target.value)}>{options.filter((o) => o !== current).map((o) => <option key={o}>{o}</option>)}</select></label>
      <input type="text" required autoFocus aria-label="Reason for the change" placeholder="Reason (kept on record)" value={reason} onChange={(e) => setReason(e.target.value)} />
      <button className="primary" disabled={!reason.trim()}>Save correction</button>
      <button type="button" onClick={() => setOpen(false)}>Cancel</button>
      {failed && <span className="notice">Could not save. Try again.</span>}
    </form>
  );
}

export function CandidatePanel({ row, review, onClose }: { row: Ranked; review: Review; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  const s = row.score;
  const save = (key: Criterion, from: string) => (to: string, reason: string) => review.correct(row.file, key, from, to, reason);

  return (
    <dialog ref={dialog} className="panel" onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current?.close()} aria-label={row.name}>
      <div className="panel-body">
        <header>
          <div>
            <h2>{row.name}</h2>
            <p className="muted">Rank {row.rank} · {s.total.toFixed(2)} points · {row.file} · read by {row.model.split('/')[1]}</p>
          </div>
          <button onClick={() => dialog.current?.close()}>Close</button>
        </header>

        {row.flags.length > 0 && <ul className="flags">{row.flags.map((f) => <li key={f}>{f}</li>)}</ul>}

        {([['invoicing', 'Customer materials invoicing', s.invoicing], ['ar', 'AR follow-through', s.ar], ['payroll', 'Payroll', s.payroll]] as const).map(([key, label, c]) => (
          <section key={key}>
            <h3>{label} <Badge value={c.rating}>{c.rating} · {c.points.toFixed(2)}</Badge></h3>
            <p>{c.reason}</p>
            {c.quote && <Quote text={c.quote} source={jobSource(c)} />}
            <Correct current={c.rating} options={RATINGS} onSave={save(key, c.rating)} />
          </section>
        ))}

        <section>
          <h3>Vendor AP <span className="muted">(0 points)</span> <Badge value="plain">{s.vendorAp}</Badge></h3>
          {s.vendorApEvidence.quote && <Quote text={s.vendorApEvidence.quote} source={jobSource(s.vendorApEvidence)} />}
        </section>

        {([['degreeGate', 'Accounting degree', s.degreeGate, row.facts.degrees], ['excelGate', 'Advanced Excel', s.excelGate, row.facts.excel]] as const).map(([key, label, gate, found]) => (
          <section key={key}>
            <h3>{label} <Badge value={gate} /></h3>
            {gate === 'Unverified' && <p>A person needs to check this. It is not a rejection.</p>}
            {found.slice(0, 4).map((e, i) => <Quote key={i} text={e.quote} source={e.section ?? ''} />)}
            <Correct current={gate} options={GATES} onSave={save(key, gate)} />
          </section>
        ))}
      </div>
    </dialog>
  );
}
