import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readDegrees } from './degree';
import { degreeGate } from './scoring';
import type { Degree } from './types';

const d = (quote: string): Degree => ({ quote, level: 'bachelor', completed: false, accounting_major_or_concentration: false });
const gate = (text: string, ...degrees: Degree[]) => degreeGate(readDegrees(degrees, text));

test('a finished accounting degree is met even if the model said otherwise', () => {
  assert.equal(gate('EDUCATION\nBachelor of Science in Accounting', d('Bachelor of Science in Accounting')), 'Met');
});

test('expected or future degrees stay unverified', () => {
  assert.equal(gate('Bachelor of Science in Accounting, May 2027', d('Bachelor of Science in Accounting, May 2027')), 'Unverified');
  assert.equal(gate("Bachelor's Degree in Accounting\nExpected Graduation: May 2027", d("Bachelor's Degree in Accounting")), 'Unverified');
});

test('major on the next line, or skipped by the model, is found', () => {
  assert.equal(gate('BACHELOR OF BUSINESS ADMINISTRATION\nMajor in Accounting', d('BACHELOR OF BUSINESS ADMINISTRATION')), 'Met');
  assert.equal(gate('State University\nConcentration: Accounting'), 'Met');
});
