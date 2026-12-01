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

// A source starts life with its folder as its first category. That copy is not a description,
// so the folder keeps the heading until the reader enters a category of their own.
const sectionOf = (folder: string, categories?: string[]) =>
  sourceSection({ id: 'x', title: 'Feed', feedUrl: 'https://x.example', folder, categories });

test('the folder heads a source with no category of its own', () => {
  assert.equal(sectionOf('Economics'), 'Economics');
  assert.equal(sectionOf('Economics', []), 'Economics');
  assert.equal(sectionOf('Economics', [' economics ']), 'Economics');
  assert.equal(sectionOf(''), 'General');
  assert.equal(sectionOf('Uncategorized', ['Uncategorized']), 'General');
});

test('a category the reader entered outranks the copy of the folder it was seeded with', () => {
  assert.equal(sectionOf('General', ['General', 'AI and Technology']), 'AI and Technology');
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
