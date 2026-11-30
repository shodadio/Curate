import test from 'node:test';
import assert from 'node:assert/strict';

import { filterSavedItems } from '../lib/savedQuery.ts';

const items = [
  // Deliberately not a DigestItem: the filter reads only the words a card shows.
  { id: 'a', title: 'Indexing Postgres', source: 'Stratechery', author: 'Ben Thompson', folder: 'Tech', summary: 'B-trees and their cost' },
  { id: 'b', title: 'The quiet town', source: 'Kottke', folder: 'Design', summary: 'A walk through Lisbon' },
  { id: 'c', title: 'Postgres at scale', source: 'Marginal Revolution', folder: 'Economics' },
];

test('an empty query keeps the whole queue in order', () => {
  assert.deepEqual(filterSavedItems(items, '   ').map(item => item.id), ['a', 'b', 'c']);
});

test('every term has to appear, so a second word narrows the queue', () => {
  assert.deepEqual(filterSavedItems(items, 'postgres').map(item => item.id), ['a', 'c']);
  assert.deepEqual(filterSavedItems(items, 'postgres indexing').map(item => item.id), ['a']);
});

test('the writer, publication, folder and summary are all searched', () => {
  assert.deepEqual(filterSavedItems(items, 'ben thompson').map(item => item.id), ['a']);
  assert.deepEqual(filterSavedItems(items, 'kottke').map(item => item.id), ['b']);
  assert.deepEqual(filterSavedItems(items, 'economics').map(item => item.id), ['c']);
  assert.deepEqual(filterSavedItems(items, 'lisbon').map(item => item.id), ['b']);
});

test('case and surrounding space do not decide a match', () => {
  assert.deepEqual(filterSavedItems(items, '  POSTGRES   Scale ').map(item => item.id), ['c']);
});

test('a term nothing carries leaves an empty queue rather than the full one', () => {
  assert.deepEqual(filterSavedItems(items, 'kayfabe'), []);
});
