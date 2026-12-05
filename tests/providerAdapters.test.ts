import test from 'node:test';
import assert from 'node:assert/strict';

import {
  explainKeyFailure,
  parseModelJson,
  postAnthropicMessage,
  providerEndpoint,
  readOpenAIChatText,
} from '../lib/providerAdapters.ts';

test('a refused key is reported as refused, not as missing', () => {
  const rejected = new Error('AI provider error: 401 {"error":{"message":"Authentication Fails"}}');
  assert.match(explainKeyFailure('DeepSeek', rejected), /DeepSeek rejected the API key in Settings/);

  const unfunded = new Error('AI provider error: 402 {"error":{"message":"Insufficient Balance"}}');
  assert.match(explainKeyFailure('DeepSeek', unfunded), /no credit left/);

  // A provider SDK error that carries the status on the object itself reads the same way.
  assert.match(explainKeyFailure('Gemini', { status: 403 }), /Gemini rejected the API key in Settings/);
  assert.match(explainKeyFailure('Gemini', { status: 429 }), /rate-limiting/);

  // Anything else says the key was not used, and never asks the reader to add one.
  const quiet = explainKeyFailure('DeepSeek', new Error('AI provider request timed out.'));
  assert.match(quiet, /did not answer the search/);
  assert.doesNotMatch(quiet, /add a key/i);
});

test('a provider route is added to a clean HTTPS base URL', () => {
  assert.equal(providerEndpoint('https://api.example.com/v1', 'chat/completions'), 'https://api.example.com/v1/chat/completions');
  assert.equal(providerEndpoint('https://api.example.com/v1/', 'models'), 'https://api.example.com/v1/models');
});

test('a base URL with credentials, a query or a fragment is refused', () => {
  assert.throws(() => providerEndpoint('http://api.example.com', 'chat/completions'), /HTTPS/);
  assert.throws(() => providerEndpoint('https://user:pass@api.example.com', 'chat/completions'), /credentials/);
  assert.throws(() => providerEndpoint('https://api.example.com?key=1', 'chat/completions'), /query/);
  assert.throws(() => providerEndpoint('https://api.example.com#x', 'chat/completions'), /fragment/);
});

test('a model reply is read from plain JSON, a fenced block, or an embedded value', () => {
  assert.deepEqual(parseModelJson('{"a":1}'), { a: 1 });
  assert.deepEqual(parseModelJson('```json\n[{"a":1}]\n```'), [{ a: 1 }]);
  // A reply wrapped in prose is recovered, and an array is preferred to an object inside it.
  assert.deepEqual(parseModelJson('Sure — here it is: {"picked":["x"]} hope that helps'), ['x']);
  assert.deepEqual(parseModelJson('Sure — here it is: {"picked":"x"} hope that helps'), { picked: 'x' });
  assert.throws(() => parseModelJson('not json at all'), /valid JSON/);
});

test('an OpenAI-style reply is read whether its content is text or parts', () => {
  assert.equal(readOpenAIChatText({ choices: [{ message: { content: 'pong' } }] }), 'pong');
  assert.equal(readOpenAIChatText({
    choices: [{ message: { content: [{ text: 'po' }, { text: 'ng' }] } }],
  }), 'pong');
  assert.equal(readOpenAIChatText({}), '');
});

const fakeFetch = (capture: { init?: RequestInit; url?: string }, response: {
  ok?: boolean;
  status?: number;
  body?: unknown;
  text?: string;
} = {}) => (async (url: string, init: RequestInit) => {
  capture.url = url;
  capture.init = init;
  return {
    ok: response.ok ?? true,
    status: response.status ?? 200,
    text: async () => response.text ?? '',
    json: async () => response.body ?? {},
  };
}) as unknown as typeof fetch;

test('the Anthropic call always carries a timer, so a stalled reply cannot hold the socket', async () => {
  const capture: { init?: RequestInit; url?: string } = {};
  await postAnthropicMessage('sk-test', 'hi', 'claude-test', 16, {
    fetchImpl: fakeFetch(capture, { body: { content: [{ text: 'pong' }], usage: {} } }),
  });

  assert.ok(capture.init?.signal instanceof AbortSignal);
  assert.equal(capture.init?.signal?.aborted, false);
});

test('the Anthropic reply brings its text and the tokens it reported', async () => {
  const capture: { init?: RequestInit; url?: string } = {};
  const message = await postAnthropicMessage('sk-test', 'hi', 'claude-test', 64, {
    fetchImpl: fakeFetch(capture, {
      body: {
        content: [{ text: 'pong' }],
        usage: { input_tokens: 12, cache_read_input_tokens: 3, output_tokens: 7 },
      },
    }),
  });

  assert.equal(message.text, 'pong');
  assert.deepEqual(message.usage, { input: 12, cachedInput: 3, output: 7 });
  const body = JSON.parse(String(capture.init?.body));
  assert.equal(body.model, 'claude-test');
  assert.equal(body.max_tokens, 64);
  assert.equal(body.messages[0].content, 'hi');
});

test('a rejected Anthropic call reports the status instead of returning nothing', async () => {
  const capture: { init?: RequestInit; url?: string } = {};
  await assert.rejects(
    postAnthropicMessage('sk-test', 'hi', 'claude-test', 16, {
      fetchImpl: fakeFetch(capture, { ok: false, status: 401, text: 'invalid key' }),
    }),
    /401 invalid key/,
  );
});

test('an Anthropic reply with no text is an error, not an empty story', async () => {
  const capture: { init?: RequestInit; url?: string } = {};
  await assert.rejects(
    postAnthropicMessage('sk-test', 'hi', 'claude-test', 16, {
      fetchImpl: fakeFetch(capture, { body: { content: [] } }),
    }),
    /no message content/,
  );
});
