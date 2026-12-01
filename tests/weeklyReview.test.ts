import test from 'node:test';
import assert from 'node:assert/strict';

import { WEEK_MS, readWeeklyHistory, summarizeWeek, type WeeklyReadingItem } from '../lib/weeklyReview.ts';

const NOW = Date.parse('2026-11-30T12:00:00Z');

const item = (id: string, minutesSpent: number, completedAt: number, folder = 'Strategy'): WeeklyReadingItem => ({
  id,
  title: `Story ${id}`,
  source: 'Example',
  folder,
  readTime: `${minutesSpent} min read`,
  minutesSpent,
  completedAt,
});

test('stored history keeps real stories and drops the demo ones', () => {
  const raw = JSON.stringify([
    item('wh_1', 5, NOW),
    item('live_abc', 12, NOW),
  ]);
  assert.deepEqual(readWeeklyHistory(raw).map(story => story.id), ['live_abc']);
});

test('history that is missing or damaged reads as empty, not as a crash', () => {
  assert.deepEqual(readWeeklyHistory(null), []);
  assert.deepEqual(readWeeklyHistory(''), []);
  assert.deepEqual(readWeeklyHistory('not json'), []);
  assert.deepEqual(readWeeklyHistory('{"days":[]}'), []);
});

test('only the last seven days count towards the week', () => {
  const summary = summarizeWeek([
    item('this-week', 20, NOW - 2 * 24 * 60 * 60 * 1000),
    item('too-old', 90, NOW - WEEK_MS - 1),
  ], NOW);

  assert.deepEqual(summary.recent.map(story => story.id), ['this-week']);
  assert.equal(summary.totalMinutes, 20);
});

test('the week names the folder that took the most time', () => {
  const summary = summarizeWeek([
    item('a', 10, NOW, 'Strategy'),
    item('b', 15, NOW, 'Economics'),
    item('c', 5, NOW, 'Economics'),
  ], NOW);

  assert.equal(summary.totalMinutes, 30);
  assert.equal(summary.topTopic, 'Economics');
});

test('the week names a story by its category, ahead of the folder it is filed in', () => {
  const story: WeeklyReadingItem = { ...item('a', 10, NOW, 'General'), categories: ['General', 'AI and Technology'] };
  const summary = summarizeWeek([story, item('b', 5, NOW, 'Economics')], NOW);

  assert.equal(summary.topTopic, 'AI and Technology');
});

test('an empty folder is counted under General, and an empty week has no topic', () => {
  assert.equal(summarizeWeek([item('a', 5, NOW, ' Uncategorized ')], NOW).topTopic, 'General');
  assert.equal(summarizeWeek([], NOW).topTopic, '—');
  assert.equal(summarizeWeek([], NOW).totalMinutes, 0);
});
