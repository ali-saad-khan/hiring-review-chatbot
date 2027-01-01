'use client';

import { useState } from 'react';
import type { Review } from './useReview';

export function UploadArea({ review }: { review: Review }) {
  const [over, setOver] = useState(false);
  const { progress, notice, rows, busy } = review;
  const compact = rows.length > 0;

  const take = (list: FileList | null) => review.upload([...(list ?? [])].filter((f) => /\.pdf$/i.test(f.name)));

  return (
    <div
      className={`drop ${over ? 'over' : ''} ${compact ? 'compact' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}
    >
      {progress ? (
        <div className="progress" role="status">
          <span>Reading resume {Math.min(progress.done + 1, progress.total)} of {progress.total}</span>
          <progress value={progress.done} max={progress.total} />
        </div>
      ) : (
        <>
          <div>
            <strong>{compact ? 'Add more resumes' : 'Drop PDF resumes here'}</strong>
            <p className="muted">{compact ? 'Drop PDFs here or choose files.' : 'Choose several at once. Each file is read, quoted and scored. Files that cannot be read are listed with the reason.'}</p>
          </div>
          <label className="button primary">
            Choose files
            <input type="file" accept="application/pdf" multiple disabled={busy} onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
          </label>
        </>
      )}
      {notice && <p className="notice" role="alert">{notice}</p>}
    </div>
  );
}
