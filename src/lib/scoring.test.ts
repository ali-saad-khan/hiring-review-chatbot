import { test } from 'node:test';
import assert from 'node:assert/strict';
import { degreeGate, excelGate, rank, score, tenure } from './scoring';
import type { Duty, Facts, Job } from './types';

type YM = [number | null, number | null];
const job = (start: YM, end: YM | 'present', ...types: Duty['type'][]): Job => ({
  employer: 'Acme',
  title: 'Clerk',
  section: 'Experience',
  start: { raw: '', year: start[0], month: start[1] },
  end: end === 'present' ? { raw: 'Present', year: null, month: null } : { raw: '', year: end[0], month: end[1] },
  present: end === 'present',
  duties: types.map((type) => ({ type, quote: type })),
});
const facts = (...jobs: Job[]): Facts => ({ is_resume: true, candidate_name: 'A B', jobs, degrees: [], excel: [] });

test('tenure examples from the rules', () => {
  assert.equal(tenure(job([2026, 4], [2026, 11])).min, 7);
  assert.equal(tenure(job([2024, 1], [2025, 1])).status, 'qualifies'); // exactly 12
  assert.equal(tenure(job([2021, 3], 'present')).min, 69);
});

test('year-only dates are never assumed', () => {
  assert.equal(tenure(job([2019, null], [2020, null])).status, 'unverified');
  assert.equal(tenure(job([2018, null], [2021, null])).status, 'qualifies');
  assert.equal(tenure(job([2020, null], [2020, null])).status, 'too_short');
});

test('short jobs never add up', () => {
  const s = score(facts(
    job([2024, 1], [2024, 8], 'invoicing_materials'),
    job([2025, 1], [2025, 8], 'invoicing_materials'),
  ));
  assert.equal(s.total, 0);
  assert.equal(s.excludedByTenure.length, 2);
});

test('full marks, no stacking, vendor AP not added', () => {
  const j = job([2020, 1], 'present', 'invoicing_materials', 'ar_followthrough', 'payroll_hands_on', 'vendor_ap');
  const s = score(facts(j, j));
  assert.equal(s.total, 100);
  assert.equal(s.arCombined, 75);
  assert.equal(s.vendorAp, 'Yes');
});

test('maybe is half and service-only billing is zero', () => {
  const s = score(facts(job([2020, 1], [2022, 1], 'invoicing_unclear', 'payroll_adjacent')));
  assert.equal(s.total, 45);
  assert.equal(s.invoicing.rating, 'Maybe');
  assert.equal(score(facts(job([2020, 1], [2022, 1], 'invoicing_service_only'))).total, 0);
});

test('strongest eligible job wins', () => {
  const s = score(facts(
    job([2020, 1], [2022, 1], 'invoicing_unclear'),
    job([2022, 1], [2024, 1], 'invoicing_materials'),
  ));
  assert.equal(s.invoicing.points, 65);
});

test('degree gate', () => {
  const d = (quote: string, accounting: boolean) =>
    [{ quote, level: 'bachelor' as const, completed: true, accounting_major_or_concentration: accounting }];
  assert.equal(degreeGate(d('B.S. in Accounting', true)), 'Met');
  assert.equal(degreeGate(d('B.S. in Finance', false)), 'Documented mismatch');
  assert.equal(degreeGate(d("Bachelor's degree", false)), 'Unverified');
  assert.equal(degreeGate(d('B.S. in Finance', true)), 'Documented mismatch'); // model flag alone is not enough
  assert.equal(degreeGate(d('Bachelors in Accounting and Finance', false)), 'Met');
  assert.equal(degreeGate([]), 'Unverified');
});

test('excel gate', () => {
  assert.equal(excelGate([{ quote: 'Proficient in Microsoft Excel', kind: 'generic' }]), 'Unverified');
  assert.equal(excelGate([{ quote: 'PivotTables, VLOOKUP', kind: 'technique' }]), 'Met');
  assert.equal(excelGate([{ quote: 'Power Query', kind: 'technique' }]), 'Met');
  assert.equal(excelGate([{ quote: 'PivotTables and lookup functions', kind: 'technique' }]), 'Met');
  assert.equal(excelGate([{ quote: 'I do not use Excel', kind: 'does_not_use' }]), 'Documented mismatch');
});

test('ranking: gate group, ties by last name, skipped ranks', () => {
  const row = (name: string, total: number, bothGates: boolean) =>
    ({ name, score: { ...score(facts()), total, bothGates } });
  const out = rank([row('Zed Young', 90, false), row('Bo Adams', 50, true), row('Al Zee', 75, true), row('Cy Brown', 50, true), row('Di Cole', 10, true)]);
  assert.deepEqual(out.map((r) => [r.name, r.rank]), [['Al Zee', 1], ['Bo Adams', 2], ['Cy Brown', 2], ['Di Cole', 4], ['Zed Young', 5]]);
});

test('vendor AP from a short job is excluded, not displayed as Yes', () => {
  const s = score(facts(job([2025, 11], [2026, 6], 'vendor_ap')));
  assert.equal(s.vendorAp, 'No');
  assert.equal(s.excludedByTenure.length, 1);
});

test('a reviewer correction recalculates points, total and gates', () => {
  const s = score(facts(job([2020, 1], [2023, 1], 'invoicing_unclear')), [
    { criterion: 'invoicing', from: 'Maybe', to: 'Yes', reason: 'invoice shows steel', at: '' },
    { criterion: 'excelGate', from: 'Unverified', to: 'Met', reason: 'interview', at: '' },
  ]);
  assert.equal(s.total, 65);
  assert.equal(s.excelGate, 'Met');
});
