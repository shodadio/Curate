// A reader who already pays for digests with DeepSeek needs no second key to search the web:
// DeepSeek's Search API takes the same bearer token as its chat models and answers with one record
// per web page, which lib/webSearchCandidates.ts already reads into publications. What is specific
// to DeepSeek is the endpoint, the request body, and knowing when it is DeepSeek at all.

import { webSearchCandidates, type WebSearchCandidate } from './webSearchCandidates';

// The screen offers six publications. Ten pages leaves room for the profiles and shops that are
// dropped, without paying for results nobody will see: the price is per request, not per result.
export const DEEPSEEK_SEARCH_COUNT = 10;

/** True when a configured provider base URL belongs to DeepSeek's own API. */
export function isDeepSeekBaseUrl(baseUrl: string): boolean {
  try {
    const host = new URL(baseUrl.trim()).hostname.toLowerCase();
    return host === 'deepseek.com' || host.endsWith('.deepseek.com');
  } catch {
    return false;
  }
}

// The Search endpoint sits beside whichever DeepSeek base URL the reader configured — with or
// without the `/v1` suffix its OpenAI-compatible clients use.
export function deepseekSearchUrl(baseUrl: string): string {
  const url = new URL(baseUrl.trim());
  return `${url.origin}/v1/tools/search`;
}

export function deepseekSearchInput(query: string): { query: string; count: number } {
  return { query: query.trim(), count: DEEPSEEK_SEARCH_COUNT };
}

/** The Search API's `results`, read as the publications the feed investigator probes. */
export function deepseekCandidatesFromResults(data: unknown, limit = 6): WebSearchCandidate[] {
  return webSearchCandidates((data as any)?.results, limit);
}
