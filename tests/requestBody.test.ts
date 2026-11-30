import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseFeedStreamBody,
  parseProviderTestBody,
  readBody,
  readBoolean,
  readString,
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
  });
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
