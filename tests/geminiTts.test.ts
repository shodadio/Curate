import test from 'node:test';
import assert from 'node:assert/strict';

import { generateGeminiSpeech, parseGeminiTtsRequest } from '../lib/geminiTts.ts';
import { pcm16ToWavBytes } from '../lib/wav.ts';

test('a Google TTS request trims text and accepts only the offered voices', () => {
  const voices = ['Kore', 'Charon', 'Aoede', 'Puck', 'Zephyr', 'Sulafat'];
  for (const voice of voices) {
    assert.deepEqual(parseGeminiTtsRequest({ text: '  Read this.  ', voice }), { text: 'Read this.', voice });
  }
});

test('a Google TTS request rejects missing, oversized, or unoffered input', () => {
  assert.equal(parseGeminiTtsRequest(null), null);
  assert.equal(parseGeminiTtsRequest({ text: '  ', voice: 'Kore' }), null);
  assert.equal(parseGeminiTtsRequest({ text: 'Hello', voice: 'not-a-voice' }), null);
  assert.equal(parseGeminiTtsRequest({ text: 'x'.repeat(4001), voice: 'Kore' }), null);
});



test('Gemini TTS sends the selected voice and returns the provider WAV', async () => {
  const expected = pcm16ToWavBytes(new Uint8Array([1, 2, 3, 4]));
  let capturedUrl = '';
  let capturedInit: RequestInit | undefined;
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    capturedUrl = String(url);
    capturedInit = init;
    return new Response(JSON.stringify({
      steps: [{ type: 'model_output', content: [{ type: 'audio', data: Buffer.from(expected).toString('base64') }] }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  const audio = await generateGeminiSpeech('server-key', { text: 'Read this.', voice: 'Kore' }, fetchImpl);

  assert.deepEqual(audio, expected);
  assert.equal(capturedUrl, 'https://generativelanguage.googleapis.com/v1beta/interactions');
  assert.equal(new Headers(capturedInit?.headers).get('x-goog-api-key'), 'server-key');
  const body = JSON.parse(String(capturedInit?.body));
  assert.equal(body.model, 'gemini-3.8-flash-lite-tts');
  assert.equal(body.input[0].content[0].text, 'Read this.');
  assert.deepEqual(body.generation_config.speech_config, [{ voice: 'Kore' }]);
  assert.equal(body.response_format.type, 'audio');
  assert.ok(capturedInit?.signal instanceof AbortSignal);
});

test('Gemini TTS explains access denial and rejects provider errors or missing audio', async () => {
  const forbiddenFetch = (async () => new Response(JSON.stringify({ error: { status: 'PERMISSION_DENIED' } }), { status: 403 })) as typeof fetch;
  await assert.rejects(
    generateGeminiSpeech('server-key', { text: 'Read this.', voice: 'Kore' }, forbiddenFetch),
    /Check the Gemini API key and project access/,
  );

  const failedFetch = (async () => new Response(JSON.stringify({ error: { message: 'quota exhausted' } }), { status: 429 })) as typeof fetch;
  await assert.rejects(
    generateGeminiSpeech('server-key', { text: 'Read this.', voice: 'Kore' }, failedFetch),
    /429.*quota exhausted/,
  );

  const emptyFetch = (async () => new Response(JSON.stringify({ steps: [] }), { status: 200 })) as typeof fetch;
  await assert.rejects(
    generateGeminiSpeech('server-key', { text: 'Read this.', voice: 'Kore' }, emptyFetch),
    /no audio/i,
  );
});
