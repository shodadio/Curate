import test from 'node:test';
import assert from 'node:assert/strict';

import { FEED_CACHE_TTL_MS, createFeedFetcher, type FeedPage } from '../lib/feedFetching.ts';

const page = (text: string, status = 200): FeedPage => ({ ok: status >= 200 && status < 300, status, text });

const build = (overrides: Partial<Parameters<typeof createFeedFetcher>[0]> = {}) => {
  const calls: string[] = [];
  const warnings: string[] = [];
  let clock = 0;
  const fetcher = createFeedFetcher({
    fetchPage: async (url: string) => {
      calls.push(url);
      return page('<rss/>');
    },
    parse: () => [{ title: 'A story' }],
    now: () => clock,
    onWarn: (message: string) => warnings.push(message),
    ...overrides,
  });
  return { fetcher, calls, warnings, advance: (ms: number) => { clock += ms; } };
};

test('a read feed is cached, so a second request inside the window costs no fetch', async () => {
  const { fetcher, calls, advance } = build();
  const first = await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  advance(1000);
  const second = await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');

  assert.equal(calls.length, 1);
  assert.equal(first.items.length, 1);
  assert.equal(second.items.length, 1);
  assert.equal(fetcher.cacheSize(), 1);
});

test('a manual refresh skips the cache and reads the network again', async () => {
  const { fetcher, calls } = build();
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General', undefined, { force: true });
  assert.equal(calls.length, 2);
});

test('the cache lets go once its window has passed', async () => {
  const { fetcher, calls, advance } = build();
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  advance(FEED_CACHE_TTL_MS + 1);
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  assert.equal(calls.length, 2);
});

test('a cached copy takes the categories of the request that reads it', async () => {
  let n = 0;
  const { fetcher, advance } = build({
    parse: () => [{ title: `Story ${n++}`, categories: ['Stale'] }],
  });
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  advance(1000);
  const { items } = await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General', [], {});
  assert.deepEqual(items[0].categories, []);
});

test('an empty feed reports why, and is not cached as a success', async () => {
  const { fetcher, calls } = build({ parse: () => [] });
  const result = await fetcher.fetchFeed('https://example.com/empty', 'Example', 'General');
  assert.equal(result.items.length, 0);
  assert.equal(result.error, 'No readable articles in the feed');

  await fetcher.fetchFeed('https://example.com/empty', 'Example', 'General');
  assert.equal(calls.length, 2);
});

test('an unreadable answer names the upstream status', async () => {
  const { fetcher } = build({ fetchPage: async () => page('', 503) });
  const result = await fetcher.fetchFeed('https://example.com/down', 'Example', 'General');
  assert.equal(result.error, 'Feed responded with 503');
});

test('a failed fetch is reported, warned about, and survives as a value', async () => {
  const { fetcher, warnings } = build({
    fetchPage: async () => { throw new Error('Timed out'); },
  });
  const result = await fetcher.fetchFeed('https://example.com/slow', 'Example', 'General');
  assert.equal(result.items.length, 0);
  assert.equal(result.error, 'Timed out');
  assert.match(warnings[0], /Example/);
});

test('a feed with no address is answered without any network work', async () => {
  const { fetcher, calls } = build();
  const result = await fetcher.fetchFeed('', 'Example', 'General');
  assert.equal(result.error, 'No feed URL set');
  assert.equal(calls.length, 0);
});

test('the fetch counter runs once per network read, not per cache hit', async () => {
  let fetched = 0;
  const { fetcher } = build({ onFetch: () => { fetched += 1; } });
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  assert.equal(fetched, 1);
});

test('the parser is handed the source, its folder and the directory blurb', async () => {
  const seen: any[] = [];
  const { fetcher } = build({
    parse: (_xml: string, context: any) => { seen.push(context); return [{ title: 'Story' }]; },
    fallbackDescription: (url: string) => `blurb for ${url}`,
  });
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'Strategy', ['Craft']);
  assert.equal(seen[0].sourceTitle, 'Example');
  assert.equal(seen[0].folder, 'Strategy');
  assert.deepEqual(seen[0].categories, ['Craft']);
  assert.equal(seen[0].fallbackDescription, 'blurb for https://example.com/feed');
});
