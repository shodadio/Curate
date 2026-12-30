import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SINGLE_REFRESH_FAILED_TOAST,
  SINGLE_SOURCE_NETWORK_REASON,
  buildFeedStreamRequest,
  buildRefreshAllRequest,
  buildSingleFeedRequest,
  fetchLibraryStream,
  findRefreshRow,
  postFeedStream,
  readFeedStreamArticles,
  readRefreshAllOutcome,
  readSingleSourceOutcome,
  refreshAllSourceUpdate,
  refreshAllToast,
} from '../lib/feedStreamRequest.ts';

const feed = { id: 'src_1', title: 'Publication', feedUrl: 'https://publication.example/feed' };

test('the stream asks for one feed or for all of them', () => {
  assert.deepEqual(buildFeedStreamRequest(undefined, [feed]), { sourceTitle: 'all', sources: [feed] });
  assert.deepEqual(buildFeedStreamRequest('Publication', [feed]), { sourceTitle: 'Publication', sources: [feed] });
});

test('a manual refresh takes the whole library and forces past the server cache', () => {
  const pausedFeed = { id: 'src_2', title: 'Paused publication', paused: true };
  const library = [feed, pausedFeed];
  assert.deepEqual(buildSingleFeedRequest(feed, library), {
    sourceId: 'src_1',
    sourceTitle: 'Publication',
    sources: library,
    force: true,
  });
  assert.deepEqual(buildRefreshAllRequest('all', library), { sourceTitle: 'all', sources: library, refreshAll: true });
});

test('the whole-library stream reads successive slices and merges their stories', async () => {
  const bodies: any[] = [];
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    bodies.push(body);
    const first = body.feedOffset === 0;
    return {
      status: 200,
      json: async () => ({
        articles: [{ id: first ? 'first' : 'last' }],
        readFeeds: 1,
        hasMore: first,
      }),
    } as unknown as Response;
  }) as unknown as typeof fetch;

  const result = await fetchLibraryStream<{ id: string }>([feed, { ...feed, id: 'src_2' }], {
    batchSize: 1,
    fetchImpl,
  });
  assert.deepEqual(bodies.map(body => [body.feedOffset, body.feedLimit]), [[0, 1], [1, 1]]);
  assert.deepEqual(result?.articles.map(article => article.id), ['first', 'last']);
  assert.equal(result?.readFeeds, 2);
});

test('a library stream carries its abort signal into the request', async () => {
  const controller = new AbortController();
  let seen: AbortSignal | undefined;
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    seen = init.signal as AbortSignal | undefined;
    return {
      status: 200,
      json: async () => ({ articles: [], readFeeds: 0, hasMore: false }),
    } as unknown as Response;
  }) as unknown as typeof fetch;

  await fetchLibraryStream([feed], { fetchImpl, signal: controller.signal });
  assert.equal(seen, controller.signal);
});

test('a failed library batch keeps the previous stream instead of returning a partial one', async () => {
  const fetchImpl = (async () => ({
    status: 503,
    json: async () => ({ error: 'Still waking up' }),
  })) as unknown as typeof fetch;
  assert.equal(await fetchLibraryStream<{ id: string }>([feed], { fetchImpl }), null);
});

test('each slice reaches the page as it lands, newest last, and a later failure keeps what was read', async () => {
  let call = 0;
  const fetchImpl = (async () => {
    call += 1;
    if (call === 1) {
      return {
        status: 200,
        json: async () => ({ articles: [{ id: 'a' }], readFeeds: 1, hasMore: true }),
      } as unknown as Response;
    }
    return { status: 500, json: async () => ({ error: 'Down' }) } as unknown as Response;
  }) as unknown as typeof fetch;

  const seen: Array<{ ids: string[]; done: boolean }> = [];
  const result = await fetchLibraryStream<{ id: string }>([feed], {
    batchSize: 1,
    fetchImpl,
    onBatch: (articles, info) => seen.push({
      ids: (articles as Array<{ id: string }>).map(article => article.id),
      done: info.done,
    }),
  });

  assert.deepEqual(seen, [{ ids: ['a'], done: false }]);
  assert.deepEqual(result?.articles.map(article => article.id), ['a']);
  assert.equal(result?.readFeeds, 1);
});

test('the stream posts to its route and survives a body that is not JSON', async () => {
  const seen: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    seen.push({ url, init });
    return { status: 200, json: async () => { throw new Error('html'); } } as unknown as Response;
  }) as unknown as typeof fetch;

  const response = await postFeedStream(buildFeedStreamRequest('all', [feed]), { fetchImpl });
  assert.equal(seen[0].url, '/api/feed-stream');
  assert.equal(seen[0].init.method, 'POST');
  assert.deepEqual(response, { status: 200, data: {} });
});

test('a stream reply that is not a list sets nothing', () => {
  assert.deepEqual(readFeedStreamArticles({ articles: [{ id: 'a' }] }), [{ id: 'a' }]);
  assert.deepEqual(readFeedStreamArticles({ articles: [] }), []);
  assert.equal(readFeedStreamArticles({}), null);
  assert.equal(readFeedStreamArticles(null), null);
});

