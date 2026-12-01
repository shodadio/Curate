import test from 'node:test';
import assert from 'node:assert/strict';

import { formatPublishDate, normalizeFeedCategories, parseFeedItems } from '../lib/feedParsing.ts';

const NOW = new Date('2026-11-30T12:00:00Z');
const FEED_URL = 'https://example.com/feed.xml';

const rss = (items: string, channel = '<description>The publication blurb</description>') => `<?xml version="1.0"?>
<rss version="2.0"><channel>
  <title>Example</title>
  ${channel}
  ${items}
</channel></rss>`;

const item = (fields: string) => `<item>${fields}</item>`;

const context = (extra: Record<string, unknown> = {}) => ({
  sourceTitle: 'Example',
  folder: 'Strategy',
  baseUrl: FEED_URL,
  categories: ['Strategy'],
  now: NOW,
  ...extra,
});

test('a story keeps its title, address, source and folder', () => {
  const xml = rss(item(`
    <title>A calm morning</title>
    <link>https://example.com/story</link>
    <description><![CDATA[<p>${'A real body. '.repeat(20)}</p>]]></description>
    <pubDate>Tue, 10 Nov 2026 08:00:00 GMT</pubDate>
  `));

  const [story] = parseFeedItems(xml, context());
  assert.equal(story.title, 'A calm morning');
  assert.equal(story.url, 'https://example.com/story');
  assert.equal(story.source, 'Example');
  assert.equal(story.folder, 'Strategy');
  assert.equal(story.categories[0], 'Strategy');
  assert.equal(story.publishedAt, 'Nov 10, 2026');
  assert.equal(story.publishedAtMs, Date.parse('Tue, 10 Nov 2026 08:00:00 GMT'));
  assert.equal(story.sourceDescription, 'The publication blurb');
  assert.equal(story.stub, false);
});

test('two stories in one feed get an id each, even with no link', () => {
  const xml = rss(item(`
    <title>One</title>
    <description>${'Body one. '.repeat(20)}</description>
  `) + item(`
    <title>Two</title>
    <description>${'Body two. '.repeat(20)}</description>
  `));

  const [first, second] = parseFeedItems(xml, context());
  assert.notEqual(first.id, second.id);
  // A linkless story still reads from its publication's address.
  assert.equal(first.url, FEED_URL);
});

test('a feed handing over a javascript: link cannot make the story followable', () => {
  const xml = rss(item(`
    <title>Not a story</title>
    <link>javascript:alert(1)</link>
    <description>${'Body. '.repeat(30)}</description>
  `));

  const [story] = parseFeedItems(xml, context());
  assert.equal(story.url, '');
});

test('a relative link is resolved against the feed, never left as a path', () => {
  const xml = rss(item(`
    <title>Relative</title>
    <link>/2026/05/post.html</link>
    <description>${'Body. '.repeat(30)}</description>
  `));

  const [story] = parseFeedItems(xml, context());
  assert.equal(story.url, 'https://example.com/2026/05/post.html');
});

test('a year-less date is pinned to this year instead of 2001', () => {
  const xml = rss(item(`
    <title>Undated by the writer</title>
    <link>https://example.com/short</link>
    <description>${'Body. '.repeat(30)}</description>
    <pubDate>Sep 11</pubDate>
  `));

  const [story] = parseFeedItems(xml, context());
  assert.equal(story.publishedAtMs, new Date('Sep 11 2026').getTime());
  assert.equal(new Date(story.publishedAtMs!).getFullYear(), 2026);
});

test('an Atom entry reads like an RSS item', () => {
  const xml = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Atom publication</title>
  <subtitle>An Atom blurb</subtitle>
  <entry>
    <title>Atom story</title>
    <link href="https://atom.example/story"/>
    <updated>2026-11-20T09:00:00Z</updated>
    <content type="html">${'Atom body. '.repeat(20)}</content>
  </entry>
</feed>`;

  const [story] = parseFeedItems(xml, context());
  assert.equal(story.title, 'Atom story');
  assert.equal(story.url, 'https://atom.example/story');
  assert.equal(story.sourceDescription, 'An Atom blurb');
});

test('a feed with no blurb falls back to the directory line the server passes in', () => {
  const xml = rss(item(`<title>A story</title><link>https://example.com/a</link>`), '');
  const [story] = parseFeedItems(xml, context({ fallbackDescription: 'The directory blurb' }));
  assert.equal(story.sourceDescription, 'The directory blurb');
});

test('a writer named in the item is credited, and the publication speaks for one who is not', () => {
  const xml = rss(
    item(`<title>Credited</title><link>https://example.com/a</link><dc:creator>Ada Lovelace</dc:creator>`)
    + item(`<title>Uncredited</title><link>https://example.com/b</link>`),
  );

  const [credited, uncredited] = parseFeedItems(xml, context());
  assert.equal(credited.author, 'Ada Lovelace');
  assert.equal(uncredited.author, undefined);
});

