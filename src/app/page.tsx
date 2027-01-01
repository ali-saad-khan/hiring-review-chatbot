'use client';

import { useState } from 'react';
import type { Answer } from '@/lib/ask';
import type { Record_, Row, Unreadable } from '@/lib/report';

type Loaded = Record_ & { hash: string };
type Ranked = Row & { rank: number };
const sleep = (s: number) => new Promise((r) => setTimeout(r, s * 1000));
const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export default function Page() {
  const [records, setRecords] = useState<Loaded[]>([]);
  const [unreadable, setUnreadable] = useState<Unreadable[]>([]);
  const [rows, setRows] = useState<Ranked[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState('');
  const [target, setTarget] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [asking, setAsking] = useState(false);

  async function extract(file: File): Promise<{ record?: Loaded; unreadable?: Unreadable }> {
    for (let attempt = 1; attempt <= 8; attempt++) {
      const body = new FormData();
      body.append('file', file);
      const res = await fetch('/api/extract', { method: 'POST', body });
      if (res.ok) return res.json();
      if (res.status !== 429) break;
      const { retryAfter = 30 } = await res.json();
      setStatus(`AI quota busy, retrying ${file.name} in ${retryAfter}s`);
      await sleep(retryAfter);
    }
    return { unreadable: { file: file.name, reason: 'Not processed: the AI service did not respond. Upload it again later.' } };
  }

  async function upload(files: File[]) {
    setBusy(true);
    const loaded = [...records];
    let failed = [...unreadable];
    for (const [i, file] of files.entries()) {
      setStatus(`Reading ${i + 1} of ${files.length}: ${file.name}`);
      const result = await extract(file);
      failed = failed.filter((u) => u.file !== file.name);
      if (result.unreadable) failed.push(result.unreadable);
      if (result.record) {
        const same = loaded.find((r) => r.hash === result.record!.hash);
        if (same) failed.push({ file: file.name, reason: `Duplicate of ${same.file}, counted once` });
        else loaded.push(result.record);
      }
      setRecords([...loaded]);
      setUnreadable([...failed]);
    }
    const report = await (await post('/api/report', { records: loaded })).json();
    setRows(report.rows);
    setUnreadable([...failed, ...report.unreadable]);
    setStatus('');
    setBusy(false);
  }

  async function download() {
    const blob = await (await post('/api/export', { records, unreadable })).blob();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'ranking.xlsx';
    link.click();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setAsking(true);
    setAnswer(null);
    const res = await post('/api/ask', { question, records, unreadable, file: target });
    const body = await res.json();
    setAnswer(res.ok ? body : { summary: body.error, claims: [] });
    setAsking(false);
  }

  const item = (c: Answer['claims'][number], i: number) => (
    <li key={i}>
      <b className={c.label.split(' ')[0]}>{c.label}</b> · {c.claim}
      <div className="muted">{c.file}{c.section && `, ${c.section}`}</div>
      {c.quote && <blockquote>“{c.quote}”</blockquote>}
    </li>
  );

  return (
    <main>
      <h1>Hiring review: Excel &amp; Cost Accountant</h1>
      <div className="muted">AI extracts facts with quotes. Code calculates every score and rank. People make the hiring decisions.</div>

      <section>
        <h2>1. Upload resumes (PDF)</h2>
        <div className="row">
          <input type="file" accept="application/pdf" multiple disabled={busy} onChange={(e) => { upload([...(e.target.files ?? [])]); e.target.value = ''; }} />
          <span className="muted">{status || `${records.length} read, ${unreadable.length} not assessed`}</span>
        </div>
        {unreadable.length > 0 && (
          <>
            <h2 style={{ marginTop: 12 }}>Not assessed (never scored as zero)</h2>
            <ul>{unreadable.map((u) => <li key={u.file}><b>{u.file}</b>: {u.reason}</li>)}</ul>
          </>
        )}
      </section>

      {rows.length > 0 && (
        <section>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2>2. Ranking (both gates first, then total)</h2>
            <button onClick={download} disabled={busy}>Download Excel</button>
          </div>
          <div className="scroll">
            <table>
              <thead><tr>{['#', 'Candidate', 'Invoicing', 'AR', 'AR total', 'Payroll', 'Vendor AP', 'Degree', 'Excel', 'Total'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.file}>
                    <td>{r.rank}</td>
                    <td>
                      <details>
                        <summary>{r.name}</summary>
                        <div className="muted">{r.file} · read by {r.model}</div>
                        {[['Invoicing', r.score.invoicing], ['AR', r.score.ar], ['Payroll', r.score.payroll]].map(([label, c]) => {
                          const x = c as Ranked['score']['ar'];
                          return (
                            <div key={label as string}>
                              <b>{label as string}:</b> {x.reason}
                              {x.quote && <blockquote>“{x.quote}” ({x.section}: {x.title}, {x.employer})</blockquote>}
                            </div>
                          );
                        })}
                        {r.flags.map((f) => <div key={f} className="muted">⚑ {f}</div>)}
                      </details>
                    </td>
                    <td className={r.score.invoicing.rating}>{r.score.invoicing.rating} {r.score.invoicing.points.toFixed(2)}</td>
                    <td className={r.score.ar.rating}>{r.score.ar.rating} {r.score.ar.points.toFixed(2)}</td>
                    <td>{r.score.arCombined.toFixed(2)}</td>
                    <td className={r.score.payroll.rating}>{r.score.payroll.rating} {r.score.payroll.points.toFixed(2)}</td>
                    <td>{r.score.vendorAp}</td>
                    <td className={r.score.degreeGate}>{r.score.degreeGate}</td>
                    <td className={r.score.excelGate}>{r.score.excelGate}</td>
                    <td><b>{r.score.total.toFixed(2)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {records.length > 0 && (
        <section>
          <h2>3. Ask about the resumes</h2>
          <form className="row" onSubmit={submit}>
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">All resumes</option>
              {[...records].sort((a, b) => a.file.localeCompare(b.file)).map((r) => <option key={r.hash} value={r.file}>{r.file}</option>)}
            </select>
            <input type="text" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Who has at least 12 months issuing customer invoices for physical products?" />
            <button className="primary" disabled={asking || busy || !question.trim()}>{asking ? 'Checking…' : 'Ask'}</button>
          </form>
          {answer && (
            <>
              <p>{answer.summary}</p>
              <ul>{answer.claims.filter((c) => !c.label.startsWith('Not')).map(item)}</ul>
              {answer.claims.some((c) => c.label.startsWith('Not')) && (
                <details>
                  <summary>Not found in reviewed documents ({answer.claims.filter((c) => c.label.startsWith('Not')).length})</summary>
                  <ul>{answer.claims.filter((c) => c.label.startsWith('Not')).map(item)}</ul>
                </details>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}
