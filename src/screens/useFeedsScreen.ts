import { useEffect, useMemo, useState } from 'react';

import { STREAM_PAGE_SIZE, buildStreamView } from '../../lib/feedStreamView';

// What the Feeds screen owns: the 24-hour filter and how many entries are on screen. The entries
// themselves arrive from the app, which reads the feeds; this hook only decides what is shown.
export function useFeedsScreen<T extends { publishedAtMs?: number }>({
  articles,
  loading,
  filling,
  hasSources,
  renderKey,
}: {
  articles: T[];
  loading: boolean;
  filling: boolean;
  hasSources: boolean;
  renderKey: number;
}) {
  const [recentOnly, setRecentOnly] = useState(true);
  const [visibleCount, setVisibleCount] = useState(STREAM_PAGE_SIZE);

  // A new stream, or changing the time window, starts the list at one page again.
  useEffect(() => { setVisibleCount(STREAM_PAGE_SIZE); }, [renderKey, recentOnly]);

  const view = useMemo(
    () => buildStreamView<T>(articles, { recentOnly, visibleCount, loading, filling, hasSources }),
    [articles, recentOnly, visibleCount, loading, filling, hasSources],
  );

  return {
    recentOnly,
    toggleRecentOnly: () => setRecentOnly(previous => !previous),
    view,
    // The button promises one page's worth, so the count grows by exactly that.
    showMore: () => setVisibleCount(count => count + (view.nextPageSize ?? 0)),
  };
}
