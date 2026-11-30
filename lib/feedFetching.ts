// Reading one feed, with its short-lived cache. The network, the clock and the usage counter
// are handed in, so a test can prove what this does without touching a socket.

import { normalizeFeedCategories, parseFeedItems, type FeedParseContext } from './feedParsing';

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
  parse?: (xml: string, context: FeedParseContext) => any[];
  // The publication's own blurb for a feed that carries none.
  fallbackDescription?: (url: string) => string;
  ttlMs?: number;
  perFeedTimeoutMs?: number;
  now?: () => number;
  onFetch?: () => void;
  onWarn?: (message: string, error: unknown) => void;
}

export const FEED_CACHE_TTL_MS = 5 * 60 * 1000;
const PER_FEED_TIMEOUT_MS = 7000;

export interface FeedFetcher {
  fetchFeed: (
    feedUrl: string,
    sourceTitle: string,
    folder: string,
    categories?: unknown,
    options?: FeedFetchOptions,
  ) => Promise<FeedFetchResult>;
  cacheSize: () => number;
  clearCache: () => void;
}

export function createFeedFetcher(deps: FeedFetchDeps): FeedFetcher {
  const cache = new Map<string, { timestamp: number; items: any[] }>();
  const ttlMs = deps.ttlMs ?? FEED_CACHE_TTL_MS;
  const now = deps.now ?? Date.now;
  const parse = deps.parse ?? parseFeedItems;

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
    if (cached && now() - cached.timestamp < ttlMs) {
      return { items: cached.items.map(item => ({ ...item, categories: itemCategories })) };
    }
    try {
      deps.onFetch?.();
      const page = await deps.fetchPage(feedUrl, deps.perFeedTimeoutMs ?? PER_FEED_TIMEOUT_MS);
      if (page && page.ok && page.text) {
        const parsed = parse(page.text, {
          sourceTitle,
          folder,
          baseUrl: feedUrl,
          categories: itemCategories,
          fallbackDescription: deps.fallbackDescription?.(feedUrl),
        });
        if (parsed.length > 0) {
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

  return { fetchFeed, cacheSize: () => cache.size, clearCache: () => cache.clear() };
}
