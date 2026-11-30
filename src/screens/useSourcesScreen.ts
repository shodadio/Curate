import { useEffect, useMemo, useState } from 'react';

import { LIST_PAGE_SIZE } from '../paging';
import {
  filterFailedSources,
  filterSourcesByFolder,
  groupSourcesByFolder,
  type PlacedSource,
} from '../../lib/sourceSearch';

// What the Sources screen owns: the search box, how many rows are on screen, and which
// descriptions are open. Keeping the query here means a keystroke re-renders this screen
// instead of every screen.
export function useSourcesScreen<T extends PlacedSource>(sources: T[]) {
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(LIST_PAGE_SIZE);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);

  // A typed search starts the list again at one page.
  useEffect(() => { setVisibleCount(LIST_PAGE_SIZE); }, [query]);

  // The heading counts every folder the library has, failures included; the list below shows the
  // active rows, narrowed by the query, and the failures get their own section.
  const sourcesByFolder = useMemo(() => groupSourcesByFolder(sources), [sources]);
  const filteredSourcesByFolder = useMemo(() => filterSourcesByFolder(sources, query), [sources, query]);
  const failedSources = useMemo(() => filterFailedSources(sources, query), [sources, query]);

  return {
    query,
    setQuery,
    visibleCount,
    setVisibleCount,
    expandedIds,
    setExpandedIds,
    sourcesByFolder,
    filteredSourcesByFolder,
    failedSources,
  };
}
