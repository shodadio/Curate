import { applyFeedFailures, matchFailedSource, type RetirableSource } from './sourceRetirement';

// The digest run's account of the day: which feeds it failed to read, and how many it read.
// The screen used to turn this into source state inline, so the marking rules had no test.

export interface FeedReportFailure {
  title?: string;
  feedUrl?: string;
  reason?: string;
}

export interface FeedReport {
  failed?: FeedReportFailure[];
  feedsRead?: unknown;
  feedsWithNews?: unknown;
}

export interface EditionFeedCounts {
  read: number;
  withNews: number;
}

// A feed that answered with nothing is failing even when the run gives no reason for it.
export const NO_NEWS_REASON = 'This feed returned nothing.';

export interface ReportedSource extends RetirableSource {
  status?: string;
  failingReason?: string;
}

// Returns the same array when no row is named, so an uneventful run does not rewrite the library.
export function applyFeedReport<T extends ReportedSource>(
  sources: T[],
  report: FeedReport | null,
): T[] {
  if (!Array.isArray(sources) || sources.length === 0) return sources;
  const failed = Array.isArray(report?.failed) ? report.failed : [];
  if (failed.length === 0) return sources;

  const marked = sources.map(source => {
    // Address first, so the row that failed is the one named rather than its namesake.
    const match = failed.find(entry => matchFailedSource(sources, entry) === source);
    if (!match) return source;
    return {
      ...source,
      status: 'failing',
      failingReason: (match.reason || NO_NEWS_REASON).trim(),
    } as T;
  });
  // The failure count is what pauses a feed that has stopped working for good.
  return applyFeedFailures(marked, failed);
}

// The run's own tally, kept with the edition it produced. A run that reports no readable feed
// count leaves the edition without one rather than claiming zero.
export function editionFeedCounts(report: FeedReport | null): EditionFeedCounts | null {
  const read = Number(report?.feedsRead);
  if (!Number.isFinite(read) || read <= 0) return null;
  const withNews = Number(report?.feedsWithNews);
  return { read, withNews: Number.isFinite(withNews) && withNews >= 0 ? withNews : 0 };
}
