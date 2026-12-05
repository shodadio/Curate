import test from 'node:test';
import assert from 'node:assert/strict';

import { readFeedsInBatches } from '../lib/importReading.ts';

const feeds = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ feedUrl: `https://feed${index}.example/rss` }));

test('a long import is read a batch at a time, with progress as each batch lands', async () => {
  const importFeeds = feeds(45);
  const batches: string[][] = [];
  const progress: Array<{ done: number; total: number }> = [];

  const outcome = await readFeedsInBatches(
    importFeeds,
    async feedUrls => {
      batches.push(feedUrls);
      return feedUrls.map(feedUrl => ({ feedUrl, ok: true }));
    },
    update => progress.push(update),
    20,
  );

  assert.deepEqual(batches.map(batch => batch.length), [20, 20, 5]);
  assert.deepEqual(progress, [
    { done: 0, total: 45 },
    { done: 20, total: 45 },
    { done: 40, total: 45 },
    { done: 45, total: 45 },
  ]);
  assert.equal(outcome.readable.length, 45);
  assert.equal(outcome.unread.length, 0);
});

test('a feed the reader refused comes back unread with its reason', async () => {
  const outcome = await readFeedsInBatches(
    feeds(3),
    async feedUrls => [
      { feedUrl: feedUrls[0], ok: true },
      { feedUrl: feedUrls[1], ok: false, reason: 'Feed responded with 404' },
    ],
    () => {},
    20,
  );

  assert.deepEqual(outcome.readable, ['https://feed0.example/rss']);
  assert.deepEqual(outcome.unread, [
    { feedUrl: 'https://feed1.example/rss', reason: 'Feed responded with 404' },
    { feedUrl: 'https://feed2.example/rss', reason: 'Curator could not read that address' },
  ]);
});
