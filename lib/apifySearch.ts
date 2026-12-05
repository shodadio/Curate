// Source discovery has three ways out to the open web: a grounded Gemini call the reader's own key
// pays for, a DeepSeek Search call the reader's own OpenAI-compatible key pays for, and Apify's
// Google Search actor a deployment's token pays for. The actor answers with one record per search
// page, each carrying its own list of organic results; lib/webSearchCandidates.ts reads those into
// publications. What is specific to Apify is the actor, its input and its token.

export const APIFY_SEARCH_ACTOR = 'apify~google-search-scraper';

export interface ApifySearchInput {
  queries: string;
  maxPagesPerQuery: number;
}

// One page of results is about ten answers, which is more than the six the screen shows; a second
// page rarely changes a topic search and costs another scraped page. `queries` is the actor's only
// required field.
export function apifySearchInput(query: string, maxPagesPerQuery = 1): ApifySearchInput {
  return { queries: query.trim(), maxPagesPerQuery };
}

// The actor's synchronous API answers with the run's dataset items, so one call is one search. The
// token travels as a query parameter because that is the shape of Apify's own endpoint; the URL is
// built here so no caller has to remember it, and it is never logged.
export function apifySearchUrl(token: string): string {
  return `https://api.apify.com/v2/acts/${APIFY_SEARCH_ACTOR}/run-sync-get-dataset-items?token=${encodeURIComponent(token.trim())}`;
}
