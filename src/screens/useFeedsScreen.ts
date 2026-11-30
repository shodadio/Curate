import { useEffect, useMemo, useState } from 'react';

import { STREAM_PAGE_SIZE, buildStreamView } from '../../lib/feedStreamView';

// What the Feeds screen owns: the today filter and how many entries are on screen. The entries
// themselves arrive from the app, which reads the feeds; this hook only decides what is shown.
export function useFeedsScreen<T extends { publishedAtMs?: number }>({
  articles,
  loading,
  hasSources,
  renderKey,
}: {
  articles: T[];
  loading: boolean;
  hasSources: boolean;
  renderKey: number;
}) {
  const [todayOnly, setTodayOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(STREAM_PAGE_SIZE);

  // A new stream, or narrowing the stream to today, starts the list at one page again.
  useEffect(() => { setVisibleCount(STREAM_PAGE_SIZE); }, [renderKey, todayOnly]);

  const view = useMemo(
    () => buildStreamView<T>(articles, { todayOnly, visibleCount, loading, hasSources }),
    [articles, todayOnly, visibleCount, loading, hasSources],
  );

  return {
    todayOnly,
    toggleTodayOnly: () => setTodayOnly(previous => !previous),
    view,
    // The button promises one page's worth, so the count grows by exactly that.
    showMore: () => setVisibleCount(count => count + (view.nextPageSize ?? 0)),
  };
}
