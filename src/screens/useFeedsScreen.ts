import { useEffect, useMemo, useState } from 'react';

import { buildStreamView } from '../../lib/feedStreamView';
import { LIST_PAGE_SIZE } from '../paging';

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
  const [visibleCount, setVisibleCount] = useState(LIST_PAGE_SIZE);

  // A new stream or a new filter starts the list again at one page.
  useEffect(() => { setVisibleCount(LIST_PAGE_SIZE); }, [renderKey]);

  const view = useMemo(
    () => buildStreamView<T>(articles, { todayOnly, visibleCount, pageSize: LIST_PAGE_SIZE, loading, hasSources }),
    [articles, todayOnly, visibleCount, loading, hasSources],
  );

  return {
    todayOnly,
    toggleTodayOnly: () => setTodayOnly(previous => !previous),
    view,
    setVisibleCount,
  };
}
