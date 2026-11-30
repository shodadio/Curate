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
  const one = buildStreamView([story('a')], { todayOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(one.summary, "1 entry · every story, including ones older than today's edition");

  const many = buildStreamView(stream(3), { todayOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(many.summary, "3 entries · every story, including ones older than today's edition");
});

test('the heading says what the today filter is doing, not how many it found', () => {
  const view = buildStreamView(stream(2), { todayOnly: true, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(view.summary, 'Only what was published today · newest first');
});

test('a loading stream reports loading rather than a count about to change', () => {
  const view = buildStreamView(stream(2), {
    todayOnly: false,
    visibleCount: 40,
    loading: true,
    hasSources: true,
    nowMs: NOON,
  });
  assert.equal(view.summary, 'Loading stream…');
  assert.equal(view.empty, null);
  assert.equal(view.footer, null);
});

test('the empty page knows whether there are no sources, no entries, or nothing from today', () => {
  const noSources = buildStreamView([], { todayOnly: false, visibleCount: 40, hasSources: false, nowMs: NOON });
  assert.equal(noSources.empty, 'no-subscriptions');

  const noEntries = buildStreamView([], { todayOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(noEntries.empty, 'no-entries');

  const olderOnly = buildStreamView([story('old', YESTERDAY)], {
    todayOnly: true,
    visibleCount: 40,
    hasSources: true,
    nowMs: NOON,
  });
  assert.equal(olderOnly.empty, 'none-today');
  assert.deepEqual(olderOnly.entries, []);

  const everything = buildStreamView([story('old', YESTERDAY)], {
    todayOnly: false,
    visibleCount: 40,
    hasSources: true,
    nowMs: NOON,
  });
  assert.equal(everything.empty, null);
});

test('the today filter keeps only entries published since local midnight', () => {
  const items = [story('today', NOON), story('yesterday', YESTERDAY)];
  const view = buildStreamView(items, { todayOnly: true, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.deepEqual(view.entries.map(entry => entry.id), ['today']);
});

test('the page hands back one page at a time and never more than is left', () => {
  const view = buildStreamView(stream(100), { todayOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(view.shown.length, 40);
  assert.equal(view.remaining, 60);
  assert.equal(view.nextPageSize, 40);

  const nearEnd = buildStreamView(stream(100), { todayOnly: false, visibleCount: 80, hasSources: true, nowMs: NOON });
  assert.equal(nearEnd.remaining, 20);
  assert.equal(nearEnd.nextPageSize, 20);

  const finished = buildStreamView(stream(100), { todayOnly: false, visibleCount: 200, hasSources: true, nowMs: NOON });
  assert.equal(finished.remaining, 0);
  assert.equal(finished.nextPageSize, null);
  assert.equal(finished.shown.length, 100);
});

test('the sign-off appears only once every entry is on screen', () => {
  const midway = buildStreamView(stream(100), { todayOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(midway.footer, null);

  const done = buildStreamView(stream(3), { todayOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(done.footer, 'End of the stream · 3 entries');

  const today = buildStreamView(stream(1), { todayOnly: true, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(today.footer, "End of today's stream");

  const empty = buildStreamView([], { todayOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.equal(empty.footer, null);
});

test('the order the server sent is the order the page shows', () => {
  const items = [story('newest', NOON), story('middle', NOON - 1000), story('oldest', YESTERDAY)];
  const view = buildStreamView(items, { todayOnly: false, visibleCount: 40, hasSources: true, nowMs: NOON });
  assert.deepEqual(view.entries.map(entry => entry.id), ['newest', 'middle', 'oldest']);
});
