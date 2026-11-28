import test from 'node:test';
import assert from 'node:assert/strict';

import {
  commonFeedPathCandidates,
  ensureHttpProtocol,
  extractAlternateFeedsFromHtml,
} from '../lib/feedDiscovery.ts';

test('a bare domain is completed with https and a full address is left alone', () => {
  assert.equal(ensureHttpProtocol('example.com'), 'https://example.com');
  assert.equal(ensureHttpProtocol('  danluu.com/atom.xml  '), 'https://danluu.com/atom.xml');
  assert.equal(ensureHttpProtocol('http://example.com/feed'), 'http://example.com/feed');
  assert.equal(ensureHttpProtocol('HTTPS://example.com/feed'), 'HTTPS://example.com/feed');
  assert.equal(ensureHttpProtocol(''), '');
});

test('a site address is probed at the conventional paths', () => {
  const candidates = commonFeedPathCandidates('https://example.com/');
  assert.ok(candidates.includes('https://example.com/feed'));
  assert.ok(candidates.includes('https://example.com/feed/'));
  assert.ok(candidates.includes('https://example.com/feed.xml'));
  assert.ok(candidates.includes('https://example.com/atom.xml'));
  assert.ok(candidates.includes('https://example.com/index.xml'));
  // Every candidate is absolute, so a probe never depends on a base URL.
  assert.ok(candidates.every(candidate => candidate.startsWith('https://example.com/')));
});

test('a section address is probed below that section as well as at the origin', () => {
  const candidates = commonFeedPathCandidates('https://example.com/blog');
  assert.ok(candidates.includes('https://example.com/blog/feed'));
  assert.ok(candidates.includes('https://example.com/blog/feed.xml'));
  assert.ok(candidates.includes('https://example.com/feed'));
});

test('a query string or fragment does not become part of a probe', () => {
  const candidates = commonFeedPathCandidates('https://example.com/blog?utm_source=mail#top');
  assert.ok(candidates.every(candidate => !candidate.includes('?') && !candidate.includes('#')));
  assert.ok(candidates.includes('https://example.com/blog/feed'));
});

test('the probe list is capped, deduplicated, and empty for an address that is not one', () => {
  const candidates = commonFeedPathCandidates('https://example.com/blog');
  assert.equal(new Set(candidates).size, candidates.length);
  assert.ok(candidates.length <= 16);
  assert.equal(commonFeedPathCandidates('not an address').length, 0);
  assert.ok(commonFeedPathCandidates('https://example.com/', 3).length <= 3);
});

test('a page that advertises its feed is read whatever the attribute order', () => {
  const html = `
    <link rel="alternate" type="application/rss+xml" href="/feed.xml">
    <link type="application/atom+xml" rel="alternate" href="https://other.example/atom">
  `;
  assert.deepEqual(extractAlternateFeedsFromHtml(html, 'https://example.com/'), [
    'https://example.com/feed.xml',
    'https://other.example/atom',
  ]);
});

test('single quotes, JSON Feed and a relative address all resolve against the page', () => {
  const html = `
    <link rel='alternate' type='application/feed+json' href='feed.json'>
    <link rel="alternate" type="application/rss+xml" href="../rss">
  `;
  assert.deepEqual(extractAlternateFeedsFromHtml(html, 'https://example.com/blog/'), [
    'https://example.com/blog/feed.json',
    'https://example.com/rss',
  ]);
});

test('a malformed MIME type with an encoded plus is still a feed link', () => {
  const html = '<link rel="alternate" type="application/rss&#re;xml" href="/feed">';
  assert.deepEqual(extractAlternateFeedsFromHtml(html, 'https://example.com/'), [
    'https://example.com/feed',
  ]);
});

test('stylesheets, missing hrefs and duplicate links are not feeds', () => {
  const html = `
    <link rel="stylesheet" type="text/css" href="/style.css">
    <link rel="alternate" type="application/rss+xml">
    <link rel="alternate" type="application/rss+xml" href="/feed">
    <link rel="alternate" type="application/rss+xml" href="/feed">
    <link rel="alternate" type="text/html" href="/index.html">
  `;
  assert.deepEqual(extractAlternateFeedsFromHtml(html, 'https://example.com/'), [
    'https://example.com/feed',
  ]);
});

test('a page with no link tags advertises nothing', () => {
  assert.deepEqual(extractAlternateFeedsFromHtml('<html><body>Hello</body></html>', 'https://example.com/'), []);
});
