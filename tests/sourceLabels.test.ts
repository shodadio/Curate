import test from 'node:test';
import assert from 'node:assert/strict';

import { sourceLabel, sourceLabelFor, sourceLabelsFor } from '../lib/sourceLabels.ts';

test('the folder names a source that carries no category of its own', () => {
  assert.equal(sourceLabel('Economics'), 'Economics');
  assert.equal(sourceLabel('Economics', []), 'Economics');
  assert.equal(sourceLabel('Economics', [' economics ']), 'Economics');
  assert.equal(sourceLabel(''), 'General');
  assert.equal(sourceLabel(), 'General');
  assert.equal(sourceLabel('Uncategorized', ['Uncategorized']), 'General');
});

test('a category the reader entered outranks the copy of the folder it was seeded with', () => {
  assert.equal(sourceLabel('General', ['General', 'AI and Technology']), 'AI and Technology');
  assert.equal(sourceLabel('Design & Craft', ['Software & AI']), 'Software & AI');
  assert.equal(sourceLabel('General', ['General', 'general']), 'General', 'copies alone do not rename a source');
});

test('one reading of the source list serves every name and every search', () => {
  const labels = sourceLabelsFor([
    { title: 'Claude\u2019s Notebook', folder: 'General', categories: ['General', 'AI and Technology'] },
    { title: 'Stratechery', folder: 'Economics', categories: [] },
  ]);
  // A piece names the shelf, and a search can find that shelf: never one without the other.
  assert.deepEqual(labels.get('claude\u2019s notebook')?.label, 'AI and Technology');
  assert.deepEqual(
    labels.get('claude\u2019s notebook')?.words,
    ['General', 'AI and Technology', 'General'],
  );
  assert.equal(labels.get('stratechery')?.label, 'Economics');
});

test('a story takes the label the library gives its publication today', () => {
  const labels = sourceLabelsFor([
    { title: 'Claude\u2019s Notebook', folder: 'General', categories: ['General', 'AI and Technology'] },
    { title: 'Stratechery', folder: 'Economics', categories: [] },
  ]);
  // Saved before the category was entered, so the piece's own copy only knows the folder.
  assert.equal(
    sourceLabelFor({ source: ' claude\u2019S notebook ', folder: 'General', categories: ['General'] }, labels),
    'AI and Technology',
  );
  assert.equal(sourceLabelFor({ source: 'Stratechery', folder: 'General' }, labels), 'Economics');
});

test('a story falls back to its own label once its source has left the library', () => {
  const labels = sourceLabelsFor([]);
  assert.equal(
    sourceLabelFor({ source: 'A Closed Blog', folder: 'Design & Craft', categories: ['Software & AI'] }, labels),
    'Software & AI',
  );
  assert.equal(sourceLabelFor({ source: 'A Closed Blog', folder: '' }, labels), 'General');
});
