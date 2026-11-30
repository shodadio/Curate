import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyFeedReport, editionFeedCounts, NO_NEWS_REASON } from '../lib/feedReport';

interface TestSource {
  title: string;
  feedUrl: string;
  status?: string;
  failingReason?: string;
  consecutiveFailures?: number;
  paused?: boolean;
  pausedReason?: string;
}

const feed = (title: string, extra: Partial<TestSource> = {}): TestSource => ({
  title,
  feedUrl: `https://example.com/${title.toLowerCase()}`,
  status: 'active',
  ...extra,
});

test('a failed feed is marked with the run reason', () => {
  const next = applyFeedReport([feed('Stratechery')], {
    failed: [{ feedUrl: 'https://example.com/stratechery', reason: '  HTTP 404  ' }],
  });
  assert.equal(next[0].status, 'failing');
  assert.equal(next[0].failingReason, 'HTTP 404');
  assert.equal(next[0].consecutiveFailures, 1);
});

test('a failure with no reason still reads as a failing feed', () => {
  const next = applyFeedReport([feed('Stratechery')], { failed: [{ title: 'Stratechery' }] });
  assert.equal(next[0].failingReason, NO_NEWS_REASON);
});

test('the failing row is the one at the failed address, not its namesake', () => {
  const first = feed('The Verge', { feedUrl: 'https://theverge.com/rss' });
  const second = feed('The Verge', { feedUrl: 'https://theverge.com/tech/rss' });
  const next = applyFeedReport([first, second], {
    failed: [{ feedUrl: 'https://theverge.com/tech/rss', reason: 'Blocked' }],
  });
  assert.equal(next[0].status, 'active');
  assert.equal(next[1].status, 'failing');
});

test('an uneventful run returns the library untouched', () => {
  const sources = [feed('Stratechery')];
  assert.equal(applyFeedReport(sources, null), sources);
  assert.equal(applyFeedReport(sources, {}), sources);
  assert.equal(applyFeedReport(sources, { failed: [] }), sources);
});

test('a feed that keeps failing is paused by the run that crosses the threshold', () => {
  const nearly = feed('Stratechery', { consecutiveFailures: 4 });
  const next = applyFeedReport([nearly], { failed: [{ title: 'Stratechery', reason: 'HTTP 500' }] });
  assert.equal(next[0].paused, true);
  assert.match(String(next[0].pausedReason), /5 failed reads/);
});

test('the tally is kept only when the run reported a readable feed count', () => {
  assert.deepEqual(editionFeedCounts({ feedsRead: 12, feedsWithNews: 9 }), { read: 12, withNews: 9 });
  assert.deepEqual(editionFeedCounts({ feedsRead: 4 }), { read: 4, withNews: 0 });
  assert.deepEqual(editionFeedCounts({ feedsRead: 4, feedsWithNews: -2 }), { read: 4, withNews: 0 });
  assert.equal(editionFeedCounts({ feedsRead: 0, feedsWithNews: 0 }), null);
  assert.equal(editionFeedCounts({}), null);
  assert.equal(editionFeedCounts(null), null);
});
