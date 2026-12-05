import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEEPSEEK_SEARCH_COUNT,
  deepseekCandidatesFromResults,
  deepseekSearchInput,
  deepseekSearchUrl,
  isDeepSeekBaseUrl,
} from '../lib/deepseekSearch.ts';

test('the search goes beside whichever DeepSeek base URL the reader configured', () => {
  assert.equal(deepseekSearchUrl('https://api.deepseek.com'), 'https://api.deepseek.com/v1/tools/search');
  assert.equal(deepseekSearchUrl(' https://api.deepseek.com/v1 '), 'https://api.deepseek.com/v1/tools/search');
});

test('only a DeepSeek base URL is spent on a DeepSeek search', () => {
  assert.equal(isDeepSeekBaseUrl('https://api.deepseek.com'), true);
  assert.equal(isDeepSeekBaseUrl('https://api.deepseek.com/v1'), true);
  assert.equal(isDeepSeekBaseUrl('https://openrouter.ai/api/v1'), false);
  assert.equal(isDeepSeekBaseUrl('https://api.deepseek.com.example/host'), false);
  assert.equal(isDeepSeekBaseUrl(''), false);
  assert.equal(isDeepSeekBaseUrl('not a url'), false);
});

test('the search asks for a page of results and nothing it does not need', () => {
  assert.deepEqual(deepseekSearchInput('  Byzantine history '), {
    query: 'Byzantine history',
    count: DEEPSEEK_SEARCH_COUNT,
  });
});

test('the Search API answers with results the shared reader turns into publications', () => {
  const candidates = deepseekCandidatesFromResults({
    results: [
      { title: 'The History Blog', url: 'https://www.thehistoryblog.com/archives/1', snippet: 'A blog about the ancient world.' },
      { title: 'A thread', url: 'https://x.com/someone/status/1', snippet: 'Not a publication.' },
      { title: 'The History Blog again', url: 'https://thehistoryblog.com/archives/2', snippet: 'The same site from another page.' },
      { title: 'Byzantium Notes', url: 'https://byzantium.example/post', snippet: 'Notes on the eastern empire.' },
    ],
  });

  assert.deepEqual(candidates, [
    { title: 'The History Blog', siteUrl: 'https://www.thehistoryblog.com', summary: 'A blog about the ancient world.' },
    { title: 'Byzantium Notes', siteUrl: 'https://byzantium.example', summary: 'Notes on the eastern empire.' },
  ]);
});

test('a search that found nothing, or a reply that is not a result list, reads as empty', () => {
  assert.deepEqual(deepseekCandidatesFromResults({ results: [] }), []);
  assert.deepEqual(deepseekCandidatesFromResults({}), []);
  assert.deepEqual(deepseekCandidatesFromResults(null), []);
  assert.deepEqual(deepseekCandidatesFromResults({ results: 'nope' }), []);
});
