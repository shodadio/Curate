// Folding what a feed read reported back onto the library rows. It lives outside the screen so
// the two rules that matter can be tested without rendering anything: which row a story belongs
// to, and when a row already says what this read would say.

export interface SyncedSource {
  title: string;
  description?: string;
  descriptionFetchFailed?: boolean;
  status?: string;
  failingReason?: string;
  lastSyncedAt?: number;
  consecutiveFailures?: number;
}

export interface FeedItemMetadata {
  source?: string;
  sourceDescription?: string;
}

// A second read inside a minute must not churn state or storage for an answer we already have.
export const FRESH_SYNC_MS = 60 * 1000;

const sourceKey = (title?: string): string => (title || '').trim().toLowerCase();

// Returns the same array when nothing changed, so a quiet read does not look like an edit.
export function applySourceMetadata<T extends SyncedSource>(
  sources: T[],
  items: FeedItemMetadata[],
  nowMs: number = Date.now(),
): T[] {
  if (!Array.isArray(sources) || sources.length === 0) return sources;
  if (!Array.isArray(items) || items.length === 0) return sources;

  const seen = new Set<string>();
  const descriptions = new Map<string, string>();
  items.forEach(item => {
    const key = sourceKey(item?.source);
    if (!key) return;
    seen.add(key);
    const description = (item?.sourceDescription || '').trim();
    // The first blurb wins: a feed repeats its own description on every story.
    if (description && !descriptions.has(key)) descriptions.set(key, description);
  });
  if (seen.size === 0) return sources;

  let changed = false;
  const next = sources.map(source => {
    const key = sourceKey(source.title);
    if (!seen.has(key)) return source;
    const description = descriptions.get(key) || source.description;
    const alreadyFresh = source.status === 'active' && !source.failingReason &&
      source.description === description &&
      typeof source.lastSyncedAt === 'number' && nowMs - source.lastSyncedAt < FRESH_SYNC_MS;
    if (alreadyFresh) return source;

    changed = true;
    // A feed that answered is healthy again: the failure count is what pauses a feed that has
    // stopped working, so a real answer resets it.
    return {
      ...source,
      description,
      descriptionFetchFailed: description ? false : source.descriptionFetchFailed,
      lastSyncedAt: nowMs,
      status: 'active',
      failingReason: undefined,
      consecutiveFailures: 0,
    } as T;
  });

  return changed ? next : sources;
}