test('a fetched feed brings its articles; anything else names the failure', () => {
  const fetched = readSingleSourceOutcome<{ id: string }>(200, { articles: [{ id: 'a' }] });
  assert.equal(fetched.fetched, true);
  assert.equal(fetched.fetched && fetched.articles.length, 1);

  const empty = readSingleSourceOutcome(200, { articles: [] });
  assert.equal(empty.fetched, false);
  assert.equal(empty.fetched === false && empty.failingReason, 'This feed returned no articles.');

  const refused = readSingleSourceOutcome(500, { error: 'Boom' });
  assert.equal(refused.fetched === false && refused.failingReason, 'Boom');

  const bareRefusal = readSingleSourceOutcome(500, {});
  assert.match(bareRefusal.fetched === false ? bareRefusal.failingReason : '', /HTTP 500/);
});

test('the network failure has its own words', () => {
  assert.match(SINGLE_SOURCE_NETWORK_REASON, /Network error/);
  assert.match(SINGLE_REFRESH_FAILED_TOAST, /Could not refresh that feed/);
});

test('a refresh run is matched to its source by id or by name', () => {
  const rows = [{ id: 'src_1', ok: true }, { title: 'Other', ok: false, error: 'Down' }];
  assert.equal(findRefreshRow(rows, { id: 'src_1', title: 'Publication' }), rows[0]);
  assert.equal(findRefreshRow(rows, { id: 'src_9', title: 'Other' }), rows[1]);
  assert.equal(findRefreshRow(rows, { id: 'src_9', title: 'Nobody' }), undefined);
});

test('a refused refresh names the server error rather than succeeding empty', () => {
  assert.deepEqual(readRefreshAllOutcome(500, { error: 'Waking up' }), { kind: 'error', message: 'Waking up' });
  const ok = readRefreshAllOutcome<{ id: string }>(200, { articles: [{ id: 'a' }], sources: [{ id: 'src_1', ok: true }] });
  assert.equal(ok.kind, 'ok');
});

test('a refresh hears how many feeds the ceiling left out, and what the ceiling was', () => {
  const ok = readRefreshAllOutcome(200, { articles: [], sources: [], skippedFeeds: 12, feedLimit: 60 });
  assert.equal(ok.kind, 'ok');
  if (ok.kind !== 'ok') return;
  assert.equal(ok.skippedFeeds, 12);
  assert.equal(ok.feedLimit, 60);

  const none = readRefreshAllOutcome(200, {});
  assert.equal(none.kind === 'ok' && none.skippedFeeds, 0);
  const junk = readRefreshAllOutcome(200, { skippedFeeds: 'lots', feedLimit: 0 });
  assert.equal(junk.kind === 'ok' && junk.skippedFeeds, 0);
  assert.equal(junk.kind === 'ok' && junk.feedLimit, 60);
});

test('the refresh notice says what it did not read, so the ceiling is not a silent loss', () => {
  assert.equal(refreshAllToast([{ ok: true }], 3, 12, 60), 'Refreshed all 1 feeds · 12 more feeds not refreshed (60 at a time)');
  assert.equal(refreshAllToast([], 3, 1, 60), 'Refreshed 3 entries · 1 more feed not refreshed (60 at a time)');
  // The limit travels from the server rather than being assumed by the screen.
  assert.equal(refreshAllToast([], 3, 2, 40), 'Refreshed 3 entries · 2 more feeds not refreshed (40 at a time)');
  // Nothing skipped reads exactly as before.
  assert.equal(refreshAllToast([{ ok: true }], 3, 0), 'Refreshed all 1 feeds');
});

test('an answering feed is cleared of failures and pause state, and a silent run says nothing', () => {
  const update = refreshAllSourceUpdate(
    { id: 'src_1', ok: true },
    { consecutiveFailures: 2, paused: true, pausedReason: 'Repeated failures' },
    9000,
  );
  assert.deepEqual(update, {
    lastSyncedAt: 9000,
    status: 'active',
    failingReason: undefined,
    consecutiveFailures: 0,
    paused: false,
    pausedReason: undefined,
  });
  assert.equal(refreshAllSourceUpdate(undefined, {}, 9000), null);
});

test('a failing feed counts, and pauses with a reason on the crossing run', () => {
  const failing = refreshAllSourceUpdate({ id: 'src_1', ok: false, error: 'Timed out' }, { consecutiveFailures: 1 }, 9000, 3);
  assert.equal(failing?.status, 'failing');
  assert.equal(failing?.consecutiveFailures, 2);
  assert.equal(failing?.paused, undefined);

  const pausing = refreshAllSourceUpdate({ id: 'src_1', ok: false }, { consecutiveFailures: 2 }, 9000, 3);
  assert.equal(pausing?.paused, true);
  assert.match(String(pausing?.pausedReason), /failed reads in a row/);
});

test('the wrap-up names every feed, most feeds, or only the entries', () => {
  assert.equal(refreshAllToast([{ ok: true }, { ok: true }], 9), 'Refreshed all 2 feeds');
  assert.equal(refreshAllToast([{ ok: true }, { ok: false }], 4), 'Refreshed 1 of 2 feeds — the rest did not answer');
  assert.equal(refreshAllToast([], 3), 'Refreshed 3 entries');
  assert.equal(refreshAllToast([], 1), 'Refreshed 1 entry');
});
