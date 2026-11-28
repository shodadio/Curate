import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applePodcastFeedUrl,
  commonFeedPathCandidates,
  ensureHttpProtocol,
  extractAlternateFeedsFromHtml,
  podcastSeriesName,
  samePodcastName,
} from '../lib/feedDiscovery.ts';

test('a bare domain is completed with https and a full address is left alone', () => {
  assert.equal(ensureHttpProtocol('example.com'), 'https://example.com');
  assert.equal(ensureHttpProtocol('  danluu.com/atom.xml  '), 'https://danluu.com/atom.xml');
  assert.equal(ensureHttpProtocol('http://example.com/feed'), 'http://example.com/feed');
  assert.equal(ensureHttpProtocol('HTTPS://example.com/feed'), 'HTTPS://example.com/feed');
  assert.equal(ensureHttpProtocol(''), '');
});

test('a podcast page is read for the show it names', () => {
  const page = '<html><head><script type="application/ld+json">' +
    JSON.stringify({ '@context': 'https://schema.org', '@type': 'PodcastSeries', name: 'Dwarkesh Podcast' }) +
    '</script></head><body></body></html>';
  assert.equal(podcastSeriesName(page), 'Dwarkesh Podcast');
});

test('the show is found inside a graph and among a list of types', () => {
  const graph = '<script type="application/ld+json">' +
    JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'WebSite', name: 'A platform' },
        { '@type': ['CreativeWork', 'PodcastSeries'], name: '  The Long View  ' },
      ],
    }) +
    '</script>';
  assert.equal(podcastSeriesName(graph), 'The Long View');
});

test('a page that names no podcast series, or is broken, names no show', () => {
  assert.equal(podcastSeriesName('<html><head><title>A blog</title></head></html>'), null);
  assert.equal(podcastSeriesName('<script type="application/ld+json">{not json</script>'), null);
  assert.equal(podcastSeriesName('<script type="application/ld+json">{"@type":"PodcastSeries"}</script>'), null);
});

const applePage = (records: unknown) =>
  `<html><head></head><body><script type="application/json" id="serialized-server-data">` +
  JSON.stringify(records) +
  '</script></body></html>';

const APPLE_SHOW = 'https://podcasts.apple.com/us/podcast/dwarkesh-podcast/id1516093381';

test('an Apple Podcasts page names the feed of the show its address points at', () => {
  const page = applePage({
    data: [
      { shelf: [{ adamId: '777', title: 'Another show', feedUrl: 'https://example.com/another.rss' }] },
      { showOffer: { adamId: '1516093381', feedUrl: 'https://example.com/dwarkesh.rss' } },
    ],
  });
  assert.equal(applePodcastFeedUrl(page, APPLE_SHOW), 'https://example.com/dwarkesh.rss');
});

test('a related show in the same data is never taken for the one asked for', () => {
  const page = applePage({ related: [{ adamId: '777', feedUrl: 'https://example.com/another.rss' }] });
  assert.equal(applePodcastFeedUrl(page, APPLE_SHOW), null);
});

test('an Apple page without an id, without data, or with broken data yields nothing', () => {
  const page = applePage({ show: { adamId: '1516093381', feedUrl: 'https://example.com/dwarkesh.rss' } });
  assert.equal(applePodcastFeedUrl(page, 'https://podcasts.apple.com/us/podcast/dwarkesh-podcast'), null);
  assert.equal(applePodcastFeedUrl('<html></html>', APPLE_SHOW), null);
  assert.equal(
    applePodcastFeedUrl('<script type="application/json">{not json</script>', APPLE_SHOW),
    null,
  );
  assert.equal(applePodcastFeedUrl(page, 'not an address'), null);
});

test("only the show's Apple id counts, not another id beside the same feed", () => {
  const page = applePage({ show: { id: '1516093381', feedUrl: 'https://example.com/dwarkesh.rss' } });
  assert.equal(applePodcastFeedUrl(page, APPLE_SHOW), null);
});

test('the feed named by the page has to look like an address', () => {
  const page = applePage({ show: { adamId: '1516093381', feedUrl: 'javascript:alert(1)' } });
  assert.equal(applePodcastFeedUrl(page, APPLE_SHOW), null);
});

test('a show is matched to its directory entry by more than spacing and case', () => {
  assert.ok(samePodcastName('Dwarkesh Podcast', 'Dwarkesh Podcast'));
  assert.ok(samePodcastName('the long view', 'The Long View'));
  assert.ok(samePodcastName('Dwarkesh Podcast', 'Dwarkesh  podcast!'));
  assert.ok(samePodcastName('Hard Fork', 'Hard-fork'));
});

test('a different show on the same subject is not taken for the one asked for', () => {
  assert.ok(!samePodcastName('Dwarkesh Podcast', 'Dwarkesh Podcast Extra'));
  assert.ok(!samePodcastName('The Long View', 'Long View Politics'));
  assert.ok(!samePodcastName('Hard Fork', ''));
  assert.ok(!samePodcastName('', 'Hard Fork'));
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
