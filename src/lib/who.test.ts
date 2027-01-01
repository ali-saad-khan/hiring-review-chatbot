import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asksPersonal, candidatesNamed } from './who';

const people = ['Casey Moon', 'AVERY STONE', 'Will Carter'].map((candidate_name) => ({ facts: { candidate_name } }));
const names = (q: string) => candidatesNamed(q, people).map((p) => p.facts.candidate_name);

test('a first or last name picks the candidate', () => {
  assert.deepEqual(names('What did Casey do in their most recent job?'), ['Casey Moon']);
  assert.deepEqual(names("What is Stone's degree?"), ['AVERY STONE']);
  assert.deepEqual(names('Who will process payroll?'), []);
  assert.deepEqual(names('Who has used SAP?'), []);
});

test('personal trait questions are recognised', () => {
  assert.ok(asksPersonal('How old is Casey?'));
  assert.ok(!asksPersonal('Who manages accounts receivable aging reports?'));
});
