import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseArticleAuthorsBody,
  parseArticleTextBody,
  parseArticleTextsBody,
  parseCheckFeedBody,
  parseDiscoverSourcesBody,
  parseResolveFeedBody,
  parseSourceDescriptionsBody,
  parseSuggestFolderBody,
  parseCurateBody,
  parseFeedStreamBody,
  parseProviderTestBody,
  readBody,
  readBoolean,
  readCurateFeedback,
  readCurateSignals,
  readNumber,
  readReadingStats,
  readString,
  readStringList,
} from '../lib/requestBody.ts';

test('a body that is not an object reads as empty rather than throwing', () => {
  assert.deepEqual(readBody(undefined), {});
  assert.deepEqual(readBody(null), {});
  assert.deepEqual(readBody('text'), {});
  assert.deepEqual(readBody([1, 2]), {});
  assert.deepEqual(readBody({ a: 1 }), { a: 1 });
});

test('a string field is trimmed and capped, and anything else is empty', () => {
  assert.equal(readString('  hello  '), 'hello');
  assert.equal(readString('abc', 2), 'ab');
  assert.equal(readString(42), '');
  assert.equal(readString({}), '');
});

test('only a literal true is true', () => {
  assert.equal(readBoolean(true), true);
  assert.equal(readBoolean('true'), false);
  assert.equal(readBoolean(1), false);
});

test('a feeds request keeps its fields and trims the sources it was given', () => {
  assert.deepEqual(parseFeedStreamBody({
    sourceTitle: '  Marginal Revolution ',
    sourceId: ' src_1 ',
    sources: [{
      id: 'a',
      title: ' Marginal Revolution ',
      feedUrl: ' https://marginalrevolution.com/feed ',
      folder: ' Economics ',
      categories: ['Craft'],
      status: 'active',
    }],
    refreshAll: true,
    force: 'yes',
  }), {
    sourceTitle: 'Marginal Revolution',
    sourceId: 'src_1',
    sources: [{
      id: 'a',
      title: 'Marginal Revolution',
      feedUrl: 'https://marginalrevolution.com/feed',
      folder: 'Economics',
      categories: ['Craft'],
      status: 'active',
    }],
    refreshAll: true,
    force: false,
    feedOffset: 0,
    feedLimit: 60,
  });
});

test('a stream slice is bounded to a useful offset and batch size', () => {
  const parsed = parseFeedStreamBody({ feedOffset: 24, feedLimit: 24 });
  assert.equal(parsed.feedOffset, 24);
  assert.equal(parsed.feedLimit, 24);
  assert.equal(parseFeedStreamBody({ feedOffset: -5, feedLimit: 999 }).feedOffset, 0);
  assert.equal(parseFeedStreamBody({ feedOffset: -5, feedLimit: 999 }).feedLimit, 60);
});

test('a source with neither a name nor an address is not a source', () => {
  const parsed = parseFeedStreamBody({ sources: [{ id: 'x' }, 'not an object', { title: 'Kept' }] });
  assert.deepEqual(parsed.sources.map(source => source.title), ['Kept']);
});

test('a feeds request with no body asks for everything and forces nothing', () => {
  assert.deepEqual(parseFeedStreamBody(undefined), {
    sourceTitle: '',
    sourceId: '',
    sources: [],
    refreshAll: false,
    force: false,
    feedOffset: 0,
    feedLimit: 60,
  });
});

test('a provider test names its kind and trims what it was given', () => {
  assert.deepEqual(parseProviderTestBody({
    kind: 'embedding',
    provider: ' openai-compatible ',
    apiKey: ' sk-1 ',
    baseUrl: ' https://api.example.com/v1 ',
    model: ' gpt-4o-mini ',
  }), {
    kind: 'embedding',
    provider: 'openai-compatible',
    apiKey: 'sk-1',
    baseUrl: 'https://api.example.com/v1',
    model: 'gpt-4o-mini',
  });
});

test('an unknown provider test kind reads as a chat test', () => {
  assert.equal(parseProviderTestBody({ kind: 'something-else' }).kind, 'chat');
  assert.equal(parseProviderTestBody({}).kind, 'chat');
});

