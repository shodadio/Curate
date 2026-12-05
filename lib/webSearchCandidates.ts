// A web search — Google, Apify's scraper, DeepSeek — answers with web pages, and source discovery
// wants publications. One reader turns any of those result lists into the candidates the RSS
// investigator already takes, and drops the profiles, shops and reference pages that would only
// take a slot from the six results shown.
//
// The shapes differ in wrapper only: Apify stores one record per search page, each holding its own
// organic results, while DeepSeek answers with one record per page. A flat record is a result.

export interface WebSearchCandidate {
  title: string;
  siteUrl: string;
  summary?: string;
}

// Hosts a topic search returns that are never a publication worth following.
const NOT_A_PUBLICATION = [
  'x.com',
  'twitter.com',
  'facebook.com',
  'instagram.com',
  'linkedin.com',
  'tiktok.com',
  'youtube.com',
  'reddit.com',
  'pinterest.com',
  'wikipedia.org',
  'amazon.com',
  'google.com',
];

/** The origin and bare host of a result that is a publication, or null for anything else. */
function publicationSite(rawUrl: unknown): { origin: string; host: string } | null {
  if (typeof rawUrl !== 'string') return null;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  if (!host) return null;
  if (NOT_A_PUBLICATION.some(blocked => host === blocked || host.endsWith(`.${blocked}`))) return null;
  return { origin: parsed.origin, host };
}

const resultsOf = (record: any): any[] => {
  if (Array.isArray(record?.organicResults)) return record.organicResults;
  if (typeof record?.url === 'string') return [record];
  return [];
};

/**
 * Each candidate is a publication, not the article the search happened to land on: the article's
 * origin is what the feed probe wants, since a site's feed lives at the site rather than one post.
 * One publication found through several pages is offered once.
 */
export function webSearchCandidates(records: unknown, limit = 6): WebSearchCandidate[] {
  if (!Array.isArray(records)) return [];

  const candidates: WebSearchCandidate[] = [];
  const seenHosts = new Set<string>();

  for (const record of records) {
    for (const result of resultsOf(record)) {
      if (candidates.length >= limit) return candidates;

      const site = publicationSite(result?.url);
      if (!site || seenHosts.has(site.host)) continue;
      seenHosts.add(site.host);

      const title = typeof result?.title === 'string' && result.title.trim() ? result.title.trim() : site.host;
      const summary =
        typeof result?.description === 'string' ? result.description.trim()
          : typeof result?.snippet === 'string' ? result.snippet.trim()
            : '';

      const candidate: WebSearchCandidate = { title, siteUrl: site.origin };
      if (summary) candidate.summary = summary;
      candidates.push(candidate);
    }
  }

  return candidates;
}