test('an image or video enclosure becomes the lead frame and the player', () => {
  const xml = rss(item(`
    <title>With media</title>
    <link>https://www.youtube.com/watch?v=dQw4w9WgXcQ</link>
    <media:content url="https://example.com/lead.jpg" medium="image"/>
    <description>${'Body. '.repeat(30)}</description>
  `));

  const [story] = parseFeedItems(xml, context());
  assert.equal(story.bannerImage, 'https://example.com/lead.jpg');
  assert.match(String(story.video?.url), /youtube/);
});

test('a piece that ends by offering the rest is marked as a teaser', () => {
  const xml = rss(item(`
    <title>Cut short</title>
    <link>https://example.com/cut</link>
    <description><![CDATA[<p>${'Opening. '.repeat(10)}</p><p>Continue reading</p>]]></description>
  `));

  const [story] = parseFeedItems(xml, context());
  assert.equal(story.teaser, true);
  assert.equal(story._needsArticleFetch, true);
});

const dated = (index: number, date: string) => item(`
  <title>Story ${index}</title>
  <link>https://example.com/${index}</link>
  <description>${'Body. '.repeat(30)}</description>
  <pubDate>${date}</pubDate>
`);
const TODAY_DATE = 'Mon, 30 Nov 2026 11:00:00 GMT';
const OLD_DATE = 'Sat, 31 Oct 2026 08:00:00 GMT';

test('a busy feed is read past its fifteenth story, because the day is not over', () => {
  const items = Array.from({ length: 22 }, (_, index) => dated(index, TODAY_DATE)).join('');
  const parsed = parseFeedItems(rss(items), context());

  assert.equal(parsed.length, 22);
  assert.equal(parsed[21].title, 'Story 21');
});

test('a quiet feed still hands back fifteen stories, so the stream keeps its history', () => {
  const items = Array.from({ length: 22 }, (_, index) => dated(index, index < 3 ? TODAY_DATE : OLD_DATE)).join('');
  const parsed = parseFeedItems(rss(items), context());

  assert.equal(parsed.length, 15);
  assert.equal(parsed[14].title, 'Story 14');
});

test('one story with a misplaced date does not end the read early', () => {
  const items = [
    ...Array.from({ length: 16 }, (_, index) => dated(index, TODAY_DATE)),
    dated(16, OLD_DATE),
    dated(17, TODAY_DATE),
  ].join('');
  const parsed = parseFeedItems(rss(items), context());

  assert.equal(parsed.length, 17);
  assert.equal(parsed[16].title, 'Story 17');
});

test('a firehose stops at the read budget instead of filling the cache', () => {
  const items = Array.from({ length: 70 }, (_, index) => dated(index, TODAY_DATE)).join('');
  assert.equal(parseFeedItems(rss(items), context()).length, 40);
});

test('a feed that names no dates is read to the floor and no further', () => {
  const items = Array.from({ length: 20 }, (_, index) =>
    item(`<title>Story ${index}</title><link>https://example.com/${index}</link><description>${'Body. '.repeat(30)}</description>`)
  ).join('');
  assert.equal(parseFeedItems(rss(items), context()).length, 15);
});

test('a document that is not a feed reads as no stories, not as a crash', () => {
  assert.deepEqual(parseFeedItems('<html><body>Not a feed</body></html>', context()), []);
});

test('categories: trimmed, de-duplicated, shortened, and the folder when a feed sends none', () => {
  assert.deepEqual(normalizeFeedCategories(['  Craft ', 'craft'], 'Strategy'), ['Craft']);
  assert.ok(normalizeFeedCategories(['a'.repeat(60)], 'Strategy')[0].length < 60);
  assert.deepEqual(normalizeFeedCategories(undefined, 'Strategy'), ['Strategy']);
  assert.deepEqual(normalizeFeedCategories('not-a-list', 'Strategy'), ['Strategy']);
  assert.deepEqual(normalizeFeedCategories([42, ''], 'Strategy'), []);
});

test('a date is relative only while it is today, and carries the year otherwise', () => {
  assert.equal(formatPublishDate('Mon, 30 Nov 2026 10:00:00 GMT', NOW), 'Today, 2h ago');
  assert.equal(formatPublishDate('Mon, 30 Nov 2026 11:30:00 GMT', NOW), 'Today, 30m ago');
  assert.equal(formatPublishDate('Tue, 10 Nov 2026 08:00:00 GMT', NOW), 'Nov 10, 2026');
  assert.equal(formatPublishDate('', NOW), 'Recently');
});
