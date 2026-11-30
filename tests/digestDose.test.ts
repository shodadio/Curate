import test from 'node:test';
import assert from 'node:assert/strict';

import { DIGEST_DOSES, currentDoseFor, snapToDose } from '../lib/digestDose.ts';

test('the three doses keep their names, counts and reading times', () => {
  assert.deepEqual(DIGEST_DOSES.map(dose => [dose.label, dose.count]), [['Brief', 5], ['Standard', 8], ['Deep', 15]]);
});

test('the dose on screen is the one the count names', () => {
  assert.equal(currentDoseFor(15).label, 'Deep');
  assert.equal(currentDoseFor(5).label, 'Brief');
});

test('a count no dose offers falls back to Standard', () => {
  assert.equal(currentDoseFor(7).label, 'Standard');
});

test('a saved count from an older build snaps to the nearest dose', () => {
  assert.equal(snapToDose(3), 5);
  assert.equal(snapToDose(12), 15);
  assert.equal(snapToDose(15), 15);
});

test('a missing or nonsensical saved count reads as Standard', () => {
  assert.equal(snapToDose(0), 8);
  assert.equal(snapToDose(Number.NaN), 8);
  assert.equal(snapToDose(-4), 8);
});
