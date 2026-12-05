import test from 'node:test';
import assert from 'node:assert/strict';

import { isRetiredFeed } from '../lib/retiredFeeds.ts';

test('the retired demo feeds are still retired', () => {
  assert.equal(isRetiredFeed('https://pmresearcher.substack.com/feed'), true);
  assert.equal(isRetiredFeed('https://bhaskar.econ.cam.ac.uk/feed'), true);
  assert.equal(isRetiredFeed('https://www.worldhistory.com/rss'), true);
});

test('the Substack sources that carried nothing are retired', () => {
  for (const feedUrl of [
    'https://michaelfeller.substack.com/feed',
    'https://steven.substack.com/feed',
    'https://hannahfry.substack.com/feed',
    'https://musiclistsmatter.substack.com/feed',
  ]) {
    assert.equal(isRetiredFeed(feedUrl), true, `${feedUrl} must be dropped from a saved library`);
  }
});

test('publications with a similar address are kept', () => {
  for (const feedUrl of [
    'https://stevenbartlett.substack.com/feed',
    'https://hannahfrycooks.substack.com/feed',
    'https://drbhaskardasgupta1.substack.com/feed',
    'https://michaelburnett3.substack.com/feed',
    'https://www.marketsentiment.co/feed',
  ]) {
    assert.equal(isRetiredFeed(feedUrl), false, `${feedUrl} still answers and must stay`);
  }
});

test('a row with no address is not retired', () => {
  assert.equal(isRetiredFeed(undefined), false);
  assert.equal(isRetiredFeed(''), false);
  assert.equal(isRetiredFeed(null), false);
});
