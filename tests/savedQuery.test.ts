import test from 'node:test';
import assert from 'node:assert/strict';

import { filterSavedItems } from '../lib/savedQuery.ts';
import type { SourceLabels } from '../lib/sourceLabels.ts';

const items = [
  // Deliberately not a DigestItem: the filter reads only the words a card shows.
  { id: 'a', title: 'Indexing Postgres', source: 'Stratechery', author: 'Ben Thompson', folder: 'Tech', summary: 'B-trees and their cost' },
  { id: 'b', title: 'The quiet town', source: 'Kottke', folder: 'Design', summary: 'A walk through Lisbon' },
  { id: 'c', title: 'Postgres at scale', source: 'Marginal Revolution', folder: 'Economics' },
  { id: 'd', title: 'The Wrong Frame', source: "Claude's Notebook", folder: 'General', categories: ['General', 'AI and Technology'], summary: 'On proof and inner life' },
];

test('an empty query keeps the whole queue in order', () => {
  assert.deepEqual(filterSavedItems(items, '   ').map(item => item.id), ['a', 'b', 'c', 'd']);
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

test('a category finds the pieces saved under it, beside the folder', () => {
  assert.deepEqual(filterSavedItems(items, 'ai and technology').map(item => item.id), ['d']);
  assert.deepEqual(filterSavedItems(items, 'general').map(item => item.id), ['d']);
});

test('a category added after a piece was saved still finds it', () => {
  // The saved piece carries the labels it was saved with; the reader renamed the source since.
  const renamed: SourceLabels = new Map([["claude's notebook", { label: 'AI and Technology', words: ['AI and Technology'] }]]);
  const saved = [{ id: 'e', title: 'An older piece', source: "Claude's Notebook", folder: 'Uncategorized' }];

  assert.deepEqual(filterSavedItems(saved, 'ai and technology'), []);
  assert.deepEqual(filterSavedItems(saved, 'ai and technology', renamed).map(item => item.id), ['e']);
  assert.deepEqual(filterSavedItems(saved, 'general', renamed).map(item => item.id), ['e']);
});

test('case and surrounding space do not decide a match', () => {
  assert.deepEqual(filterSavedItems(items, '  POSTGRES   Scale ').map(item => item.id), ['c']);
});

test('a term nothing carries leaves an empty queue rather than the full one', () => {
  assert.deepEqual(filterSavedItems(items, 'kayfabe'), []);
});
