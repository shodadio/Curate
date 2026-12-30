import {
  type Dispatch,
  type FormEvent,
  type MouseEvent,
  type SetStateAction,
  type SyntheticEvent,
  useState,
} from 'react';
import {
  AlertCircle, Check, Download, ExternalLink, Globe, Plus, RefreshCw, Search, Sliders,
  Square, Trash2, TriangleAlert, Upload, X,
} from 'lucide-react';

import { explainFeedFailure } from '../../lib/feedHealth';
import { webUrlHref } from '../../lib/readerProse';
import { normalizeCategoryLabels } from '../../lib/sourceLabels';
import { SourceDescription } from '../components/SourceDescription';
import { SourceFeedLink } from '../components/SourceFeedLink';
import { TAXONOMY_NOTE } from '../interests';
import { LIST_PAGE_SIZE } from '../paging';
import type { DiscoveredSource, SourceItem } from '../types';
import { useSourcesScreen } from './useSourcesScreen';

interface SourcesScreenProps {
  sources: SourceItem[];
  sourceCategories: string[];
  deadFailedSources: SourceItem[];
  discoverQuery: string;
  setDiscoverQuery: Dispatch<SetStateAction<string>>;
  discoverResults: DiscoveredSource[];
  discoverError: string | null;
  // A configured key the provider refused, already in plain words.
  discoverKeyError: string | null;
  discoverGroundingLinks: Array<{ title: string; uri: string }>;
  discoverAiAssisted: boolean | null;
  discoverAllInLibrary: boolean;
  isDiscovering: boolean;
  hasSearchedSources: boolean;
  clearDiscoverSearch: () => void;
  stopDiscoverSources: () => void;
  handleDiscoverSources: (event: FormEvent) => Promise<void>;
  handleAddDiscoveredSource: (item: DiscoveredSource) => void;
  categoryDraft: string;
  setCategoryDraft: Dispatch<SetStateAction<string>>;
  categoryEditorSourceId: string | null;
  setCategoryEditorSourceId: Dispatch<SetStateAction<string | null>>;
  addSourceCategory: (source: SourceItem) => void;
  toggleSourceCategory: (sourceId: string, category: string) => void;
  pendingDeleteId: string | null;
  pendingDeadDelete: boolean;
  setPendingDeadDelete: Dispatch<SetStateAction<boolean>>;
  refreshingSourceId: string | null;
  refreshingAllFeeds: boolean;
  openAddSourceModal: () => void;
  openImportModal: () => void;
  handleExportOPML: () => void;
  deleteDeadSources: () => void;
  handleRefreshAllFeeds: () => Promise<void>;
  handleRefreshSource: (source: SourceItem) => Promise<void>;
  handleResumeSource: (id: string) => void;
  handleDeleteSource: (id: string) => void;
  handleOpenFeedStream: (sourceTitle: string, sourceId?: string, returnTo?: 'sources') => void;
  retrySourceDescription: (id: string) => void;
  handleExternalClick: (event: MouseEvent<HTMLAnchorElement>, url?: string | null) => boolean;
  markTinyIcon: (event: SyntheticEvent<HTMLImageElement>) => void;
  getSourceAvatar: (feedUrl?: string) => string | undefined;
  formatFeedUrlForDisplay: (url: string) => string;
  formatLastDelivery: (timestamp?: number) => string;
  formatSyncTime: (timestamp?: number) => string;
  headline: (item: { title?: string }) => string;
  standfirst: (item: { summary?: string }) => string;
}

