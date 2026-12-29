import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parseOpmlText } from '../lib/opml.ts';
import { DEFAULT_FEEDS } from '../src/defaultFeeds';
import { SUBSTACK_IMPORTS } from '../src/substackImportFeeds';

const feedUrlKey = (url: string) => url.trim().toLowerCase().replace(/\/+$/, '');

test('the supplied OPML and default Substack sources contain the same unique feeds', () => {
  const opml = readFileSync(new URL('../docs/substack-subscriptions.opml', import.meta.url), 'utf8');
  const parsed = parseOpmlText(opml);
  const expected = new Map<string, string>();

  for (const [title, feedUrl] of SUBSTACK_IMPORTS) {
    const key = feedUrlKey(feedUrl);
    if (!expected.has(key)) expected.set(key, title);
  }

  assert.deepEqual(parsed.failures, []);
  assert.deepEqual(
    parsed.sources.map(({ title, feedUrl }) => [title, feedUrl]),
    [...expected].map(([feedUrl, title]) => [title, feedUrl]),
  );

  const defaultFeedUrls = new Set(DEFAULT_FEEDS.map(feed => feedUrlKey(feed.feedUrl)));
  for (const feedUrl of expected.keys()) assert.ok(defaultFeedUrls.has(feedUrl), feedUrl);
  assert.equal(new Set(DEFAULT_FEEDS.map(feed => feed.id)).size, DEFAULT_FEEDS.length);
  assert.equal(defaultFeedUrls.size, DEFAULT_FEEDS.length);
});