test('a number is clamped into range, and anything that is not one falls back', () => {
  assert.equal(readNumber('50', 30, 0, 100), 50);
  assert.equal(readNumber(250, 30, 0, 100), 100);
  assert.equal(readNumber(-5, 30, 0, 100), 0);
  assert.equal(readNumber('lots', 30, 0, 100), 30);
  assert.equal(readNumber(undefined, 6, 1, 20), 6);
});

test('a list of labels keeps strings only, shortened and capped', () => {
  assert.deepEqual(readStringList([' a ', 42, '', 'b']), ['a', 'b']);
  assert.deepEqual(readStringList(['abcd'], 1, 2), ['ab']);
});

test('a feed check and an article read take one address each', () => {
  assert.deepEqual(parseCheckFeedBody({ feedUrl: ' https://example.com/feed ' }), { feedUrl: 'https://example.com/feed' });
  assert.deepEqual(parseCheckFeedBody({}), { feedUrl: '' });
  assert.deepEqual(parseArticleTextBody({ url: ' https://example.com/a ' }), { url: 'https://example.com/a' });
  assert.deepEqual(parseArticleTextBody({ url: 42 }), { url: '' });
});

test('a curate body gets the defaults when the caller sends nothing', () => {
  const body = parseCurateBody(undefined, 1_700_000_000_000);
  assert.equal(body.provider, 'deterministic');
  assert.equal(body.serendipityDial, 30);
  assert.equal(body.itemCount, 6);
  assert.equal(body.embeddingProvider, 'none');
  assert.equal(body.fresh, false);
  assert.equal(body.seed, '1700000000000');
  assert.deepEqual(body.sources, []);
  assert.deepEqual(body.feedback, []);
});

test('a curate body keeps its dial and its story count inside the range the screen offers', () => {
  const body = parseCurateBody({ serendipityDial: 250, itemCount: 0 });
  assert.equal(body.serendipityDial, 100);
  assert.equal(body.itemCount, 1);
});

test('only a vote that names its story and its time is kept', () => {
  const feedback = readCurateFeedback([
    { id: 'a', vote: 'like', title: 'A', text: 'Body', timestamp: 5 },
    { id: '', vote: 'like', title: 'B', text: 'Body', timestamp: 5 },
    { id: 'c', vote: 'meh', title: 'C', text: 'Body', timestamp: 5 },
    { id: 'd', vote: 'dislike', title: 'D', text: 'Body', timestamp: 'later' },
  ]);
  assert.deepEqual(feedback.map(entry => entry.id), ['a']);
});

test('a folder hint takes a title, an address or both, trimmed', () => {
  assert.deepEqual(parseSuggestFolderBody({ title: ' New ', feedUrl: ' https://example.com/feed ' }), {
    title: 'New',
    feedUrl: 'https://example.com/feed',
  });
  assert.deepEqual(parseSuggestFolderBody({ title: 42 }), { title: '', feedUrl: '' });
});

test('an address to resolve is trimmed and capped before it is probed', () => {
  assert.deepEqual(parseResolveFeedBody({ url: ' https://example.com ' }), { url: 'https://example.com' });
  assert.deepEqual(parseResolveFeedBody({}), { url: '' });
});

test('a discovery request takes its terms, its key, its provider and the library it must not repeat', () => {
  assert.deepEqual(parseDiscoverSourcesBody({
    query: ' philosophy ',
    apiKey: ' key ',
    provider: ' openai-compatible ',
    baseUrl: ' https://api.deepseek.com ',
    existing: [' https://a.example/feed ', 7, 'https://b.example/feed'],
  }), {
    query: 'philosophy',
    apiKey: 'key',
    provider: 'openai-compatible',
    baseUrl: 'https://api.deepseek.com',
    existing: ['https://a.example/feed', 'https://b.example/feed'],
  });
  assert.deepEqual(parseDiscoverSourcesBody({}), {
    query: '',
    apiKey: '',
    provider: '',
    baseUrl: '',
    existing: [],
  });
});

