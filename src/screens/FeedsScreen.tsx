import type { ReactNode } from 'react';
import { AlertCircle, CalendarDays, CheckCheck, LoaderCircle, RefreshCw } from 'lucide-react';

import type { DigestItem, SourceItem, TabId } from '../types';
import { useFeedsScreen } from './useFeedsScreen';

interface FeedsScreenProps {
  articles: DigestItem[];
  loading: boolean;
  // True once the first slice is on screen while the rest of the library is still being read.
  filling: boolean;
  error: string | null;
  onRetry: () => void;
  renderKey: number;
  sources: SourceItem[];
  selectedFeedSource: string | null;
  readSourceIds: string[];
  refreshingAllFeeds: boolean;
  feedReturnToSources: boolean;
  feedArticleReturn: DigestItem | null;
  setActiveTab: (tab: TabId) => void;
  setFeedReturnToSources: (value: boolean) => void;
  returnToArticleFromFeed: () => void;
  handleOpenFeedStream: (sourceTitle: string, sourceId?: string, returnTo?: 'sources') => void;
  handleRefreshAllFeeds: () => Promise<void>;
  markAllSourcesAsRead: () => void;
  markAllSourcesAsUnread: () => void;
  renderStoryEntry: (item: DigestItem, inSavedQueue: boolean) => ReactNode;
}

const FeedSkeleton = () => (
  <div className="space-y-8" aria-hidden="true">
    {[0, 1, 2, 3].map(index => (
      <div key={index} className={index === 0 ? '' : 'border-t border-line pt-5'}>
        <div className="flex items-baseline justify-between gap-3">
          <div className="h-3 w-32 animate-pulse rounded bg-line-muted" />
          <div className="h-3 w-16 animate-pulse rounded bg-line-muted" />
        </div>
        <div className="mt-3 h-6 w-4/5 animate-pulse rounded bg-line-muted" />
        <div className="mt-2 h-6 w-2/3 animate-pulse rounded bg-line-muted" />
        <div className="mt-3 h-4 w-full animate-pulse rounded bg-line-muted" />
        <div className="mt-2 h-4 w-5/6 animate-pulse rounded bg-line-muted" />
      </div>
    ))}
  </div>
);

