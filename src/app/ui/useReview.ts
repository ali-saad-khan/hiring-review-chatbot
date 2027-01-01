'use client';

// All review state and server calls. The components only display it.
import { useEffect, useState } from 'react';
import type { Record_, Row, Unreadable } from '@/lib/report';
import type { Criterion } from '@/lib/scoring';

export type Loaded = Record_ & { hash: string };
export type Ranked = Row & { rank: number };
type Extracted = { record?: Loaded; unreadable?: Unreadable };

const PARALLEL = 4;
const sleep = (s: number) => new Promise((r) => setTimeout(r, s * 1000));
export const post = (url: string, body: unknown) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export function useReview() {
  const [records, setRecords] = useState<Loaded[]>([]);
  const [unreadable, setUnreadable] = useState<Unreadable[]>([]);
  const [duplicates, setDuplicates] = useState<Unreadable[]>([]);
  const [rows, setRows] = useState<Ranked[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [notice, setNotice] = useState('');
  const [restored, setRestored] = useState(false);
  const busy = progress !== null;

  // Keeps this tab's work across a refresh; closing the tab forgets it.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('review') ?? 'null');
      if (saved) {
        setRecords(saved.records);
        setUnreadable(saved.unreadable);
        setDuplicates(saved.duplicates);
        // Rows are recalculated, not restored: a saved row may come from an older version of the rules.
        post('/api/report', { records: saved.records })
          .then(async (res) => (res.ok ? setRows((await res.json()).rows) : Promise.reject()))
          .catch(() => setNotice('Could not rebuild the ranking. Refresh to try again.'));
      }
    } catch {
      // nothing usable saved
    }
    setRestored(true);
  }, []);
  useEffect(() => {
    // Nothing is written while the ranking is still being rebuilt.
    if (!restored || busy || (records.length && !rows.length)) return;
    try {
      sessionStorage.setItem('review', JSON.stringify({ records, unreadable, duplicates, rows }));
    } catch {
      // too large to keep; the page still works
    }
  }, [restored, busy, records, unreadable, duplicates, rows]);

  async function extract(file: File): Promise<Extracted> {
    const failed = (reason: string) => ({ unreadable: { file: file.name, reason } });
    try {
      for (let attempt = 1; attempt <= 8; attempt++) {
        const body = new FormData();
        body.append('file', file);
        const res = await fetch('/api/extract', { method: 'POST', body });
        if (res.ok) return res.json();
        if (res.status !== 429) break;
        const { retryAfter = 30 } = await res.json();
        setNotice(`The free AI quota is busy. Retrying ${file.name} in ${retryAfter} seconds.`);
        await sleep(retryAfter);
        setNotice('');
      }
      return failed('Not processed: the AI service did not respond. Upload it again later.');
    } catch {
      return failed('Not processed: the connection failed. Upload it again.');
    }
  }

  async function upload(files: File[]) {
    if (!files.length || busy) return;
    setNotice('');
    setProgress({ done: 0, total: files.length });
    try {
      const results: Extracted[] = [];
      let next = 0;
      let done = 0;
      await Promise.all(
        Array.from({ length: PARALLEL }, async () => {
          while (next < files.length) {
            const i = next++;
            results[i] = await extract(files[i]);
            setProgress({ done: ++done, total: files.length });
          }
        }),
      );

      // Applied in the order chosen, so the first of two identical files is the one kept.
      const loaded = [...records];
      let failed = [...unreadable];
      let repeated = [...duplicates];
      for (const [i, result] of results.entries()) {
        const name = files[i].name;
        failed = failed.filter((u) => u.file !== name);
        repeated = repeated.filter((u) => u.file !== name);
        if (result.unreadable) failed.push(result.unreadable);
        const record = result.record;
        if (!record) continue;
        const same = loaded.find((r) => r.hash === record.hash);
        if (same) {
          if (same.file !== record.file) repeated.push({ file: record.file, reason: `Same file as ${same.file}, counted once` });
          continue;
        }
        let unique = record.file;
        for (let n = 2; loaded.some((r) => r.file === unique); n++) unique = record.file.replace(/(\.pdf)?$/i, ` (${n})$1`);
        loaded.push({ ...record, file: unique });
      }

      const res = await post('/api/report', { records: loaded });
      if (!res.ok) throw new Error();
      const report = await res.json();
      // Files that are not resumes are listed as not assessed and left out of questions.
      const rejected = new Set(report.unreadable.map((u: Unreadable) => u.file));
      setRecords(loaded.filter((r) => !rejected.has(r.file)));
      setUnreadable([...failed.filter((u) => !rejected.has(u.file)), ...report.unreadable]);
      setDuplicates(repeated);
      setRows(report.rows);
    } catch {
      setNotice('Could not build the ranking. Please upload the files again.');
    } finally {
      setProgress(null);
    }
  }

  async function correct(file: string, criterion: Criterion, from: string, to: string, reason: string) {
    const at = `${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`;
    const updated = records.map((r) =>
      r.file === file ? { ...r, corrections: [...(r.corrections ?? []), { criterion, from, to, reason, at }] } : r,
    );
    const res = await post('/api/report', { records: updated });
    if (!res.ok) return false;
    setRecords(updated);
    setRows((await res.json()).rows);
    return true;
  }

  async function download() {
    const res = await post('/api/export', { records, unreadable });
    if (!res.ok) return setNotice('Could not create the Excel file. Please try again.');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await res.blob());
    link.download = 'ranking.xlsx';
    link.click();
  }

  function clear() {
    setRecords([]);
    setUnreadable([]);
    setDuplicates([]);
    setRows([]);
    setNotice('');
  }

  return { records, unreadable, duplicates, rows, progress, notice, busy, upload, correct, download, clear };
}

export type Review = ReturnType<typeof useReview>;