test('a source list is trimmed, capped and refused when it is not a list', () => {
  assert.equal(parseSourceDescriptionsBody({}), null);
  assert.equal(parseSourceDescriptionsBody({ sources: 'nope' }), null);

  const sources = Array.from({ length: 30 }, (_, index) => ({ id: ` s${index} `, feedUrl: ' https://example.com/feed ' }));
  const parsed = parseSourceDescriptionsBody({ sources });
  assert.equal(parsed?.sources.length, 24);
  assert.deepEqual(parsed?.sources[0], { id: 's0', feedUrl: 'https://example.com/feed' });
});

test('a batch reads only the rows that name a story and an address', () => {
  const body = {
    items: [
      { id: 'a', url: ' https://example.com/a ' },
      { id: 'b' },
      { url: 'https://example.com/c' },
      'not an object',
    ],
  };
  assert.deepEqual(parseArticleTextsBody(body).items, [{ id: 'a', url: 'https://example.com/a' }]);

  const authors = parseArticleAuthorsBody({ items: [{ id: 'a', url: 'https://example.com/a', source: ' Example ' }] });
  assert.deepEqual(authors.items, [{ id: 'a', url: 'https://example.com/a', source: 'Example' }]);
});

test('a batch is capped at sixteen reads however many rows it is sent', () => {
  const items = Array.from({ length: 40 }, (_, index) => ({ id: `id${index}`, url: `https://example.com/${index}` }));
  assert.equal(parseArticleTextsBody({ items }).items.length, 16);
  assert.equal(parseArticleAuthorsBody({ items }).items.length, 16);
});

test('a finished read keeps when it was read, and a row that says nothing is dropped', () => {
  const stats = readReadingStats({
    finished: { finished: true, lastRead: 1700 },
    unread: { lastRead: 1800 },
    bad: { finished: true, lastRead: 'yesterday' },
    empty: {},
    listed: ['not', 'a', 'row'],
  });
  assert.deepEqual(stats.finished, { finished: true, lastRead: 1700 });
  assert.deepEqual(stats.unread, { lastRead: 1800 });
  // A good flag survives a bad timestamp; the timestamp is simply not there.
  assert.deepEqual(stats.bad, { finished: true });
  assert.equal(stats.empty, undefined);
  assert.equal(stats.listed, undefined);
});

test('the digest request reads what the browser has shown and dealt with at the door', () => {
  const body = {
    recentlyShown: [
      { id: ' old ', shownAt: 1 },
      { id: '', shownAt: 2 },
      { id: 'nameless-time', shownAt: 'later' },
      'junk',
      { id: 'new', shownAt: 3 },
    ],
    previousDigestIds: [' a ', 7, 'b'],
    actionedIds: Array.from({ length: 605 }, (_, index) => `id${index}`),
    legacyIds: Array.from({ length: 205 }, (_, index) => `old${index}`),
  };
  const parsed = parseCurateBody(body);
  assert.deepEqual(parsed.recentlyShown, [
    { id: 'old', shownAt: 1 },
    { id: 'new', shownAt: 3 },
  ]);
  assert.deepEqual(parsed.previousDigestIds, ['a', 'b']);
  assert.equal(parsed.actionedIds.length, 600);
  assert.equal(parsed.actionedIds[0], 'id0');
  assert.equal(parsed.legacyIds.length, 200);
});

test('only the newest two hundred shown entries survive', () => {
  const recentlyShown = Array.from({ length: 260 }, (_, index) => ({ id: `id${index}`, shownAt: index }));
  const parsed = parseCurateBody({ recentlyShown });
  assert.equal(parsed.recentlyShown.length, 200);
  assert.equal(parsed.recentlyShown[0].id, 'id60');
  assert.equal(parsed.recentlyShown[199].id, 'id259');
});

test('signals and finished-reading marks are kept to the shapes the ranking reads', () => {
  assert.deepEqual(readCurateSignals({ more: [' Space '], lessIds: [7, 'x'] }), {
    moreTopics: ['Space'], lessTopics: [], moreIds: [], lessIds: ['x'],
  });
  assert.deepEqual(readReadingStats({ a: { finished: true }, b: { finished: 'yes' }, c: 'nope' }), {
    a: { finished: true },
  });
});
