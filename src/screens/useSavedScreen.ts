import { useMemo, useState } from 'react';

import { filterSavedItems, type SearchableSavedItem } from '../../lib/savedQuery';
import type { SourceLabels } from '../../lib/sourceLabels';

// What the Saved screen owns: the search box and the list it narrows. The query lives here rather
// than in the shell, so a keystroke re-renders this screen instead of every screen.
export function useSavedScreen<T extends SearchableSavedItem>(items: T[], labels?: SourceLabels) {
  const [query, setQuery] = useState('');
  const visibleItems = useMemo(() => filterSavedItems(items, query, labels), [items, query, labels]);
  return { query, setQuery, visibleItems };
}
