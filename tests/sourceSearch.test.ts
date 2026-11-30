import test from 'node:test';
import assert from 'node:assert/strict';

import { filterFailedSources, filterSourcesByFolder, groupSourcesByFolder } from '../lib/sourceSearch.ts';

const rows = [
  { id: 'a', title: 'Stratechery', feedUrl: 'https://stratechery.com/feed', folder: 'Tech', categories: ['Tech', 'Business'], status: 'active' },
  { id: 'b', title: 'Kottke', feedUrl: 'https://kottke.org/feed', folder: 'Design', categories: ['Design'], status: 'active' },
  { id: 'c', title: 'Dead Site', feedUrl: 'https://dead.example/feed', folder: 'Tech', categories: ['Tech'], status: 'failing' },
];

test('every row is grouped under its folder, for the heading that counts them', () => {
  const grouped = groupSourcesByFolder(rows);
  assert.deepEqual(Object.keys(grouped).sort(), ['Design', 'Tech']);
  assert.deepEqual(grouped.Tech.map(row => row.id), ['a', 'c']);
});

test('a failing feed is listed with the failures, not its old folder', () => {
  assert.deepEqual(filterSourcesByFolder(rows, 'tech').Tech.map(row => row.id), ['a']);
  assert.deepEqual(filterFailedSources(rows, 'tech').map(row => row.id), ['c']);
});

test('every term has to match, across name, address, folder and categories', () => {
  assert.deepEqual(Object.keys(filterSourcesByFolder(rows, 'business')), ['Tech']);
  assert.deepEqual(Object.keys(filterSourcesByFolder(rows, 'stratechery business')), ['Tech']);
  assert.deepEqual(Object.keys(filterSourcesByFolder(rows, 'stratechery kottke')), []);
});

test('rows inside a folder are sorted by name', () => {
  const grouped = filterSourcesByFolder([
    { id: 'z', title: 'Zeta', feedUrl: 'https://z.example', folder: 'Tech', categories: [] },
    { id: 'a', title: 'Alpha', feedUrl: 'https://a.example', folder: 'Tech', categories: [] },
  ], '');
  assert.deepEqual(grouped.Tech.map(row => row.title), ['Alpha', 'Zeta']);
});

test('an empty query keeps every active feed and every failure', () => {
  assert.equal(Object.values(filterSourcesByFolder(rows, '   ')).flat().length, 2);
  assert.deepEqual(filterFailedSources(rows, '').map(row => row.id), ['c']);
});
