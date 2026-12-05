import test from 'node:test';
import assert from 'node:assert/strict';

import { createFeedFetcher, type FeedPage, type FeedValidators } from '../lib/feedFetching.ts';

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
    fetchPage: async (url: string, timeoutMs: number, validators?: FeedValidators) => {
      calls.push(url);
      return overrides.fetchPage ? overrides.fetchPage(url, timeoutMs, validators) : page(rss());
    },
  });
  return { fetcher, calls, warnings, advance: (ms: number) => { clock += ms; } };
};

test('a web page is named as a web page rather than an empty feed', async () => {
  const { fetcher } = build({
    fetchPage: async () => page('<!doctype html><html><body><h1>Sign in to continue</h1></body></html>'),
  });
  const result = await fetcher.fetchFeed('https://example.com/account/feed', 'Example', 'General');
  assert.equal(result.error, 'That address is a web page, not a feed');
});

test('a feed that answers with no stories is still reported as empty', async () => {
  const { fetcher } = build({ fetchPage: async () => page(rss('')) });
  const result = await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  assert.equal(result.error, 'No readable articles in the feed');
});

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

test('a stale feed asks whether it changed, and a 304 reuses the copy already read', async () => {
  const asked: Array<FeedValidators | undefined> = [];
  const { fetcher, advance } = build({
    fetchPage: async (_url: string, _timeoutMs: number, validators?: FeedValidators) => {
      asked.push(validators);
      if (validators?.etag) {
        return { ok: false, status: 304, text: '', notModified: true, etag: validators.etag };
      }
      return { ok: true, status: 200, text: rss(story(1)), etag: 'W/"v1"', lastModified: 'Wed, 25 Nov 2026 20:47:21 GMT' };
    },
  });

  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  advance(6 * 60 * 1000);
  const second = await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');

  // The first read had nothing to compare against; the second asks about exactly what it read.
  assert.equal(asked[0], undefined);
  assert.deepEqual(asked[1], {
    url: 'https://example.com/feed',
    etag: 'W/"v1"',
    lastModified: 'Wed, 25 Nov 2026 20:47:21 GMT',
  });
  // A 304 is an answer, not a failure: the stories already read are the stories to show.
  assert.deepEqual(second.items.map((item: any) => item.title), ['Story 1']);

  // And the answer is fresh for another window, so a third look costs no network at all.
  advance(1000);
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  assert.equal(asked.length, 2);
});

test('a feed that did change replaces the copy and the validators it will ask about next', async () => {
  const asked: Array<FeedValidators | undefined> = [];
  let body = rss(story(1));
  let etag = 'W/"v1"';
  const { fetcher, advance } = build({
    fetchPage: async (_url: string, _timeoutMs: number, validators?: FeedValidators) => {
      asked.push(validators);
      if (validators?.etag === etag) {
        return { ok: false, status: 304, text: '', notModified: true, etag };
      }
      return { ok: true, status: 200, text: body, etag };
    },
  });

  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  body = rss(story(2));
  etag = 'W/"v2"';
  advance(6 * 60 * 1000);
  const second = await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  assert.deepEqual(second.items.map((item: any) => item.title), ['Story 2']);

  advance(6 * 60 * 1000);
  const third = await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  assert.equal(asked[2]?.etag, 'W/"v2"');
  assert.deepEqual(third.items.map((item: any) => item.title), ['Story 2']);
});

test('a manual refresh reads the feed whole instead of asking whether it changed', async () => {
  const asked: Array<FeedValidators | undefined> = [];
  const { fetcher, advance } = build({
    fetchPage: async (_url: string, _timeoutMs: number, validators?: FeedValidators) => {
      asked.push(validators);
      return { ok: true, status: 200, text: rss(story(1)), etag: 'W/"v1"' };
    },
  });

  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  advance(6 * 60 * 1000);
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General', undefined, { force: true });
  assert.equal(asked[1], undefined);
});

test('a feed that offers no way to tell it changed is read again in full', async () => {
  const asked: Array<FeedValidators | undefined> = [];
  const { fetcher, advance } = build({
    fetchPage: async (_url: string, _timeoutMs: number, validators?: FeedValidators) => {
      asked.push(validators);
      return page(rss(story(1)));
    },
  });

  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  advance(6 * 60 * 1000);
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');

  // Nothing to compare against, so there is nothing to ask: the body is read as before.
  assert.equal(asked[1], undefined);
});

test('a cached copy takes the name, folder, labels and reason of the request that reads it', async () => {
  const { fetcher, advance } = build();
  const first = await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General', ['Craft']);
  advance(1000);
  const second = await fetcher.fetchFeed('https://example.com/feed', 'Renamed Paper', 'Tech', ['Politics']);

  assert.equal(first.items[0].source, 'Example');
  assert.deepEqual(second.items[0].categories, ['Politics']);
  // A publication renamed, moved or relabelled since the body was read is described as it is now.
  assert.equal(second.items[0].source, 'Renamed Paper');
  assert.equal(second.items[0].folder, 'Tech');
  assert.equal(second.items[0].why, 'From your Renamed Paper subscription.');
});

test('a 304 hands the copy back under the name the request now uses', async () => {
  const { fetcher, advance } = build({
    fetchPage: async (_url: string, _timeoutMs: number, validators?: FeedValidators) =>
      validators?.etag
        ? { ok: false, status: 304, text: '', notModified: true, etag: validators.etag }
        : { ok: true, status: 200, text: rss(story(1)), etag: 'W/"v1"' },
  });

  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  advance(6 * 60 * 1000);
  const second = await fetcher.fetchFeed('https://example.com/feed', 'Renamed Paper', 'Tech');

  assert.equal(second.items[0].source, 'Renamed Paper');
  assert.equal(second.items[0].folder, 'Tech');
  assert.equal(second.items[0].why, 'From your Renamed Paper subscription.');
});

test('a feed that keeps answering 304 is read whole once the copy is half a day old', async () => {
  const asked: Array<FeedValidators | undefined> = [];
  const { fetcher, advance } = build({
    fetchPage: async (_url: string, _timeoutMs: number, validators?: FeedValidators) => {
      asked.push(validators);
      return validators?.etag
        ? { ok: false, status: 304, text: '', notModified: true, etag: validators.etag }
        : { ok: true, status: 200, text: rss(story(1)), etag: 'W/"v1"' };
    },
  });

  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  advance(6 * 60 * 1000);
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  // Inside the day the feed is still asked whether it changed.
  assert.equal(asked[1]?.etag, 'W/"v1"');

  advance(13 * 60 * 60 * 1000);
  await fetcher.fetchFeed('https://example.com/feed', 'Example', 'General');
  // Past the ceiling a validator that never changes is not trusted: the body is read again.
  assert.equal(asked[2], undefined);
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
