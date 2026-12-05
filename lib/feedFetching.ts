// Reading one feed, with its short-lived cache. The network, the clock and the usage counter
// are handed in, so a test can prove what this does without touching a socket.

import { normalizeFeedCategories, parseFeedItems } from './feedParsing';

// What the last read offered as a way to ask "has this changed?" — the ETag and Last-Modified
// header, with the address they came from so a redirect target is never sent another feed's
// validators. A feed that sends neither is read whole, exactly as before.
export interface FeedValidators {
  url?: string;
  etag?: string;
  lastModified?: string;
}

export interface FeedPage {
  ok: boolean;
  status: number;
  text: string;
  // A 304: what we already hold is still current, so no body was sent.
  notModified?: boolean;
  etag?: string;
  lastModified?: string;
  // The address that answered, after any redirects.
  url?: string;
}

export interface FeedFetchResult {
  items: any[];
  error?: string;
}

export interface FeedFetchOptions {
  // A manual refresh means "read the network", so it skips the cache and asks nothing.
  force?: boolean;
}

export interface FeedFetchDeps {
  fetchPage: (url: string, timeoutMs: number, validators?: FeedValidators) => Promise<FeedPage>;
  // The publication's own blurb for a feed that carries none.
  fallbackDescription?: (url: string) => string;
  now?: () => number;
  onFetch?: () => void;
  onWarn?: (message: string, error: unknown) => void;
}

// A publication's home or signed-in address answers with a web page, not a feed. Naming that
// points at the fix — the feed address — instead of blaming the publication.
const looksLikeWebPage = (text: string): boolean => /^\s*(?:<!doctype\s+html|<html\b)/i.test(text.slice(0, 512));

const FEED_CACHE_TTL_MS = 5 * 60 * 1000;
const PER_FEED_TIMEOUT_MS = 7000;
// The cache is keyed by a caller-supplied address, so it is capped like the favicon and
// article-text caches: past this many feeds the oldest read is dropped rather than kept.
const FEED_CACHE_MAX = 300;
// A feed that keeps answering 304 would otherwise never be read again: a copy is read whole
// after half a day even when the feed still insists it has not changed.
const FEED_FULL_READ_MS = 12 * 60 * 60 * 1000;

interface FeedCacheEntry {
  timestamp: number;
  // When the body was last read whole, as opposed to answered with a 304.
  fullReadAt: number;
  items: any[];
  validators?: FeedValidators;
}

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
  const cache = new Map<string, FeedCacheEntry>();
  const now = deps.now ?? Date.now;

  // A cached story keeps its words but not the request that asked for it: a publication can be
  // renamed, move folder or change its labels while the feed's body stays byte-identical, and a
  // cache hit and a 304 both hand back a copy read under the old ones. Every read is stamped with
  // the source as the caller now describes it.
  const withRequestContext = (
    items: any[],
    sourceTitle: string,
    folder: string,
    categories: string[],
  ): any[] =>
    items.map(item => ({
      ...item,
      source: sourceTitle,
      folder: folder || 'General',
      categories,
      why: `From your ${sourceTitle} subscription.`,
    }));

  // Oldest-first eviction, and a re-read entry moves to the newest position.
  const remember = (feedUrl: string, entry: FeedCacheEntry): void => {
    cache.delete(feedUrl);
    while (cache.size >= FEED_CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (!oldest) break;
      cache.delete(oldest);
    }
    cache.set(feedUrl, entry);
  };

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
      return { items: withRequestContext(cached.items, sourceTitle, folder, itemCategories) };
    }
    try {
      deps.onFetch?.();
      // Only a copy still in hand can be answered by a 304, and a manual refresh is the reader
      // asking for the network, so it asks nothing.
      // Past the ceiling the copy is read whole even though the feed would answer 304: a
      // validator that never changes must not freeze a publication's stream forever.
      const cachedFullReadAt = cached?.fullReadAt ?? cached?.timestamp ?? 0;
      const dueFullRead = Boolean(cached) && now() - cachedFullReadAt >= FEED_FULL_READ_MS;
      const page = await deps.fetchPage(
        feedUrl,
        PER_FEED_TIMEOUT_MS,
        options.force || dueFullRead ? undefined : cached?.validators,
      );
      if (page?.notModified && cached) {
        // The feed answered without a body: the stories already read are this read's stories,
        // and the answer is fresh for another window.
        remember(feedUrl, {
          timestamp: now(),
          items: cached.items,
          fullReadAt: cached.fullReadAt ?? cached.timestamp,
          validators: {
            url: cached.validators?.url ?? feedUrl,
            etag: page.etag || cached.validators?.etag,
            lastModified: page.lastModified || cached.validators?.lastModified,
          },
        });
        return { items: withRequestContext(cached.items, sourceTitle, folder, itemCategories) };
      }
      if (page && page.ok && page.text) {
        const parsed = parseFeedItems(page.text, {
          sourceTitle,
          folder,
          baseUrl: feedUrl,
          categories: itemCategories,
          fallbackDescription: deps.fallbackDescription?.(feedUrl),
        });
        if (parsed.length > 0) {
          remember(feedUrl, {
            timestamp: now(),
            fullReadAt: now(),
            items: parsed,
            validators: page.etag || page.lastModified
              ? { url: page.url || feedUrl, etag: page.etag, lastModified: page.lastModified }
              : undefined,
          });
          return { items: parsed };
        }
        return {
          items: [],
          error: looksLikeWebPage(page.text)
            ? 'That address is a web page, not a feed'
            : 'No readable articles in the feed',
        };
      }
      return { items: [], error: `Feed responded with ${page?.status ?? 'an error'}` };
    } catch (err: any) {
      deps.onWarn?.(`[FeedFetch] Failed to fetch feed for "${sourceTitle}" (${feedUrl}):`, err?.message || err);
      return { items: [], error: err?.message || 'Feed could not be reached' };
    }
  };

  return { fetchFeed };
}
