import test from 'node:test';
import assert from 'node:assert/strict';

import {
  filterFailedSources,
  filterSourcesBySection,
  groupSourcesBySection,
  sourceSection,
} from '../lib/sourceSearch.ts';

const rows = [
  { id: 'a', title: 'Stratechery', feedUrl: 'https://stratechery.com/feed', folder: 'Tech', categories: ['Tech', 'Business'], status: 'active' },
  { id: 'b', title: 'Kottke', feedUrl: 'https://kottke.org/feed', folder: 'Design', categories: ['Design'], status: 'active' },
  { id: 'c', title: 'Dead Site', feedUrl: 'https://dead.example/feed', folder: 'Tech', categories: ['Tech'], status: 'failing' },
];

test('a category the reader entered heads the section, ahead of the folder', () => {
  const grouped = groupSourcesBySection(rows);
  assert.deepEqual(Object.keys(grouped).sort(), ['Business', 'Design', 'Tech']);
  assert.deepEqual(grouped.Business.map(row => row.id), ['a']);
  assert.deepEqual(grouped.Tech.map(row => row.id), ['c']);
});

test('a source without a category of its own is headed by its folder', () => {
  assert.equal(sourceSection({ id: 'x', title: 'Untagged', feedUrl: 'https://x.example', folder: 'Economics' }), 'Economics');
  assert.equal(sourceSection({ id: 'y', title: 'Empty', feedUrl: 'https://y.example', folder: 'Economics', categories: [] }), 'Economics');
  // The category a new source is seeded with repeats the folder, so it gives up the heading.
  assert.equal(sourceSection({ id: 'z', title: 'Seeded', feedUrl: 'https://z.example', folder: 'Economics', categories: [' economics '] }), 'Economics');
});

test('a folder nobody named heads its section as General', () => {
  assert.equal(sourceSection({ id: 'u', title: 'Unfiled', feedUrl: 'https://u.example', folder: '' }), 'General');
  assert.equal(sourceSection({ id: 'v', title: 'Imported', feedUrl: 'https://v.example', folder: 'Uncategorized', categories: ['Uncategorized'] }), 'General');
});

test('a failing feed is listed with the failures, not its old section', () => {
  assert.deepEqual(filterFailedSources(rows, 'tech').map(row => row.id), ['c']);
  assert.equal(
    Object.values(filterSourcesBySection(rows, '')).flat().some(row => row.status === 'failing'),
    false,
  );
});

test('every term has to match, across name, address, folder and categories', () => {
  assert.deepEqual(Object.keys(filterSourcesBySection(rows, 'business')), ['Business']);
  assert.deepEqual(Object.keys(filterSourcesBySection(rows, 'stratechery business')), ['Business']);
  assert.deepEqual(Object.keys(filterSourcesBySection(rows, 'stratechery kottke')), []);
  // A folder still finds its source when a category gives that source its heading.
  assert.deepEqual(Object.keys(filterSourcesBySection(rows, 'tech')), ['Business']);
});

test('rows inside a section are sorted by name', () => {
  const grouped = filterSourcesBySection([
    { id: 'z', title: 'Zeta', feedUrl: 'https://z.example', folder: 'Tech', categories: [] },
    { id: 'a', title: 'Alpha', feedUrl: 'https://a.example', folder: 'Tech', categories: [] },
  ], '');
  assert.deepEqual(grouped.Tech.map(row => row.title), ['Alpha', 'Zeta']);
});

test('an empty query keeps every active feed and every failure', () => {
  assert.equal(Object.values(filterSourcesBySection(rows, '   ')).flat().length, 2);
  assert.deepEqual(filterFailedSources(rows, '').map(row => row.id), ['c']);
});
