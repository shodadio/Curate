import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applySourceMetadata, FRESH_SYNC_MS } from '../lib/sourceSync';

const NOW = 1_700_000_000_000;

interface TestSource {
  title: string;
  feedUrl: string;
  description?: string;
  status?: string;
  failingReason?: string;
  consecutiveFailures?: number;
  lastSyncedAt?: number;
}

const source = (title: string, extra: Partial<TestSource> = {}): TestSource => ({
  title,
  feedUrl: `https://example.com/${title.toLowerCase()}`,
  description: '',
  status: 'failing',
  failingReason: 'Timed out',
  consecutiveFailures: 3,
  ...extra,
});

test('a story from a feed puts that feed description on its row', () => {
  const sources = [source('Stratechery')];
  const next = applySourceMetadata(
    sources,
    [{ source: ' Stratechery ', sourceDescription: 'Ben Thompson on strategy.' }],
    NOW,
  );
  assert.equal(next[0].description, 'Ben Thompson on strategy.');
  assert.equal(next[0].lastSyncedAt, NOW);
});

test('an answering feed is healthy again, with its failure count cleared', () => {
  const next = applySourceMetadata([source('Stratechery')], [{ source: 'Stratechery' }], NOW);
  assert.equal(next[0].status, 'active');
  assert.equal(next[0].failingReason, undefined);
  assert.equal(next[0].consecutiveFailures, 0);
});

test('the row keeps its old description when this read carries none', () => {
  const sources = [source('Stratechery', { description: 'Older blurb.', status: 'active', failingReason: undefined, consecutiveFailures: 0 })];
  const next = applySourceMetadata(sources, [{ source: 'Stratechery' }], NOW);
  assert.equal(next[0].description, 'Older blurb.');
});

test('a second read inside a minute leaves an already-fresh row alone', () => {
  const fresh = source('Stratechery', {
    description: 'Ben Thompson on strategy.',
    status: 'active',
    failingReason: undefined,
    consecutiveFailures: 0,
    lastSyncedAt: NOW - FRESH_SYNC_MS / 2,
  });
  const items = [{ source: 'Stratechery', sourceDescription: 'Ben Thompson on strategy.' }];
  const next = applySourceMetadata([fresh], items, NOW);
  assert.equal(next[0], fresh);
  assert.equal(next[0].lastSyncedAt, NOW - FRESH_SYNC_MS / 2);
});

test('a row whose feed did not answer is untouched, and an empty read changes nothing', () => {
  const sources = [source('Stratechery'), source('Daring Fireball')];
  const next = applySourceMetadata(sources, [{ source: 'Daring Fireball', sourceDescription: 'John Gruber.' }], NOW);
  assert.equal(next[0], sources[0]);
  assert.equal(next[1].description, 'John Gruber.');

  assert.equal(applySourceMetadata(sources, [], NOW), sources);
  assert.equal(applySourceMetadata(sources, [{ source: '   ' }], NOW), sources);
});

test('only the first blurb in a read is used', () => {
  const next = applySourceMetadata(
    [source('Stratechery')],
    [
      { source: 'Stratechery', sourceDescription: 'First.' },
      { source: 'Stratechery', sourceDescription: 'Second.' },
    ],
    NOW,
  );
  assert.equal(next[0].description, 'First.');
});
