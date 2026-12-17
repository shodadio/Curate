import { last24HoursEntries } from './feedFreshness';

// One page of the stream. The list keeps the order it arrived in: the server has already put
// the newest story first, and re-sorting here would only disagree with the digest's own order.
export const STREAM_PAGE_SIZE = 40;

// Which empty page the reader is looking at, if any. A feed with nothing from the last day is a
// different page from a feed that has never answered, and only one of them offers "show
// every entry".
export type StreamEmptyState = 'no-subscriptions' | 'no-entries' | 'none-today' | null;

export interface StreamViewOptions {
  // Narrowing to the last 24 hours. This is the default way of looking, not a saved setting.
  recentOnly: boolean;
  // How many entries the reader has asked to see, grown by the "show more" button.
  visibleCount: number;
  pageSize?: number;
  loading?: boolean;
  // The first slice is on screen and the rest of the library is still being read. The page is
  // not empty then, however few entries have arrived so far.
  filling?: boolean;
  hasSources: boolean;
  // Pinned in tests; the page lets it default to the clock.
  nowMs?: number;
}

export interface StreamView<T> {
  // Every entry the current filter keeps, and the ones inside the reader's page.
  entries: T[];
  shown: T[];
  remaining: number;
  // How many the next "show more" adds, or null once the end is in sight.
  nextPageSize: number | null;
  // The line under the heading.
  summary: string;
  // The sign-off under the last entry, or null while entries remain below the fold.
  footer: string | null;
  empty: StreamEmptyState;
}

const entriesLabel = (count: number): string => `${count} ${count === 1 ? 'entry' : 'entries'}`;

export function buildStreamView<T extends { publishedAtMs?: number }>(
  items: T[],
  options: StreamViewOptions,
): StreamView<T> {
  const pageSize = options.pageSize ?? STREAM_PAGE_SIZE;
  const entries = options.recentOnly ? last24HoursEntries(items, options.nowMs) : items;
  const shown = entries.slice(0, Math.max(0, options.visibleCount));
  const remaining = Math.max(0, entries.length - shown.length);

  // While the feed is being read, the page says so instead of reporting a count that is about
  // to be replaced.
  const summary = options.loading
    ? 'Loading stream…'
    : options.recentOnly
      ? `${entriesLabel(entries.length)}${options.filling ? ' so far' : ''} from the last 24 hours · newest first`
      : `${entriesLabel(items.length)}${options.filling ? ' so far' : ''} · everything read from your feeds, newest first`;

  // Nothing to show is only a dead end when there are no sources at all. A feed that has
  // entries, none of them from the last day, offers the way back out instead.
  const empty: StreamEmptyState = options.loading || options.filling || entries.length > 0
    ? null
    : !options.hasSources
      ? 'no-subscriptions'
      : items.length > 0
        ? 'none-today'
        : 'no-entries';

  const footer = !options.loading && !options.filling && entries.length > 0 && remaining === 0
    ? options.recentOnly
      ? 'End of the last 24 hours'
      : `End of the stream · ${entriesLabel(entries.length)}`
    : null;

  return {
    entries,
    shown,
    remaining,
    nextPageSize: remaining > 0 ? Math.min(pageSize, remaining) : null,
    summary,
    footer,
    empty,
  };
}
