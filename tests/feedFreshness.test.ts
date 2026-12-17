import test from 'node:test';
import assert from 'node:assert/strict';

import { hasNewerThan, isPublishedToday, isWithinLast24Hours, last24HoursEntries, msUntilNextLocalMidnight, publishDateLabel, todaysEntries } from '../lib/feedFreshness.ts';

// Local times on purpose: the cutoff is the reader's own midnight.
const at = (iso: string) => new Date(iso).getTime();

test('anything dated since local midnight counts as today', () => {
  const now = at('2026-11-28T15:00:00');
  assert.equal(isPublishedToday({ publishedAtMs: at('2026-11-28T00:00:00') }, now), true);
  assert.equal(isPublishedToday({ publishedAtMs: at('2026-11-28T14:59:00') }, now), true);
});

test('the last minute of yesterday is not today', () => {
  const justAfterMidnight = at('2026-11-28T00:00:30');
  assert.equal(isPublishedToday({ publishedAtMs: at('2026-11-27T23:59:00') }, justAfterMidnight), false);
  assert.equal(isPublishedToday({ publishedAtMs: at('2026-11-28T00:00:10') }, justAfterMidnight), true);
});

test('an undated entry cannot be claimed for today', () => {
  const now = at('2026-11-28T15:00:00');
  assert.equal(isPublishedToday({}, now), false);
  assert.equal(isPublishedToday({ publishedAtMs: NaN }, now), false);
  assert.equal(isPublishedToday({ publishedAtMs: 0 }, now), false);
});

test('tomorrow is not today', () => {
  assert.equal(isPublishedToday({ publishedAtMs: at('2026-11-29T00:00:01') }, at('2026-11-28T15:00:00')), false);
});

test('the narrowed stream keeps its order and drops everything older', () => {
  const now = at('2026-11-28T15:00:00');
  const entries = [
    { id: 'newest', publishedAtMs: at('2026-11-28T14:00:00') },
    { id: 'yesterday', publishedAtMs: at('2026-11-27T09:00:00') },
    { id: 'undated' },
    { id: 'earlier today', publishedAtMs: at('2026-11-28T06:00:00') },
  ];
  assert.deepEqual(todaysEntries(entries, now).map(entry => entry.id), ['newest', 'earlier today']);
});

test('the rolling 24-hour window keeps yesterday afternoon and drops older or undated entries', () => {
  const now = at('2026-11-28T09:00:00');
  assert.equal(isWithinLast24Hours({ publishedAtMs: at('2026-11-27T10:00:00') }, now), true);
  assert.equal(isWithinLast24Hours({ publishedAtMs: at('2026-11-27T08:59:00') }, now), false);
  assert.equal(isWithinLast24Hours({}, now), false);
  assert.deepEqual(last24HoursEntries([
    { id: 'recent', publishedAtMs: at('2026-11-27T12:00:00') },
    { id: 'old', publishedAtMs: at('2026-11-26T12:00:00') },
  ], now).map(entry => entry.id), ['recent']);
});

test('a card dateline follows the reader\'s calendar, not the server\'s', () => {
  const justAfterMidnight = new Date(2026, 10, 30, 0, 30).getTime();
  const lateLastNight = new Date(2026, 10, 29, 23, 50).getTime();
  // The server built this card while its own clock still read the 29th and wrote "Today".
  assert.equal(
    publishDateLabel({ publishedAtMs: lateLastNight, publishedAt: 'Today, 40m ago' }, justAfterMidnight),
    'Nov 29, 2026',
    'the reader has already turned the page',
  );
  assert.equal(
    publishDateLabel({ publishedAtMs: new Date(2026, 10, 30, 0, 10).getTime() }, justAfterMidnight),
    'Today, 20m ago',
  );

  const afternoon = new Date(2026, 10, 30, 15, 0).getTime();
  assert.equal(
    publishDateLabel({ publishedAtMs: new Date(2026, 10, 30, 12, 0).getTime() }, afternoon),
    'Today, 3h ago',
  );
  assert.equal(
    publishDateLabel({ publishedAtMs: new Date(2026, 10, 30, 16, 0).getTime() }, afternoon),
    'Nov 30, 2026',
    'a future-dated post is dated rather than claimed for today',
  );
});

test('a page can tell how long its reader\'s day has left', () => {
  assert.equal(msUntilNextLocalMidnight(new Date(2026, 10, 30, 12, 0).getTime()), 12 * 60 * 60 * 1000);
  assert.equal(msUntilNextLocalMidnight(new Date(2026, 10, 30, 23, 59).getTime()), 60 * 1000);
  // Exactly on midnight the next turn is a whole day away, never nothing.
  assert.equal(msUntilNextLocalMidnight(new Date(2026, 10, 30, 0, 0).getTime()), 24 * 60 * 60 * 1000);
});

test('a card the server never dated keeps the label it was given', () => {
  assert.equal(publishDateLabel({ publishedAt: 'Recently' }, 0), 'Recently');
  assert.equal(publishDateLabel({}, 0), '');
});

test('a feed refresh only asks for a rebuild when it brought something newer', () => {
  const edition = [{ publishedAtMs: at('2026-11-28T10:00:00') }];
  assert.equal(hasNewerThan([{ publishedAtMs: at('2026-11-28T11:00:00') }], edition), true);
  assert.equal(hasNewerThan([{ publishedAtMs: at('2026-11-28T09:00:00') }], edition), false);
  assert.equal(hasNewerThan([], edition), false, 'nothing came back to pick up');
  assert.equal(hasNewerThan([{}], edition), false, 'an undated feed proves nothing');
  assert.equal(hasNewerThan([{ publishedAtMs: at('2026-11-28T11:00:00') }], []), true,
    'an empty edition is behind any dated story');
});

test('an empty or missing list narrows to nothing rather than failing', () => {
  assert.deepEqual(todaysEntries([], 0), []);
  assert.deepEqual(todaysEntries(undefined as unknown as [], 0), []);
});
