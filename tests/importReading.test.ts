import test from 'node:test';
import assert from 'node:assert/strict';

import { importReadFailureReason, readFeedsInBatches } from '../lib/importReading.ts';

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

test('a batch that fails once is read again, so the import is not lost', async () => {
  let attempts = 0;
  const outcome = await readFeedsInBatches(
    feeds(3),
    async feedUrls => {
      attempts += 1;
      if (attempts === 1) throw new Error('The reader restarted while reading this batch');
      return feedUrls.map(feedUrl => ({ feedUrl, ok: true }));
    },
    () => {},
    20,
    { attempts: 2, delayMs: 0 },
  );

  assert.equal(attempts, 2);
  assert.deepEqual(outcome.readable, feeds(3).map(feed => feed.feedUrl));
  assert.equal(outcome.unread.length, 0);
});

test('a batch that keeps failing costs its own feeds, and the ones that landed are kept', async () => {
  const progress: Array<{ done: number; total: number }> = [];
  let triesOnTheFailingBatch = 0;
  const outcome = await readFeedsInBatches(
    feeds(45),
    async feedUrls => {
      if (feedUrls[0].includes('feed20')) {
        triesOnTheFailingBatch += 1;
        throw new Error('The reader restarted while reading this batch');
      }
      return feedUrls.map(feedUrl => ({ feedUrl, ok: true }));
    },
    update => progress.push(update),
    20,
    { attempts: 2, delayMs: 0 },
  );

  assert.equal(triesOnTheFailingBatch, 2);
  assert.equal(outcome.readable.length, 25);
  assert.equal(outcome.unread.length, 20);
  assert.ok(outcome.unread.every(entry => entry.reason === 'The reader restarted while reading this batch'));
  assert.deepEqual(progress.at(-1), { done: 45, total: 45 });
});

test('a batch that never answers is described in words, not as a bare status code', () => {
  assert.match(importReadFailureReason(503, undefined), /restarted while reading this batch/);
  assert.match(importReadFailureReason(503, 'The import service is unavailable right now.'), /unavailable right now/);
  assert.match(importReadFailureReason(500, undefined), /HTTP 500/);
});
