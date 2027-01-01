'use client';

import { useEffect, useState } from 'react';
import type { Answer } from '@/lib/ask';
import type { Record_, Row, Unreadable } from '@/lib/report';
import type { Criterion } from '@/lib/scoring';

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

  const [duplicates, setDuplicates] = useState<Unreadable[]>([]);
  const [restored, setRestored] = useState(false);

  // Keeps this tab's work across a refresh; closing the tab forgets it.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('review') ?? 'null');
      if (saved) {
        setRecords(saved.records);
        setUnreadable(saved.unreadable);
        setDuplicates(saved.duplicates);
        setRows(saved.rows);
      }
    } catch {
      // nothing usable saved
    }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored || busy) return;
    try {
      sessionStorage.setItem('review', JSON.stringify({ records, unreadable, duplicates, rows }));
    } catch {
      // too large to keep; the page still works
    }
  }, [restored, busy, records, unreadable, duplicates, rows]);

  function clear() {
    setRecords([]);
    setUnreadable([]);
    setDuplicates([]);
    setRows([]);
    setAnswer(null);
    setTarget('');
    setQuestion('');
  }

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
    setAnswer(null);
    const loaded = [...records];
    let failed = [...unreadable];
    let repeated = [...duplicates];
    try {
      for (const [i, file] of files.entries()) {
        setStatus(`Reading ${i + 1} of ${files.length}: ${file.name}`);
        const result = await extract(file).catch(() => ({ unreadable: { file: file.name, reason: 'Not processed: the connection failed. Upload it again.' } }) as Awaited<ReturnType<typeof extract>>);
        failed = failed.filter((u) => u.file !== file.name);
        repeated = repeated.filter((u) => u.file !== file.name);
        if (result.unreadable) failed.push(result.unreadable);
        if (result.record) {
          const record = result.record;
          const same = loaded.find((r) => r.hash === record.hash);
          if (same) {
            // Uploading the very same file again changes nothing.
            if (same.file !== record.file) repeated.push({ file: record.file, reason: `Same file as ${same.file}, counted once` });
          } else {
            let name = record.file;
            for (let n = 2; loaded.some((r) => r.file === name); n++) name = record.file.replace(/(\.pdf)?$/i, ` (${n})$1`);
            loaded.push({ ...record, file: name });
          }
        }
        setRecords([...loaded]);
        setUnreadable([...failed]);
        setDuplicates([...repeated]);
      }
      const res = await post('/api/report', { records: loaded });
      if (!res.ok) throw new Error();
      const report = await res.json();
      // Files that are not resumes are listed as not assessed and left out of questions.
      const rejected = new Set(report.unreadable.map((u: Unreadable) => u.file));
      setRecords(loaded.filter((r) => !rejected.has(r.file)));
      setUnreadable([...failed.filter((u) => !rejected.has(u.file)), ...report.unreadable]);
      setRows(report.rows);
      setStatus('');
    } catch {
      setStatus('Could not build the ranking. Please upload again.');
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    const res = await post('/api/export', { records, unreadable });
    if (!res.ok) return setStatus('Could not create the Excel file. Try again.');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await res.blob());
    link.download = 'ranking.xlsx';
    link.click();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setAsking(true);
    setAnswer(null);
    try {
      const res = await post('/api/ask', { question, records, unreadable, file: target });
      const body = await res.json();
      setAnswer(res.ok ? body : { summary: body.error, claims: [] });
    } catch {
      setAnswer({ summary: 'The question could not be answered. Please try again.', claims: [] });
    } finally {
      setAsking(false);
    }
  }

  async function correct(file: string, criterion: Criterion, from: string, to: string) {
    const reason = window.prompt(`Why change ${criterion} from ${from} to ${to}? This is kept with the record.`)?.trim();
    if (!reason) return;
    const updated = records.map((r) => (r.file === file ? { ...r, corrections: [...(r.corrections ?? []), { criterion, from, to, reason, at: new Date().toISOString().slice(0, 16).replace('T', ' ') }] } : r));
    const res = await post('/api/report', { records: updated });
    if (!res.ok) return setStatus('Could not apply the correction. Try again.');
    setRecords(updated);
    setRows((await res.json()).rows);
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
          <span className="muted">{status || `${records.length} resumes read, ${unreadable.length} not assessed`}</span>
          {(records.length > 0 || unreadable.length > 0) && <button onClick={clear} disabled={busy}>Clear all</button>}
        </div>
        {unreadable.length > 0 && (
          <>
            <h2 style={{ marginTop: 12 }}>Not assessed (never scored as zero)</h2>
            <ul>{unreadable.map((u) => <li key={u.file}><b>{u.file}</b>: {u.reason}</li>)}</ul>
          </>
        )}
        {duplicates.length > 0 && (
          <>
            <h2 style={{ marginTop: 12 }}>Duplicates</h2>
            <ul>{duplicates.map((u) => <li key={u.file}><b>{u.file}</b>: {u.reason}</li>)}</ul>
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
                        <div>
                          <b>Vendor AP (0 points):</b> {r.score.vendorAp}
                          {r.score.vendorApEvidence.quote && <blockquote>“{r.score.vendorApEvidence.quote}” ({r.score.vendorApEvidence.section}: {r.score.vendorApEvidence.title}, {r.score.vendorApEvidence.employer})</blockquote>}
                        </div>
                        {([['Accounting degree', r.score.degreeGate, r.facts.degrees], ['Advanced Excel', r.score.excelGate, r.facts.excel]] as const).map(([label, gate, found]) => (
                          <div key={label}>
                            <b>{label}:</b> {gate}{gate === 'Unverified' && ' (needs a person to check)'}
                            {found.slice(0, 4).map((e, i) => <blockquote key={i}>“{e.quote}” ({e.section})</blockquote>)}
                          </div>
                        ))}
                        <div className="row">
                          <span className="muted">Correct a rating:</span>
                          {([['invoicing', 'Invoicing', r.score.invoicing.rating], ['ar', 'AR', r.score.ar.rating], ['payroll', 'Payroll', r.score.payroll.rating], ['degreeGate', 'Degree', r.score.degreeGate], ['excelGate', 'Excel', r.score.excelGate]] as const).map(([key, label, current]) => (
                            <label key={key} className="muted">
                              {label}{' '}
                              <select value={current} onChange={(e) => correct(r.file, key, current, e.target.value)}>
                                {(key.endsWith('Gate') ? ['Met', 'Unverified', 'Documented mismatch'] : ['Yes', 'Maybe', 'No']).map((o) => <option key={o}>{o}</option>)}
                              </select>
                            </label>
                          ))}
                        </div>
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
