import test from 'node:test';
import assert from 'node:assert/strict';

import { sourceLabel, sourceLabelForItem } from '../lib/sourceLabels.ts';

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

test('a saved card takes the label the source list gives the publication today', () => {
  const library = [
    { title: 'Claude\u2019s Notebook', folder: 'General', categories: ['General', 'AI and Technology'] },
    { title: 'Stratechery', folder: 'Economics', categories: [] },
  ];
  // Saved before the category was entered, so its own copy only knows the folder.
  assert.equal(
    sourceLabelForItem({ source: ' claude\u2019S notebook ', folder: 'General', categories: ['General'] }, library),
    'AI and Technology',
  );
  assert.equal(sourceLabelForItem({ source: 'Stratechery', folder: 'General' }, library), 'Economics');
});

test('a saved card falls back to the piece\u2019s own folder when its source has left the library', () => {
  assert.equal(
    sourceLabelForItem({ source: 'A Closed Blog', folder: 'Design & Craft', categories: ['Software & AI'] }, []),
    'Software & AI',
  );
  assert.equal(sourceLabelForItem({ source: 'A Closed Blog', folder: '' }), 'General');
  assert.equal(sourceLabelForItem({ folder: 'Economics' }, []), 'Economics');
});
