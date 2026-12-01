import test from 'node:test';
import assert from 'node:assert/strict';

import { sourceLabel } from '../lib/sourceLabels.ts';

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
