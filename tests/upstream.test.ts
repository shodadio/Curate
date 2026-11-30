import test from 'node:test';
import assert from 'node:assert/strict';

import { compareBuildWithMain, parseUpstream } from '../lib/upstream.ts';

const MAIN = '0123456789abcdef0123456789abcdef01234567';
const OTHER = '89abcdef0123456789abcdef0123456789abcdef';
const BUILT_AT = '2026-11-30T10:09:17.000Z';
const CHECKED_AT = '2026-11-30T11:02:00.000Z';

const build = (patch: Partial<{ commit: string; builtAt: string }> = {}) => ({
  commit: '',
  builtAt: BUILT_AT,
  ...patch,
});

const upstream = (patch: Partial<{ commit: string; committedAt: string }> = {}) => ({
  commit: MAIN,
  committedAt: '2026-11-30T09:12:00.000Z',
  ...patch,
});

test('a build on main head is up to date', () => {
  assert.deepEqual(compareBuildWithMain(build({ commit: MAIN.toUpperCase() }), upstream()), { kind: 'matching' });
});

test('a different commit is reported as different, not as current', () => {
  assert.deepEqual(compareBuildWithMain(build({ commit: OTHER }), upstream()), { kind: 'different-commit' });
});

test('a snapshot built after main was last touched reports no newer commits', () => {
  assert.deepEqual(compareBuildWithMain(build(), upstream()), {
    kind: 'no-newer-on-main',
    mainCommittedAt: '2026-11-30T09:12:00.000Z',
  });
});

test('a snapshot older than main reports newer work on main', () => {
  assert.deepEqual(compareBuildWithMain(build(), upstream({ committedAt: '2026-11-30T12:40:00.000Z' })), {
    kind: 'main-newer',
    mainCommittedAt: '2026-11-30T12:40:00.000Z',
  });
});

test('a snapshot with no usable times is not guessed at', () => {
  assert.deepEqual(compareBuildWithMain(build({ builtAt: '' }), upstream()), { kind: 'unclear' });
  assert.deepEqual(compareBuildWithMain(build(), upstream({ committedAt: 'not a date' })), { kind: 'unclear' });
});

test('a reached main parses with its commit and check time', () => {
  assert.deepEqual(
    parseUpstream({ ok: true, commit: MAIN.toUpperCase(), committedAt: '2026-11-30T09:12:00Z', checkedAt: CHECKED_AT }),
    { ok: true, commit: MAIN, committedAt: '2026-11-30T09:12:00Z', checkedAt: CHECKED_AT },
  );
});

test('an unreachable main parses as a plain failure with its check time', () => {
  assert.deepEqual(parseUpstream({ ok: false, checkedAt: CHECKED_AT }), {
    ok: false,
    checkedAt: CHECKED_AT,
  });
});

test('a malformed or uncomparable report is rejected', () => {
  assert.equal(parseUpstream(null), null);
  assert.equal(parseUpstream('<html></html>'), null);
  assert.equal(parseUpstream({}), null);
  assert.equal(parseUpstream({ ok: true, commit: '0123456', committedAt: '2026-11-30T09:12:00Z' }), null);
  assert.equal(parseUpstream({ ok: true, commit: MAIN, committedAt: '' }), null);
});