// The stream of what the reader follows, newest first, with the 24-hour filter and its paging.
// The filter and page size live in its hook, so changing them re-renders this screen alone.
export function FeedsScreen({
  articles,
  loading,
  filling,
  error,
  onRetry,
  renderKey,
  sources,
  selectedFeedSource,
  readSourceIds,
  refreshingAllFeeds,
  feedReturnToSources,
  feedArticleReturn,
  setActiveTab,
  setFeedReturnToSources,
  returnToArticleFromFeed,
  handleOpenFeedStream,
  handleRefreshAllFeeds,
  markAllSourcesAsRead,
  markAllSourcesAsUnread,
  renderStoryEntry,
}: FeedsScreenProps) {
  const { recentOnly, toggleRecentOnly, view, showMore } = useFeedsScreen({
    articles,
    loading,
    filling,
    hasSources: sources.length > 0,
    renderKey,
  });
  const groupedSources = sources.reduce<Record<string, SourceItem[]>>((groups, source) => {
    const folder = source.folder || 'General';
    (groups[folder] ||= []).push(source);
    return groups;
  }, {});

  return (
      <div className="-mt-6 sm:-mt-8 space-y-6 animate-fade-in w-full max-w-full">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
          <label htmlFor="feed-source-picker" className="text-xs font-medium text-ink-muted">
            Showing
          </label>
          <select
            id="feed-source-picker"
            value={selectedFeedSource && selectedFeedSource !== 'all' ? selectedFeedSource : 'all'}
            onChange={event => {
              const title = event.target.value;
              if (title === 'all') {
                handleOpenFeedStream('all');
                return;
              }
              const source = sources.find(item => item.title === title);
              if (source) handleOpenFeedStream(source.title, source.id);
            }}
            className="min-w-0 max-w-full flex-1 rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus:border-amber"
          >
            <option value="all">All feeds</option>
            {Object.entries(groupedSources)
              .sort(([left], [right]) => left.localeCompare(right))
              .map(([folder, items]) => (
                <optgroup key={folder} label={folder}>
                  {items.map(src => (
                    <option key={src.id} value={src.title}>
                      {src.title}{!readSourceIds.includes(src.id) ? ' · unread' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
          </select>
        </div>

        {/* Stream Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div className="min-w-0">
            <h2 className="min-w-0 break-words font-serif text-[1.6rem] font-semibold leading-tight text-ink">
              {selectedFeedSource && selectedFeedSource !== 'all' ? selectedFeedSource : 'All feeds'}
            </h2>
            <p className="mt-1 text-[12px] text-ink-muted">
              {view.summary}
            </p>
          </div>

          {/* The rule closes the heading, and the actions follow it, as on the three
              other pages: the pair no longer falls below the button row here. */}
          <div aria-hidden="true" className="paper-rule w-full" />
          <div className="flex flex-wrap items-center gap-2">
            {feedArticleReturn ? (
              <button
                type="button"
                onClick={returnToArticleFromFeed}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-ink text-paper hover:bg-ink-hover transition"
              >
                Back to article
              </button>
            ) : feedReturnToSources ? (
              <button
                type="button"
                onClick={() => {
                  setFeedReturnToSources(false);
                  setActiveTab('sources');
                }}
                className="px-3 py-1.5 text-xs font-medium rounded-xl bg-surface border border-line text-ink-soft hover:text-ink transition"
              >
                Back to Sources
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => handleRefreshAllFeeds()}
              disabled={refreshingAllFeeds}
              className="px-3 py-1.5 text-xs font-medium rounded-xl bg-surface border border-line text-ink-soft hover:text-ink hover:border-ink transition flex items-center gap-1.5 disabled:opacity-50"
              title="Re-read every feed in your library"
              aria-label="Refresh all feeds"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingAllFeeds ? 'animate-spin' : ''}`} />
              <span>{refreshingAllFeeds ? 'Refreshing…' : 'Refresh all'}</span>
            </button>
            <button
              type="button"
              onClick={toggleRecentOnly}
              aria-pressed={recentOnly}
              className={`px-3 py-1.5 text-xs font-medium rounded-xl border transition flex items-center gap-1.5 ${
                recentOnly
                  ? 'bg-ink border-ink text-paper'
                  : 'bg-surface border-line text-ink-soft hover:text-ink hover:border-ink'
              }`}
              title={recentOnly ? 'Show every entry' : 'Show only the last 24 hours'}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Last 24h</span>
            </button>
            {sources.some(s => !readSourceIds.includes(s.id)) ? (
              <button
                type="button"
                onClick={markAllSourcesAsRead}
                className="px-3 py-1.5 text-xs font-medium rounded-xl bg-surface border border-line text-ink-soft hover:text-ink hover:border-ink transition flex items-center gap-1.5"
                title="Dismiss all unread marks"
              >
                <CheckCheck className="w-3.5 h-3.5 text-ink" />
                <span>Mark all read</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={markAllSourcesAsUnread}
                className="px-3 py-1.5 text-xs font-medium rounded-xl bg-surface border border-line text-ink-muted hover:text-ink-soft transition"
                title="Mark every feed unread"
              >
                Mark all unread
              </button>
            )}

            {selectedFeedSource && selectedFeedSource !== 'all' && (
              <button
                type="button"
                onClick={() => handleOpenFeedStream('all')}
                className="px-3 py-1.5 text-xs font-medium rounded-xl bg-surface border border-line text-ink-soft hover:text-ink transition"
              >
                View all feeds
              </button>
            )}
          </div>
        </div>

        {/* Article Stream */}
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-xs text-ink"
          >
            <span className="flex min-w-0 items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span className="min-w-0 leading-relaxed">{error}</span>
            </span>
            <button
              type="button"
              onClick={onRetry}
              className="min-h-9 shrink-0 rounded-lg border border-ink px-2.5 font-semibold text-ink transition hover:bg-ink/5"
            >
              Try again
            </button>
          </div>
        )}
        {loading && articles.length === 0 ? (
          <div role="status" aria-live="polite">
            <span className="sr-only">Loading stream…</span>
            <FeedSkeleton />
          </div>
        ) : error && articles.length === 0 ? null : view.empty === 'no-subscriptions' || view.empty === 'no-entries' ? (
          <div className="py-20 text-center text-ink-muted space-y-2">
            <p className="text-sm">
              {view.empty === 'no-subscriptions' ? 'No subscriptions yet. Add or import sources to see stories here.' : 'No entries found for this feed.'}
            </p>
            <button
              type="button"
              onClick={() => view.empty === 'no-subscriptions' ? setActiveTab('sources') : handleOpenFeedStream('all')}
              className="text-xs text-ink underline"
            >
              {view.empty === 'no-subscriptions' ? 'Manage sources' : 'Return to all feeds stream'}
            </button>
          </div>
        ) : view.empty === 'none-today' ? (
          <div className="py-20 text-center text-ink-muted space-y-2">
            <p className="text-sm">Nothing published in the last 24 hours.</p>
            <button
              type="button"
              onClick={toggleRecentOnly}
              className="text-xs text-ink underline"
            >
              Show every entry
            </button>
          </div>
        ) : (
          <div key={`stream-${renderKey}`} className="-mt-4 space-y-8 paper-stream">
            {view.shown.map((item) => renderStoryEntry(item, false))}
            {view.nextPageSize !== null && (
              <button
                type="button"
                onClick={showMore}
                className="w-full min-h-11 rounded-xl border border-line px-3 text-xs font-medium text-ink-soft transition hover:border-ink hover:text-ink"
              >
                Show {view.nextPageSize} more entries
                <span className="text-ink-muted">, {view.remaining} left</span>
              </button>
            )}
            {filling && (
              <p className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                <LoaderCircle className="w-3 h-3 animate-spin" />
                <span>Still reading your other feeds…</span>
              </p>
            )}
            {/* The sign-off waits for the sweep: "end of the last 24 hours" is only true once
                every feed has been read, and the view withholds it while filling. */}
            {view.footer && (
              <footer className="pt-2">
                <div aria-hidden="true" className="h-px w-full bg-ink/15" />
                <p className="pt-3 text-center text-[11px] text-ink-muted">
                  {view.footer}
                </p>
              </footer>
            )}
          </div>
        )}
      </div>
  );
}
