// Reading one feed, with its short-lived cache. The network, the clock and the usage counter
// are handed in, so a test can prove what this does without touching a socket.

import { normalizeFeedCategories, parseFeedItems } from './feedParsing';

export interface FeedPage {
  ok: boolean;
  status: number;
  text: string;
}

export interface FeedFetchResult {
  items: any[];
  error?: string;
}

export interface FeedFetchOptions {
  // A manual refresh means "read the network", so it skips the cache.
  force?: boolean;
}

export interface FeedFetchDeps {
  fetchPage: (url: string, timeoutMs: number) => Promise<FeedPage>;
  // The publication's own blurb for a feed that carries none.
  fallbackDescription?: (url: string) => string;
  now?: () => number;
  onFetch?: () => void;
  onWarn?: (message: string, error: unknown) => void;
}

const FEED_CACHE_TTL_MS = 5 * 60 * 1000;
const PER_FEED_TIMEOUT_MS = 7000;
// The cache is keyed by a caller-supplied address, so it is capped like the favicon and
// article-text caches: past this many feeds the oldest read is dropped rather than kept.
const FEED_CACHE_MAX = 300;

export interface FeedFetcher {
  fetchFeed: (
    feedUrl: string,
    sourceTitle: string,
    folder: string,
    categories?: unknown,
    options?: FeedFetchOptions,
  ) => Promise<FeedFetchResult>;
}

export function createFeedFetcher(deps: FeedFetchDeps): FeedFetcher {
  const cache = new Map<string, { timestamp: number; items: any[] }>();
  const now = deps.now ?? Date.now;

  const fetchFeed = async (
    feedUrl: string,
    sourceTitle: string,
    folder: string,
    categories?: unknown,
    options: FeedFetchOptions = {},
  ): Promise<FeedFetchResult> => {
    if (!feedUrl) return { items: [], error: 'No feed URL set' };
    const itemCategories = normalizeFeedCategories(categories, folder);
    const cached = options.force ? undefined : cache.get(feedUrl);
    if (cached && now() - cached.timestamp < FEED_CACHE_TTL_MS) {
      return { items: cached.items.map(item => ({ ...item, categories: itemCategories })) };
    }
    try {
      deps.onFetch?.();
      const page = await deps.fetchPage(feedUrl, PER_FEED_TIMEOUT_MS);
      if (page && page.ok && page.text) {
        const parsed = parseFeedItems(page.text, {
          sourceTitle,
          folder,
          baseUrl: feedUrl,
          categories: itemCategories,
          fallbackDescription: deps.fallbackDescription?.(feedUrl),
        });
        if (parsed.length > 0) {
          if (!cache.has(feedUrl) && cache.size >= FEED_CACHE_MAX) {
            const oldest = cache.keys().next().value;
            if (oldest) cache.delete(oldest);
          }
          cache.set(feedUrl, { timestamp: now(), items: parsed });
          return { items: parsed };
        }
        return { items: [], error: 'No readable articles in the feed' };
      }
      return { items: [], error: `Feed responded with ${page?.status ?? 'an error'}` };
    } catch (err: any) {
      deps.onWarn?.(`[FeedFetch] Failed to fetch feed for "${sourceTitle}" (${feedUrl}):`, err?.message || err);
      return { items: [], error: err?.message || 'Feed could not be reached' };
    }
  };

  return { fetchFeed };
}