// The subscription library: what the reader follows, what answered last time, and the search
// that finds one. Its search, paging and open descriptions live in its own hook, so typing here
// never re-renders another screen.
export function SourcesScreen({
  sources,
  sourceCategories,
  deadFailedSources,
  discoverQuery,
  setDiscoverQuery,
  discoverResults,
  discoverError,
  discoverKeyError,
  discoverGroundingLinks,
  discoverAiAssisted,
  discoverAllInLibrary,
  isDiscovering,
  hasSearchedSources,
  clearDiscoverSearch,
  stopDiscoverSources,
  handleDiscoverSources,
  handleAddDiscoveredSource,
  categoryDraft,
  setCategoryDraft,
  categoryEditorSourceId,
  setCategoryEditorSourceId,
  addSourceCategory,
  toggleSourceCategory,
  pendingDeleteId,
  pendingDeadDelete,
  setPendingDeadDelete,
  refreshingSourceId,
  refreshingAllFeeds,
  openAddSourceModal,
  openImportModal,
  handleExportOPML,
  deleteDeadSources,
  handleRefreshAllFeeds,
  handleRefreshSource,
  handleResumeSource,
  handleDeleteSource,
  handleOpenFeedStream,
  retrySourceDescription,
  handleExternalClick,
  markTinyIcon,
  getSourceAvatar,
  formatFeedUrlForDisplay,
  formatLastDelivery,
  formatSyncTime,
  headline,
  standfirst,
}: SourcesScreenProps) {
  const {
    query, setQuery, sectionFilter, setSectionFilter, visibleCount, setVisibleCount, expandedIds, setExpandedIds,
    sections, filteredSections, failedSources,
  } = useSourcesScreen(sources);
  const [showDiscover, setShowDiscover] = useState(hasSearchedSources || Boolean(discoverQuery.trim()));
  return (
        <div className="-mt-6 sm:-mt-8 space-y-8 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
            <div>
              <h2 className="font-serif text-[1.6rem] font-semibold leading-tight text-ink">Sources</h2>
              <p className="mt-1 text-[12px] text-ink-muted">
                {sources.length} {sources.length === 1 ? 'source' : 'sources'} in {Object.keys(sections).length} {Object.keys(sections).length === 1 ? 'section' : 'sections'}
              </p>
            </div>
            {/* The rule closes the heading, and the actions follow it: Saved and Settings
                rule off their heading alone, so all four pages break at the same height
                rather than the pair falling below a row of buttons on two of them. */}
            <div aria-hidden="true" className="paper-rule w-full" />
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={openAddSourceModal}
                className="min-h-11 px-3.5 text-xs rounded-xl bg-ink text-paper font-semibold hover:bg-ink-hover transition flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add source</span>
              </button>
              <button
                onClick={openImportModal}
                title="Add many sources at once from an OPML export file"
                className="min-h-11 px-3.5 text-xs font-medium rounded-xl bg-surface border border-line-strong text-ink-soft hover:text-ink hover:border-ink transition flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import OPML</span>
              </button>
              <button
                type="button"
                onClick={() => setShowDiscover(open => !open)}
                aria-expanded={showDiscover}
                className="min-h-11 px-2.5 text-xs font-medium text-ink-soft transition hover:text-ink flex items-center gap-1.5"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{showDiscover ? 'Hide source search' : 'Find new sources'}</span>
              </button>
            </div>
          </div>

          {/* Failures get their own list: a feed that stopped answering is not a source to
              browse, and its error would otherwise sit buried inside a folder of working ones. */}
          {failedSources.length > 0 && (
            <section className="w-full max-w-full space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-ink shrink-0" />
                    <span>Failed feeds ({failedSources.length})</span>
                  </h3>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Left out of your digest until they answer again.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {deadFailedSources.length > 0 && !pendingDeadDelete && !query.trim() && (
                    <button
                      type="button"
                      onClick={() => setPendingDeadDelete(true)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3 text-xs font-semibold text-ink transition hover:bg-ink/10"
                      title="Remove every feed that looks closed or inactive"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete {deadFailedSources.length} dead {deadFailedSources.length === 1 ? 'feed' : 'feeds'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRefreshAllFeeds()}
                    disabled={refreshingAllFeeds}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3 text-xs font-semibold text-ink transition hover:bg-ink/10 disabled:opacity-50"
                    title="Re-read every feed, and clear the ones that answer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshingAllFeeds ? 'animate-spin' : ''}`} />
                    <span>{refreshingAllFeeds ? 'Refreshing…' : 'Refresh all'}</span>
                  </button>
                </div>
              </div>

              {pendingDeadDelete && deadFailedSources.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-strong bg-surface p-2.5">
                  <span className="text-xs text-ink">
                    Remove {deadFailedSources.length} {deadFailedSources.length === 1 ? 'feed that looks' : 'feeds that look'} closed or inactive?
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={deleteDeadSources}
                      className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-ink px-2.5 text-xs font-semibold text-paper transition hover:bg-ink-hover"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove {deadFailedSources.length}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeadDelete(false)}
                      className="inline-flex min-h-8 items-center rounded-lg border border-line-soft px-2.5 text-xs font-medium text-ink-soft transition hover:border-ink hover:text-ink"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <ul className="space-y-2">
                {failedSources.map(src => {
                  const failure = explainFeedFailure(src.failingReason);
                  const avatarUrl = getSourceAvatar(src.feedUrl);
                  const confirming = pendingDeleteId === src.id;
                  const trying = refreshingSourceId === src.id;
                  return (
                    <li key={src.id} className="space-y-2 border-t border-line pt-3">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <SourceFeedLink
                            onOpen={() => handleOpenFeedStream(src.title, src.id, 'sources')}
                            title={src.title}
                            feedUrl={src.feedUrl}
                            address={formatFeedUrlForDisplay(src.feedUrl)}
                            avatarUrl={avatarUrl}
                            onAvatarLoad={markTinyIcon}
                          />
                          <span className="block text-xs text-ink-muted mt-1">
                            {src.lastSyncedAt
                              ? `Last delivered stories ${formatLastDelivery(src.lastSyncedAt)}`
                              : 'Has not delivered any stories yet'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRefreshSource(src)}
                            disabled={trying}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line px-2.5 text-xs font-medium text-ink-soft transition hover:border-ink hover:text-ink disabled:opacity-50"
                            title="Try this feed again"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${trying ? 'animate-spin text-ink' : ''}`} />
                            <span>{trying ? 'Trying…' : 'Try again'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSource(src.id)}
                            className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition ${
                              confirming
                                ? 'border-ink bg-surface text-ink'
                                : 'border-line-strong text-ink hover:bg-ink/10'
                            }`}
                            aria-label={confirming ? `Tap again to delete ${src.title} permanently` : `Delete ${src.title} permanently`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{confirming ? 'Tap again to delete' : failure.likelyDead ? 'Delete permanently' : 'Remove feed'}</span>
                          </button>
                        </div>
                      </div>
                      <p className="text-xs leading-relaxed text-ink-soft">{failure.summary}</p>
                      <p className={`text-[12px] leading-relaxed ${failure.likelyDead ? 'text-ink' : 'text-ink-muted'}`}>
                        {failure.likelyDead ? `This looks closed or inactive. ${failure.suggestion}` : failure.suggestion}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Google Search & RSS Investigation Tool */}
          {/* The heading above already carries the pair, so the first block under it takes
              no rule of its own; this section takes the pair only when the failed list
              separates it from that heading. Directly under the heading it is pulled up
              instead, so the search sits close to the rule it belongs to. */}
          {showDiscover && (
          <section className={`space-y-4 pt-5 ${failedSources.length > 0 ? 'paper-rule' : ''}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-ink-soft flex items-center gap-2">
                  <Search className="w-4 h-4 text-ink" />
                  <span>Discover new sources</span>
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">
Search for writers, publications, or topics. Curator checks whether each result has a feed you can follow.
                </p>
              </div>
              {hasSearchedSources && (
                <button
                  type="button"
                  onClick={clearDiscoverSearch}
                  className="inline-flex min-h-11 shrink-0 items-center px-2 -mr-2 text-xs text-ink-muted hover:text-ink-soft"
                >
                  Clear
                </button>
              )}
            </div>

            <form onSubmit={handleDiscoverSources} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={discoverQuery}
                  onChange={e => setDiscoverQuery(e.target.value)}
                  placeholder="Writers, publications, topics"
                  aria-label="Search writers, publications, or topics"
                  className="w-full rounded-xl bg-paper border border-line pl-10 pr-10 py-2.5 text-xs text-ink placeholder:text-ink-placeholder focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus:border-amber"
                />
                {discoverQuery && (
                  <button
                    type="button"
                    onClick={() => setDiscoverQuery('')}
                    aria-label="Clear source search terms"
                    className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex min-h-8 min-w-8 items-center justify-center rounded-lg text-ink-muted hover:text-ink"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type={isDiscovering ? 'button' : 'submit'}
                onClick={isDiscovering ? stopDiscoverSources : undefined}
                disabled={!isDiscovering && !discoverQuery.trim()}
                aria-label={isDiscovering ? 'Stop source discovery search' : undefined}
                className="min-h-11 px-4 py-2.5 text-xs font-semibold rounded-xl border border-transparent bg-ink text-paper hover:bg-ink-hover transition disabled:bg-surface disabled:text-ink-muted disabled:border-line-strong disabled:opacity-100 whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5"
              >
                {isDiscovering ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop search</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3.5 h-3.5" />
                    <span>Find sources</span>
                  </>
                )}
              </button>
            </form>

            {discoverError && (
              <div className="p-3 rounded-xl bg-surface border border-line-strong text-ink text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-ink" />
                <span>{discoverError}</span>
              </div>
            )}

            {discoverKeyError && (
              <p className="text-xs text-ink-muted pb-1">{discoverKeyError}</p>
            )}

            {hasSearchedSources && !isDiscovering && !discoverError && discoverResults.length === 0 && (
              <p className="text-xs text-ink-muted py-2">
                {discoverAllInLibrary
                  ? 'Everything Curator matched for those terms is already in your library. Try a different subject.'
                  : discoverKeyError
                    ? 'Nothing in Curator’s built-in directory matches those terms either. Fix the key above, or try a different subject.'
                    : discoverAiAssisted === false
                      ? 'Nothing in Curator’s built-in directory matches those terms. Add a Gemini or DeepSeek API key in Settings, or an Apify token on the server, to search the wider web.'
                      : 'No matching publications found for those search terms. Try broader keywords.'}
              </p>
            )}

            {discoverAiAssisted === false && !discoverKeyError && discoverResults.length > 0 && (
              <p className="text-xs text-ink-muted pb-1">
                Matched from Curator’s built-in directory. Add a Gemini or DeepSeek API key in Settings, or an Apify token on the server, to search the wider web.
              </p>
            )}

            {discoverResults.length > 0 && (
              <div className="space-y-3 pt-1">
                {discoverResults.map((item, idx) => {
                  const isAdded =
                    !!item.feedUrl &&
                    sources.some(s => s.feedUrl.trim().toLowerCase() === item.feedUrl!.trim().toLowerCase());

                  return (
                    <div
                      key={`${item.siteUrl}-${idx}`}
                      className="space-y-2.5 border-b border-line pb-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-ink">{headline(item)}</span>
                            <span className="text-xs text-ink-muted">{item.folder}</span>
                          </div>
                          <a
                            href={webUrlHref(item.siteUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={event => handleExternalClick(event, item.siteUrl)}
                            className="text-xs text-ink-muted hover:text-ink transition inline-flex items-center gap-1 mt-0.5 break-all"
                          >
                            <span>{item.siteUrl}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        </div>

                        {item.feedUrl && (item.rssStatus === 'native' || item.rssStatus === 'generatable') ? (
                          <button
                            type="button"
                            disabled={isAdded}
                            onClick={() => handleAddDiscoveredSource(item)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                              isAdded
                                ? 'bg-transparent border border-ink text-ink font-semibold'
                                : item.rssStatus === 'generatable'
                                  ? 'bg-transparent border border-ink text-ink hover:bg-ink/5'
                                  : 'bg-ink text-paper font-semibold hover:bg-ink-hover'
                            }`}
                          >
                            {isAdded ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Added</span>
                              </>
                            ) : item.rssStatus === 'generatable' ? (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                <span>Generate &amp; Add RSS</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add Feed</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <span className="text-xs text-ink font-medium shrink-0">
                            RSS unavailable
                          </span>
                        )}
                      </div>

                      {item.summary && (
                        <p className="text-xs text-ink-soft">{standfirst(item)}</p>
                      )}

                      <div className="text-xs pt-1 border-t border-line space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-medium ${
                              item.rssStatus === 'native'
                                ? 'text-ink'
                                : item.rssStatus === 'generatable'
                                  ? 'text-ink'
                                  : 'text-ink'
                            }`}
                          >
                            {item.feedFormat ? item.feedFormat : 'No feed'}
                          </span>
                          <span aria-hidden="true" className="text-ink-muted">—</span>
                          <span className="text-ink-muted">{item.investigationNote}</span>
                        </div>

                        {item.feedUrl && (
                          <div className="text-xs text-ink-muted font-mono truncate">
                            Feed:{' '}
                            <a
                              href={webUrlHref(item.feedUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={event => handleExternalClick(event, item.feedUrl ?? undefined)}
                              title={`${item.feedUrl} (opens in a new window)`}
                              className="text-ink-muted underline-offset-2 transition hover:text-ink hover:underline"
                            >
                              {item.feedUrl}
                            </a>
                          </div>
                        )}

                        {item.sampleTitles && item.sampleTitles.length > 0 && (
                          <div className="text-xs text-ink-muted pt-1">
                            Recent items: {item.sampleTitles.join(' · ')}
                            </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {discoverGroundingLinks.length > 0 && (
                  <div className="pt-2 border-t border-line text-xs text-ink-muted space-y-1">
                    <span className="block font-medium text-ink-soft">Google Search sources</span>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {discoverGroundingLinks.map((link, idx) => (
                        <a
                          key={`${link.uri}-${idx}`}
                          href={webUrlHref(link.uri)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={event => handleExternalClick(event, link.uri)}
                          className="text-ink-muted hover:text-ink underline truncate max-w-[240px]"
                        >
                          {link.title || link.uri}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search your library"
              aria-label="Search sources by name, feed URL, folder, or category"
              className="w-full rounded-xl bg-paper border border-line pl-10 pr-3 py-3 text-sm text-ink placeholder:text-ink-placeholder focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus:border-amber"
            />
          </div>

          {!query.trim() && Object.keys(sections).length > 1 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <label htmlFor="source-section-filter" className="text-xs font-medium text-ink-muted">
                Section
              </label>
              <select
                id="source-section-filter"
                value={sectionFilter}
                onChange={event => setSectionFilter(event.target.value)}
                className="min-w-0 max-w-full flex-1 rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus:border-amber"
              >
                <option value="all">All sections ({sources.length})</option>
                {Object.entries(sections)
                  .sort(([left], [right]) => left.localeCompare(right))
                  .map(([section, rows]) => (
                    <option key={section} value={section}>{section} ({rows.length})</option>
                  ))}
              </select>
            </div>
          )}

          <div className="space-y-6">
            {(() => {
              // One page of rows at a time: a 85-source library built every row at once and made
              // a 14,000-point document. The section heading still counts the whole section.
              const sortedSections = Object.entries(filteredSections).sort(([a], [b]) => a.localeCompare(b));
              const sectionTotals: Record<string, number> = {};
              sortedSections.forEach(([section, rows]) => { sectionTotals[section] = rows.length; });
              let remaining = visibleCount;
              const shown: Array<[string, SourceItem[]]> = [];
              for (const [section, sectionSources] of sortedSections) {
                if (remaining <= 0) break;
                const take = sectionSources.slice(0, remaining);
                remaining -= take.length;
                if (take.length > 0) shown.push([section, take]);
              }
              const total = sortedSections.reduce((n, [, rows]) => n + rows.length, 0);
              const shownCount = shown.reduce((n, [, rows]) => n + rows.length, 0);
              return (
                <>
                  {shown.map(([section, sectionSources]) => (
              <div key={section} className="space-y-3">
                <h3 className="text-[12px] font-semibold text-ink-muted border-b border-line pb-2">
                  {section} ({sectionTotals[section] ?? sectionSources.length})
                </h3>
                {sectionSources.map((src) => {
                  const avatarUrl = getSourceAvatar(src.feedUrl);
                  const isRefreshing = refreshingSourceId === src.id;
                  const descriptionOpen = expandedIds.includes(src.id);
                  const categoryLabels = normalizeCategoryLabels(src.categories, src.folder);
                  return (
                    <div key={src.id} className="border-b border-line py-3">
                      <div className="flex items-start justify-between gap-2 sm:gap-3">
                        <SourceFeedLink
                          onOpen={() => handleOpenFeedStream(src.title, src.id, 'sources')}
                          title={src.title}
                          feedUrl={src.feedUrl}
                          address={formatFeedUrlForDisplay(src.feedUrl)}
                          avatarUrl={avatarUrl}
                          onAvatarLoad={markTinyIcon}
                          className="flex-1"
                        />

                      <div className="flex items-center gap-1 shrink-0">
                        {src.paused && (
                          <button
                            type="button"
                            onClick={() => handleResumeSource(src.id)}
                            className="inline-flex min-h-10 items-center rounded-lg border border-line-strong px-2.5 text-xs font-medium text-ink transition hover:bg-ink/10"
                            title={src.pausedReason || 'This feed was paused after repeated failures'}
                          >
                            Resume
                          </button>
                        )}
                        <button 
                          type="button"
                          onClick={() => handleRefreshSource(src)}
                          disabled={isRefreshing}
                          className="p-2 min-w-10 min-h-10 flex items-center justify-center text-ink-muted hover:text-ink transition"
                          title="Force refresh this feed"
                          aria-label="Force refresh this feed"
                        >
                          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-ink' : ''}`} />
                        </button>
                        {pendingDeleteId === src.id && (
                          <span className="self-center pl-1 text-xs font-medium text-ink">Tap again to remove</span>
                        )}
                        <button 
                          type="button"
                          onClick={() => handleDeleteSource(src.id)}
                          className={`p-2 min-w-10 min-h-10 flex items-center justify-center rounded-xl border transition ${
                            pendingDeleteId === src.id
                              ? 'bg-surface border-ink text-ink'
                              : 'border-transparent text-ink-muted hover:text-ink'
                          }`}
                          title={pendingDeleteId === src.id ? 'Tap again to confirm removal' : 'Remove source'}
                          aria-label={pendingDeleteId === src.id ? 'Tap again to confirm removal' : 'Remove source'}
                        >
                          {pendingDeleteId === src.id ? <TriangleAlert className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
                        </button>
                      </div>
                      </div>

                      <div className="mt-1.5 pl-[46px]">
                        {src.description?.trim() ? (
                          <SourceDescription
                            description={src.description}
                            sourceTitle={src.title}
                            expanded={descriptionOpen}
                            onToggle={() => setExpandedIds(prev =>
                              prev.includes(src.id) ? prev.filter(id => id !== src.id) : [...prev, src.id]
                            )}
                          />
                        ) : (
                          <p className="text-xs text-ink-muted">
                            {src.descriptionFetchFailed ? (
                              <>
                                <span className="text-ink">Could not load this site description.</span>{' '}
                                <button
                                  type="button"
                                  onClick={() => retrySourceDescription(src.id)}
                                  className="font-medium text-ink underline underline-offset-2 transition hover:text-ink"
                                >
                                  Try again
                                </button>
                              </>
                            ) : src.descriptionCheckedAt
                              ? 'This site has not provided a description.'
                              : 'Loading site description…'}
                          </p>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 pl-[46px] text-[12px] text-ink-muted">
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${src.lastSyncedAt ? 'bg-ink' : 'bg-ink-placeholder'}`} />
                        <span>
                          {src.lastSyncedAt ? formatSyncTime(src.lastSyncedAt) : 'Not synced yet'}
                        </span>
                        {categoryLabels.map(category => (
                          <span key={category} className="flex items-center gap-x-1.5">
                            <span className="text-line-deep">·</span>
                            <button
                              type="button"
                              onClick={() => {
                                setCategoryDraft('');
                                setCategoryEditorSourceId(src.id);
                              }}
                              title={`Edit categories for ${src.title}`}
                              className="text-ink-muted hover:text-ink transition"
                            >
                              {category}
                            </button>
                          </span>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setCategoryDraft('');
                            setCategoryEditorSourceId(categoryEditorSourceId === src.id ? null : src.id);
                          }}
                          aria-expanded={categoryEditorSourceId === src.id}
                          aria-label={`Edit categories for ${src.title}`}
                          title="Edit categories"
                          className={`inline-flex items-center gap-1 transition ${
                            categoryEditorSourceId === src.id ? 'text-ink' : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          <Sliders className="h-3 w-3 shrink-0" />
                          {categoryLabels.length === 0 && <span>Categories</span>}
                        </button>
                      </div>
                      {categoryEditorSourceId === src.id && (
                        <div className="space-y-3 border-t border-line pt-3 pl-[46px] pb-1">
                            <div className="space-y-0.5">
                              <p className="text-xs font-medium text-ink-soft">Categories</p>
                              <p className="text-xs text-ink-muted leading-relaxed">{TAXONOMY_NOTE}</p>
                            </div>
                            <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto overscroll-contain py-0.5">
                              {sourceCategories.map(category => {
                                const isSelected = normalizeCategoryLabels(src.categories, src.folder)
                                  .some(value => value.toLowerCase() === category.toLowerCase());
                                return (
                                  <button
                                    key={category}
                                    type="button"
                                    onClick={() => toggleSourceCategory(src.id, category)}
                                    aria-pressed={isSelected}
                                    className={`inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border px-3 text-xs leading-tight text-left transition ${
                                      isSelected
                                        ? 'border-ink bg-ink/10 text-ink font-semibold'
                                        : 'border-line bg-surface text-ink-soft hover:border-line-soft'
                                    }`}
                                  >
                                    {isSelected && <X className="w-3.5 h-3.5 shrink-0" aria-hidden />}
                                    <span className="min-w-0 break-words">{category}</span>
                                  </button>
                                );
                              })}
                            </div>
                            <form
                              className="flex gap-2"
                              onSubmit={e => {
                                e.preventDefault();
                                addSourceCategory(src);
                              }}
                            >
                              <input
                                type="text"
                                maxLength={40}
                                value={categoryDraft}
                                onChange={e => setCategoryDraft(e.target.value)}
                                placeholder="New category"
                                aria-label={`Create a category for ${src.title}`}
                                className="min-w-0 flex-1 rounded-xl bg-surface border border-line px-3 py-2 text-xs text-ink placeholder:text-ink-placeholder focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus:border-amber"
                              />
                              <button
                                type="submit"
                                disabled={!categoryDraft.trim()}
                                className="shrink-0 rounded-xl bg-ink/10 border border-line-strong px-3 py-2 text-xs font-medium text-ink disabled:opacity-40"
                              >
                                Add
                              </button>
                            </form>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
                  {total > shownCount && (
                    <button
                      type="button"
                      onClick={() => setVisibleCount(count => count + LIST_PAGE_SIZE)}
                      className="w-full min-h-11 rounded-xl border border-line px-3 text-xs font-medium text-ink-soft transition hover:border-ink hover:text-ink"
                    >
                      Show {Math.min(LIST_PAGE_SIZE, total - shownCount)} more sources
                      <span className="text-ink-muted">, {total - shownCount} left</span>
                    </button>
                  )}
                </>
              );
            })()}
            {query.trim() && Object.keys(filteredSections).length === 0 && (
              <p className="rounded-xl border border-line bg-surface px-4 py-5 text-center text-sm text-ink-muted">
                No sources match “{query.trim()}”. Try another name, folder, category, or feed URL.
              </p>
            )}
          </div>

          {/* Secondary: taking the subscription list somewhere else, not a primary action */}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleExportOPML}
              title="Download every watched source as an OPML file, to import into another reader"
              className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink-soft transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export subscriptions (OPML)</span>
            </button>
          </div>

        </div>
  );
}
