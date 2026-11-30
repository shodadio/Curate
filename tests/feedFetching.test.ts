import test from 'node:test';
import assert from 'node:assert/strict';

import { createFeedFetcher, type FeedPage } from '../lib/feedFetching.ts';

const page = (text: string, status = 200): FeedPage => ({ ok: status >= 200 && status < 300, status, text });

const story = (index = 0) => `<item><title>Story ${index}</title><link>https://example.com/${index}</link><description>${'Body text. '.repeat(20)}</description></item>`;
const rss = (items = story()) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Example</title>${items}</channel></rss>`;

const build = (overrides: Partial<Parameters<typeof createFeedFetcher>[0]> = {}) => {
  const calls: string[] = [];
  const warnings: string[] = [];
  let clock = 0;
  const fetcher = createFeedFetcher({
    now: () => clock,
    onWarn: (message: string) => warnings.push(message),
    ...overrides,
    // Every test counts its reads, even the ones that answer with something else.
    fetchPage: async (url: string, timeoutMs: number) => {
      calls.push(url);
      return overrides.fetchPage ? overrides.fetchPage(url, timeoutMs) : page(rss());
    },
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
});

test('a manual refresh skips the cache and reads the network again', async () => {
  const { fetcher, calls } = build();
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General', undefined, { force: true });
  assert.equal(calls.length, 2);
});

test('a feed is read again once the cache window has passed', async () => {
  const { fetcher, calls, advance } = build();
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  advance(6 * 60 * 1000);
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  assert.equal(calls.length, 2);
});

test('a cached copy takes the categories of the request that reads it', async () => {
  const { fetcher, advance } = build();
  const first = await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General', ['Craft']);
  advance(1000);
  const second = await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General', ['Politics']);

  assert.deepEqual(first.items[0].categories, ['Craft']);
  assert.deepEqual(second.items[0].categories, ['Politics']);
});

test('a feed with no stories reports why, and is not cached as a success', async () => {
  const { fetcher, calls } = build({
    fetchPage: async () => page('<rss version="2.0"><channel><title>Empty</title></channel></rss>'),
  });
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

test('the cache lets go of its oldest reads instead of growing without end', async () => {
  const { fetcher, calls } = build();
  const urls = Array.from({ length: 305 }, (_, index) => `https://example.com/feed-${index}`);
  for (const url of urls) await fetcher.fetchFeed(url, 'Example', 'General');

  const before = calls.length;
  // The first read has been evicted, so asking for it reads the network again.
  await fetcher.fetchFeed(urls[0], 'Example', 'General');
  assert.equal(calls.length, before + 1);
  // The newest read is still held.
  await fetcher.fetchFeed(urls[urls.length - 1], 'Example', 'General');
  assert.equal(calls.length, before + 1);
});

test('the fetch counter runs once per network read, not per cache hit', async () => {
  let fetched = 0;
  const { fetcher } = build({ onFetch: () => { fetched += 1; } });
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  assert.equal(fetched, 1);
});

test('a feed that carries no blurb borrows the one the server passes in', async () => {
  const { fetcher } = build({ fallbackDescription: (url: string) => `blurb for ${url}` });
  const { items } = await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  assert.equal(items[0].sourceDescription, 'blurb for https://example.com/feed');
});
