'use client';

import { useState } from 'react';
import { Ask } from './ui/Ask';
import { CandidatePanel } from './ui/CandidatePanel';
import { Ranking } from './ui/Ranking';
import { UploadArea } from './ui/UploadArea';
import { useReview } from './ui/useReview';

export default function Page() {
  const review = useReview();
  const [view, setView] = useState<'ranking' | 'ask'>('ranking');
  const [open, setOpen] = useState('');
  const { rows, unreadable, duplicates, records, busy } = review;
  const selected = rows.find((r) => r.file === open);
  const loaded = rows.length > 0 || unreadable.length > 0;

  return (
    <>
      <header className="top">
        <div>
          <h1>Hiring review</h1>
          <p className="muted">Excel &amp; Cost Accountant. AI quotes the facts, code scores them, people decide.</p>
        </div>
        {loaded && (
          <div className="actions">
            <button onClick={review.clear} disabled={busy}>Clear all</button>
            <button className="primary" onClick={review.download} disabled={busy || !rows.length}>Download Excel</button>
          </div>
        )}
      </header>

      <main>
        <UploadArea review={review} />

        {(unreadable.length > 0 || duplicates.length > 0) && (
          <details className="skipped" open={unreadable.length + duplicates.length <= 5}>
            <summary>
              {unreadable.length} not assessed, never scored as zero{duplicates.length > 0 && ` · ${duplicates.length} duplicate(s)`}
            </summary>
            <ul>{[...unreadable, ...duplicates].map((u) => <li key={u.file}><strong>{u.file}</strong> {u.reason}</li>)}</ul>
          </details>
        )}

        {records.length > 0 && (
          <>
            <nav className="tabs" aria-label="View">
              <button aria-current={view === 'ranking'} onClick={() => setView('ranking')}>Ranking <span className="count">{rows.length}</span></button>
              <button aria-current={view === 'ask'} onClick={() => setView('ask')}>Ask questions</button>
            </nav>
            {/* Both stay mounted so filters and answers survive switching. */}
            <div hidden={view !== 'ranking'}><Ranking review={review} onOpen={setOpen} /></div>
            <div hidden={view !== 'ask'}><Ask review={review} onOpen={setOpen} /></div>
          </>
        )}
      </main>

      {selected && <CandidatePanel key={selected.file} row={selected} review={review} onClose={() => setOpen('')} />}
    </>
  );
}
