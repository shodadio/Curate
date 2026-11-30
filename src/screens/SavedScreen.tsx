import { type ReactNode } from 'react';
import { Bookmark, RefreshCw, Search, Square } from 'lucide-react';

import type { DigestItem } from '../types';
import { useSavedScreen } from './useSavedScreen';

interface SavedScreenProps {
  items: DigestItem[];
  // Saved pieces whose stored body came from an older cleaner; the header upgrades them in one pass.
  staleCount: number;
  refreshProgress: { done: number; total: number } | null;
  onRefreshLinks: () => void;
  onStopRefreshLinks: () => void;
  renderStoryEntry: (item: DigestItem, inSavedQueue: boolean) => ReactNode;
}

// The re-reading queue. It owns its search, so typing here never re-renders another screen.
export function SavedScreen({
  items,
  staleCount,
  refreshProgress,
  onRefreshLinks,
  onStopRefreshLinks,
  renderStoryEntry,
}: SavedScreenProps) {
  const { query, setQuery, visibleItems } = useSavedScreen(items);
  const percent = refreshProgress && refreshProgress.total > 0
    ? Math.round((refreshProgress.done / refreshProgress.total) * 100)
    : 0;

  return (
    <div className="-mt-6 sm:-mt-8 space-y-6 animate-fade-in">
      <div className="paper-rule-bottom pb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#6f675c]">Re-reading queue</p>
          <h2 className="mt-1 font-serif text-[1.6rem] font-semibold leading-tight text-[#1c1a17]">Saved</h2>
          <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-[#6f675c]">{items.length} {items.length === 1 ? 'story' : 'stories'} kept</p>
        </div>
        {/* A piece saved before the cleaner kept links reads without its citations until it
            is refetched. This does that in one pass, for the pieces you never reopen, and
            the button becomes the way to stop it while it runs. */}
        {refreshProgress ? (
          <button
            type="button"
            onClick={onStopRefreshLinks}
            aria-label="Stop refreshing saved pieces"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-[#ddd2bc] px-3 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Stop</span>
          </button>
        ) : staleCount > 0 ? (
          <button
            type="button"
            onClick={onRefreshLinks}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-[#ddd2bc] px-3 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
            title="Read these saved pieces again so their links, pictures and headings come back"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh full text ({staleCount})</span>
          </button>
        ) : null}
      </div>

      {items.length > 0 && (
        <div className="relative">
          <Search className="w-4 h-4 text-[#6f675c] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search your saved reading"
            aria-label="Search saved stories by title, writer, publication, folder or summary"
            className="w-full rounded-xl bg-[#f6f1e7] border border-[#ddd2bc] pl-10 pr-3 py-3 text-sm text-[#1c1a17] placeholder:text-[#837b6d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus:border-[#8a5a24]"
          />
        </div>
      )}

      {refreshProgress && (
        <div>
          <div className="flex items-center justify-between text-xs text-[#6f675c]">
            <span aria-live="polite">
              Refreshing full text · {refreshProgress.done} of {refreshProgress.total}
            </span>
            <span className="tabular-nums text-[#6f675c]">{percent}%</span>
          </div>
          <div
            className="mt-2 h-1 overflow-hidden rounded-full bg-[#d8cdb4]"
            role="progressbar"
            aria-label="Refreshing full text for saved pieces"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <div
              className="h-full rounded-full bg-[#1c1a17] transition-all duration-300"
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="space-y-2 paper-rule py-16 text-center">
          <Bookmark className="w-8 h-8 mx-auto text-[#b9ad97] mb-2" />
          <p className="font-serif text-lg font-semibold text-[#1c1a17]">No saved stories yet</p>
          <p className="text-xs leading-relaxed text-[#6f675c]">Tap the bookmark icon on any digest item to save it here.</p>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="space-y-2 paper-rule py-14 text-center">
          <Search className="w-7 h-7 mx-auto text-[#b9ad97] mb-1" />
          <p className="font-serif text-lg font-semibold text-[#1c1a17]">No saved stories match “{query.trim()}”.</p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="text-xs font-semibold text-[#1c1a17] underline"
          >
            Clear the search
          </button>
        </div>
      ) : (
        <div className="space-y-8 paper-stream">
          {visibleItems.map((item) => renderStoryEntry(item, true))}
          {visibleItems.length > 0 && (
            <footer className="pt-2">
              <div aria-hidden="true" className="h-px w-full bg-[#1c1a17]/15" />
              <p className="pt-3 text-center text-[10px] font-semibold uppercase tracking-[0.24em] text-[#6f675c]">
                End of your saved queue · {visibleItems.length} {visibleItems.length === 1 ? 'story' : 'stories'}
              </p>
            </footer>
          )}
        </div>
      )}
    </div>
  );
}
