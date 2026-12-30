import { useEffect, useMemo, useState } from 'react';

import { LIST_PAGE_SIZE } from '../paging';
import {
  filterFailedSources,
  filterSourcesBySection,
  groupSourcesBySection,
  type PlacedSource,
} from '../../lib/sourceSearch';

// What the Sources screen owns: the search box, how many rows are on screen, and which
// descriptions are open. Keeping the query here means a keystroke re-renders this screen
// instead of every screen.
export function useSourcesScreen<T extends PlacedSource>(sources: T[]) {
  const [query, setQuery] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [visibleCount, setVisibleCount] = useState(LIST_PAGE_SIZE);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);

  // A typed search starts the list again at one page and drops a section narrowed to earlier.
  useEffect(() => {
    setVisibleCount(LIST_PAGE_SIZE);
    setSectionFilter('all');
  }, [query]);
  useEffect(() => { setVisibleCount(LIST_PAGE_SIZE); }, [sectionFilter]);

  // The count above the list sees every section the library has, failures included; the list
  // below shows the active rows, narrowed by the query, and the failures get their own section.
  const sections = useMemo(() => groupSourcesBySection(sources), [sources]);
  const querySections = useMemo(() => filterSourcesBySection(sources, query), [sources, query]);
  const filteredSections = useMemo(() => (
    sectionFilter === 'all'
      ? querySections
      : querySections[sectionFilter]
        ? { [sectionFilter]: querySections[sectionFilter] }
        : {}
  ), [querySections, sectionFilter]);
  const failedSources = useMemo(() => filterFailedSources(sources, query), [sources, query]);

  return {
    query,
    setQuery,
    sectionFilter,
    setSectionFilter,
    visibleCount,
    setVisibleCount,
    expandedIds,
    setExpandedIds,
    sections,
    filteredSections,
    failedSources,
  };
}
