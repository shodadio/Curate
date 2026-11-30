import type { ReactNode } from 'react';
import { CalendarDays, CheckCheck, LoaderCircle, RefreshCw } from 'lucide-react';

import type { DigestItem, SourceItem, TabId } from '../types';
import { LIST_PAGE_SIZE } from '../paging';
import { useFeedsScreen } from './useFeedsScreen';

interface FeedsScreenProps {
  articles: DigestItem[];
  loading: boolean;
  hasSources: boolean;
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
  markTinyIcon: (event: React.SyntheticEvent<HTMLImageElement>) => void;
  getSourceAvatar: (feedUrl?: string) => string | undefined;
  getShortSourceTitle: (title: string) => string;
  renderStoryEntry: (item: DigestItem, inSavedQueue: boolean) => ReactNode;
}

// The stream of what the reader follows, newest first, with the today filter and its paging.
// The filter and page size live in its hook, so changing them re-renders this screen alone.
export function FeedsScreen({
  articles,
  loading,
  hasSources,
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
  markTinyIcon,
  getSourceAvatar,
  getShortSourceTitle,
  renderStoryEntry,
}: FeedsScreenProps) {
  const { todayOnly, toggleTodayOnly, view, setVisibleCount } = useFeedsScreen({
    articles,
    loading,
    hasSources,
    renderKey,
  });
  return (
        <div className="-mt-6 sm:-mt-8 space-y-6 animate-fade-in w-full max-w-full">
          {/* Top Circular Source Stories Carousel */}
          <div className="overflow-x-auto no-scrollbar py-2 -mx-4 px-4 sm:-mx-6 sm:px-6">
            <div className="flex items-center gap-4 min-w-max">
              {/* "All" feeds circle */}
              <button
                type="button"
                onClick={() => handleOpenFeedStream('all')}
                className="flex flex-col items-center gap-2 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7]"
              >
                <div className={`relative w-16 h-16 rounded-full p-0.5 transition-transform group-hover:scale-105 ${
                  !selectedFeedSource || selectedFeedSource === 'all'
                    ? 'bg-[#1c1a17] ring-2 ring-[#1c1a17]/30'
                    : 'bg-[#d8cdb4]'
                }`}>
                  <div className="w-full h-full rounded-full bg-[#ece4d1] flex items-center justify-center overflow-hidden border-2 border-[#f6f1e7]">
                    <span className="text-xs font-bold text-[#3f3a33]">ALL</span>
                  </div>
                </div>
                <span className={`text-xs font-medium max-w-[72px] truncate text-center ${
                  !selectedFeedSource || selectedFeedSource === 'all' ? 'text-[#1c1a17] font-semibold' : 'text-[#6f675c]'
                }`}>
                  All Feeds
                </span>
              </button>

              {sources.map((src) => {
                const isSelected = selectedFeedSource === src.title;
                const isUnread = !readSourceIds.includes(src.id);
                const avatarUrl = getSourceAvatar(src.feedUrl);
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => handleOpenFeedStream(src.title, src.id)}
                    className="flex flex-col items-center gap-2 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7]"
                    title={isUnread ? `${src.title} (Unread)` : `${src.title} (Read)`}
                  >
                    <div className={`relative w-16 h-16 rounded-full p-0.5 transition-transform group-hover:scale-105 ${
                      isSelected
                        ? 'bg-[#1c1a17] ring-2 ring-[#1c1a17]/30'
                        : isUnread
                        ? 'bg-[#1c1a17]'
                        : 'bg-[#d8cdb4]'
                    }`}>
                      <div className="w-full h-full rounded-full bg-[#ece4d1] flex items-center justify-center overflow-hidden border-2 border-[#f6f1e7] relative">
                        {avatarUrl ? (
                          <img 
                            src={avatarUrl} 
                            alt={src.title} loading="lazy" 
                            className="w-full h-full object-cover rounded-full"
                            onLoad={markTinyIcon}
                            onError={(e) => {
                              (e.currentTarget as HTMLElement).style.display = 'none';
                              const fallback = e.currentTarget.parentElement?.querySelector('.feed-circle-initials');
                              if (fallback) fallback.classList.remove('hidden');
                            }}
                          />
                        ) : null}
                        <span className={`feed-circle-initials text-xs font-bold ${avatarUrl ? 'hidden' : ''} ${isUnread ? 'text-[#1c1a17]' : 'text-[#6f675c]'}`}>
                          {src.title.slice(0, 2).toUpperCase()}
                        </span>
                      </div>
                      {isUnread && !isSelected && (
                        <div 
                          className="absolute top-0 right-0 w-3.5 h-3.5 rounded-full bg-[#1c1a17] border-2 border-[#f6f1e7] shadow-sm z-10"
                          title="Unread entries"
                        />
                      )}
                    </div>
                    <span className={`text-xs font-medium max-w-[76px] truncate text-center group-hover:text-[#1c1a17] transition-colors ${
                      isSelected ? 'text-[#1c1a17] font-semibold' : isUnread ? 'text-[#3f3a33] font-semibold' : 'text-[#6f675c]'
                    }`}>
                      {getShortSourceTitle(src.title)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stream Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#6f675c]">
                {selectedFeedSource && selectedFeedSource !== 'all' ? 'Feed stream' : 'Chronological stream'}
              </p>
              <h2 className="mt-1 min-w-0 break-words font-serif text-[1.6rem] font-semibold leading-tight text-[#1c1a17]">
                {selectedFeedSource && selectedFeedSource !== 'all' ? selectedFeedSource : 'All feeds'}
              </h2>
              <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-[#6f675c]">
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
                  className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-[#1c1a17] text-[#f6f1e7] hover:bg-[#3a352d] transition"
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
                  className="px-3 py-1.5 text-xs font-medium rounded-xl bg-[#ece4d1] border border-[#ddd2bc] text-[#3f3a33] hover:text-[#1c1a17] transition"
                >
                  Back to Sources
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => handleRefreshAllFeeds()}
                disabled={refreshingAllFeeds}
                className="px-3 py-1.5 text-xs font-medium rounded-xl bg-[#ece4d1] border border-[#ddd2bc] text-[#3f3a33] hover:text-[#1c1a17] hover:border-[#1c1a17] transition flex items-center gap-1.5 disabled:opacity-50"
                title="Re-read every feed in your library"
                aria-label="Refresh all feeds"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingAllFeeds ? 'animate-spin' : ''}`} />
                <span>{refreshingAllFeeds ? 'Refreshing…' : 'Refresh all'}</span>
              </button>
              <button
                type="button"
                onClick={toggleTodayOnly}
                aria-pressed={todayOnly}
                className={`px-3 py-1.5 text-xs font-medium rounded-xl border transition flex items-center gap-1.5 ${
                  todayOnly
                    ? 'bg-[#1c1a17] border-[#1c1a17] text-[#f6f1e7]'
                    : 'bg-[#ece4d1] border-[#ddd2bc] text-[#3f3a33] hover:text-[#1c1a17] hover:border-[#1c1a17]'
                }`}
                title={todayOnly ? 'Show every entry' : 'Show only what was published today'}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Today</span>
              </button>
              {sources.some(s => !readSourceIds.includes(s.id)) ? (
                <button
                  type="button"
                  onClick={markAllSourcesAsRead}
                  className="px-3 py-1.5 text-xs font-medium rounded-xl bg-[#ece4d1] border border-[#ddd2bc] text-[#3f3a33] hover:text-[#1c1a17] hover:border-[#1c1a17] transition flex items-center gap-1.5"
                  title="Dismiss all unread marks"
                >
                  <CheckCheck className="w-3.5 h-3.5 text-[#1c1a17]" />
                  <span>Mark all read</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={markAllSourcesAsUnread}
                  className="px-3 py-1.5 text-xs font-medium rounded-xl bg-[#ece4d1] border border-[#ddd2bc] text-[#6f675c] hover:text-[#3f3a33] transition"
                  title="Reset unread dots"
                >
                  Reset unread dots
                </button>
              )}

              {selectedFeedSource && selectedFeedSource !== 'all' && (
                <button
                  type="button"
                  onClick={() => handleOpenFeedStream('all')}
                  className="px-3 py-1.5 text-xs font-medium rounded-xl bg-[#ece4d1] border border-[#ddd2bc] text-[#3f3a33] hover:text-[#1c1a17] transition"
                >
                  View all feeds
                </button>
              )}
            </div>
          </div>

          {/* Article Stream */}
          {loading ? (
            <div className="py-20 text-center text-[#6f675c] space-y-3">
              <LoaderCircle className="w-6 h-6 animate-spin mx-auto text-[#6f675c]" />
              <span className="sr-only">Loading feed stream</span>
            </div>
          ) : view.empty === 'no-subscriptions' || view.empty === 'no-entries' ? (
            <div className="py-20 text-center text-[#6f675c] space-y-2">
              <p className="text-sm">
                {view.empty === 'no-subscriptions' ? 'No subscriptions yet. Add or import sources to see stories here.' : 'No entries found for this feed.'}
              </p>
              <button
                type="button"
                onClick={() => view.empty === 'no-subscriptions' ? setActiveTab('sources') : handleOpenFeedStream('all')}
                className="text-xs text-[#1c1a17] underline"
              >
                {view.empty === 'no-subscriptions' ? 'Manage sources' : 'Return to all feeds stream'}
              </button>
            </div>
          ) : view.empty === 'none-today' ? (
            <div className="py-20 text-center text-[#6f675c] space-y-2">
              <p className="text-sm">No entries dated today.</p>
              <button
                type="button"
                onClick={toggleTodayOnly}
                className="text-xs text-[#1c1a17] underline"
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
                  onClick={() => setVisibleCount(count => count + LIST_PAGE_SIZE)}
                  className="w-full min-h-11 rounded-xl border border-[#ddd2bc] px-3 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
                >
                  Show {view.nextPageSize} more entries
                  <span className="text-[#6f675c]"> · {view.remaining} left</span>
                </button>
              )}
              {view.footer && (
                <footer className="pt-2">
                  <div aria-hidden="true" className="h-px w-full bg-[#1c1a17]/15" />
                  <p className="pt-3 text-center text-[10px] font-semibold uppercase tracking-[0.24em] text-[#6f675c]">
                    {view.footer}
                  </p>
                </footer>
              )}
            </div>
          )}
        </div>
  );
}
