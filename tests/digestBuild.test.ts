import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  digestCacheEntry,
  EDITION_REOPEN_REBUILD_MS,
  refreshedEditionToast,
  shouldRebuildOnOpen,
} from '../lib/digestBuild';

const NOW = 1_700_000_000_000;
const ready = {
  tab: 'today',
  previousTab: 'feeds',
  curatedAt: NOW - EDITION_REOPEN_REBUILD_MS - 1,
  nowMs: NOW,
  hasSources: true,
  hasActiveSource: true,
  setupOpen: false,
  freshPending: false,
  loading: false,
};

test('coming back to Today after the cache expires builds again', () => {
  assert.equal(shouldRebuildOnOpen(ready), true);
});

test('the launch build and a move within Today do not build again', () => {
  assert.equal(shouldRebuildOnOpen({ ...ready, previousTab: 'today' }), false);
  assert.equal(shouldRebuildOnOpen({ ...ready, tab: 'feeds', previousTab: 'sources' }), false);
});

test('a fresh edition younger than five minutes is the one the reader is in', () => {
  assert.equal(shouldRebuildOnOpen({ ...ready, curatedAt: NOW - 1000 }), false);
  assert.equal(shouldRebuildOnOpen({ ...ready, curatedAt: 0 }), false);
});

test('nothing to read from, an open setup, or a build already running holds the rebuild', () => {
  assert.equal(shouldRebuildOnOpen({ ...ready, hasSources: false }), false);
  assert.equal(shouldRebuildOnOpen({ ...ready, hasActiveSource: false }), false);
  assert.equal(shouldRebuildOnOpen({ ...ready, setupOpen: true }), false);
  assert.equal(shouldRebuildOnOpen({ ...ready, freshPending: true }), false);
  assert.equal(shouldRebuildOnOpen({ ...ready, loading: true }), false);
});

test('the cache entry carries the feed tally only when the run reported one', () => {
  const items = [{ id: 'a' }];
  assert.deepEqual(digestCacheEntry(5, items, { read: 12, withNews: 9 }), {
    curatedAt: 5,
    items,
    feedsRead: 12,
    feedsWithNews: 9,
  });
  assert.deepEqual(digestCacheEntry(5, items, null), { curatedAt: 5, items });
});

test('the refresh notice counts stories one at a time', () => {
  assert.equal(refreshedEditionToast(1), 'Edition refreshed · 1 story');
  assert.equal(refreshedEditionToast(6), 'Edition refreshed · 6 stories');
});
