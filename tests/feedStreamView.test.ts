import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildStreamView } from '../lib/feedStreamView';

// A fixed clock so "today" means the same thing in every run.
const NOON = new Date(2026, 10, 30, 12, 0, 0).getTime();
const YESTERDAY = NOON - 30 * 60 * 60 * 1000;

const story = (id: string, publishedAtMs: number = NOON) => ({ id, publishedAtMs });
const stream = (count: number, publishedAtMs: number = NOON) =>
  Array.from({ length: count }, (_, index) => story(`s${index}`, publishedAtMs));

test('the heading reports the whole stream, one entry at a time', () => {
  const one = buildStreamView([story('a')], { recentOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(one.summary, '1 entry · everything read from your feeds, newest first');

  const many = buildStreamView(stream(3), { recentOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(many.summary, '3 entries · everything read from your feeds, newest first');
});

test('the heading says what the 24-hour filter is doing and how many it found', () => {
  const view = buildStreamView(stream(2), { recentOnly: true, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(view.summary, '2 entries from the last 24 hours · newest first');
});

test('a loading stream reports loading rather than a count about to change', () => {
  const view = buildStreamView(stream(2), {
    recentOnly: false,
    visibleCount: 40,
    loading: true,
    hasSources: true,
    nowMs: NOON,
  });
  assert.equal(view.summary, 'Loading stream…');
  assert.equal(view.empty, null);
  assert.equal(view.footer, null);
});

test('a stream still filling in says so, and never reports itself as empty', () => {
  const view = buildStreamView(stream(2), {
    recentOnly: true,
    visibleCount: 40,
    filling: true,
    hasSources: true,
    nowMs: NOON,
  });
  assert.equal(view.summary, '2 entries so far from the last 24 hours · newest first');
  assert.equal(view.empty, null);
  assert.equal(view.footer, null);

  const nothingYet = buildStreamView([], {
    recentOnly: true,
    visibleCount: 40,
    filling: true,
    hasSources: true,
    nowMs: NOON,
  });
  assert.equal(nothingYet.empty, null, 'the rest of the library may still bring something');
});

test('the empty page knows whether there are no sources, no entries, or nothing recent', () => {
  const noSources = buildStreamView([], { recentOnly: false, visibleCount: 40, hasSources: false, nowMs: NOON });
  assert.equal(noSources.empty, 'no-subscriptions');

  const noEntries = buildStreamView([], { recentOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(noEntries.empty, 'no-entries');

  const olderOnly = buildStreamView([story('old', YESTERDAY)], {
    recentOnly: true,
    visibleCount: 40,
    hasSources: true,
    nowMs: NOON,
  });
  assert.equal(olderOnly.empty, 'none-today');
  assert.deepEqual(olderOnly.entries, []);

  const everything = buildStreamView([story('old', YESTERDAY)], {
    recentOnly: false,
    visibleCount: 40,
    hasSources: true,
    nowMs: NOON,
  });
  assert.equal(everything.empty, null);
});

test('the recent filter keeps a full moving day, including yesterday afternoon', () => {
  const items = [
    story('now', NOON),
    story('yesterday afternoon', NOON - 20 * 60 * 60 * 1000),
    story('older than a day', NOON - 25 * 60 * 60 * 1000),
  ];
  const view = buildStreamView(items, { recentOnly: true, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.deepEqual(view.entries.map(entry => entry.id), ['now', 'yesterday afternoon']);
});

test('the page hands back one page at a time and never more than is left', () => {
  const view = buildStreamView(stream(100), { recentOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(view.shown.length, 40);
  assert.equal(view.remaining, 60);
  assert.equal(view.nextPageSize, 40);

  const nearEnd = buildStreamView(stream(100), { recentOnly: false, visibleCount: 80, hasSources: true, nowMs: NOON });
  assert.equal(nearEnd.remaining, 20);
  assert.equal(nearEnd.nextPageSize, 20);

  const finished = buildStreamView(stream(100), { recentOnly: false, visibleCount: 200, hasSources: true, nowMs: NOON });
  assert.equal(finished.remaining, 0);
  assert.equal(finished.nextPageSize, null);
  assert.equal(finished.shown.length, 100);
});

test('the sign-off appears only once every entry is on screen', () => {
  const midway = buildStreamView(stream(100), { recentOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(midway.footer, null);

  const done = buildStreamView(stream(3), { recentOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(done.footer, 'End of the stream · 3 entries');

  const recent = buildStreamView(stream(1), { recentOnly: true, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(recent.footer, 'End of the last 24 hours');

  const empty = buildStreamView([], { recentOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(empty.footer, null);
});

test('the order the server sent is the order the page shows', () => {
  const items = [story('newest', NOON), story('middle', NOON - 1000), story('oldest', YESTERDAY)];
  const view = buildStreamView(items, { recentOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.deepEqual(view.entries.map(entry => entry.id), ['newest', 'middle', 'oldest']);
});
