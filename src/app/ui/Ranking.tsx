'use client';

import { Fragment, useState } from 'react';
import { Badge } from './Badge';
import type { Ranked, Review } from './useReview';

const needsCheck = (r: Ranked) =>
  [r.score.invoicing, r.score.ar, r.score.payroll].some((c) => c.rating === 'Maybe') || r.flags.some((f) => f.startsWith('Check by hand'));

const FILTERS = {
  all: { label: 'All candidates', test: () => true },
  gates: { label: 'Meet both gates', test: (r: Ranked) => r.score.bothGates },
  check: { label: 'Need a check', test: needsCheck },
};

export function Ranking({ review, onOpen }: { review: Review; onOpen: (file: string) => void }) {
  const [filter, setFilter] = useState<keyof typeof FILTERS>('all');
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const shown = review.rows.filter((r) => FILTERS[filter].test(r) && (!term || `${r.name} ${r.file}`.toLowerCase().includes(term)));

  const cell = (c: Ranked['score']['ar']) => <Badge value={c.rating}>{c.rating === 'No' ? 'No' : `${c.rating} ${c.points.toFixed(2)}`}</Badge>;

  return (
    <>
      <div className="toolbar">
        <div className="filters" role="group" aria-label="Filter candidates">
          {Object.entries(FILTERS).map(([key, f]) => (
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key as keyof typeof FILTERS)}>
              {f.label} <span className="count">{review.rows.filter(f.test).length}</span>
            </button>
          ))}
        </div>
        <input type="search" aria-label="Search by name or file" placeholder="Search name or file" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th className="num">Rank</th><th>Candidate</th><th>Invoicing (65)</th><th>AR (10)</th><th className="num">AR total</th>
              <th>Payroll (25)</th><th>Vendor AP</th><th>Accounting degree</th><th>Advanced Excel</th><th className="num">Total</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <Fragment key={r.file}>
                {(i === 0 || shown[i - 1].score.bothGates !== r.score.bothGates) && (
                  <tr className="group"><th colSpan={10}>{r.score.bothGates ? 'Meet both gates, listed first' : 'Gate not met or not verified'}</th></tr>
                )}
                <tr className="candidate" onClick={() => onOpen(r.file)}>
                  <td className="num">{r.rank}</td>
                  <td>
                    <button className="name" onClick={(e) => { e.stopPropagation(); onOpen(r.file); }}>{r.name}</button>
                    {needsCheck(r) && <span className="check">Check</span>}
                    {r.corrections.length > 0 && <span className="check edited">Corrected</span>}
                  </td>
                  <td>{cell(r.score.invoicing)}</td>
                  <td>{cell(r.score.ar)}</td>
                  <td className="num">{r.score.arCombined.toFixed(2)}</td>
                  <td>{cell(r.score.payroll)}</td>
                  <td><Badge value={r.score.vendorAp === 'No' ? 'No' : 'plain'}>{r.score.vendorAp}</Badge></td>
                  <td><Badge value={r.score.degreeGate} /></td>
                  <td><Badge value={r.score.excelGate} /></td>
                  <td className="num total">{r.score.total.toFixed(2)}</td>
                </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="empty">No candidate matches. Clear the search or choose another filter.</p>}
      </div>
    </>
  );
}
