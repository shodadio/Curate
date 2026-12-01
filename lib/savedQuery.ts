// The Saved queue is searched through the words a reader can see on its cards: the piece's own
// words, the folder it is filed in, and the categories its source goes by. Every term has to
// appear somewhere in the piece, so "postgres indexing" narrows rather than widens.
import { displayFolder, normalizeCategoryLabels } from './sourceLabels';

export interface SearchableSavedItem {
  title?: string;
  source?: string;
  author?: string;
  folder?: string;
  categories?: unknown;
  summary?: string;
}

// What the reader's source list calls each publication today, keyed by its lowercased title. A
// category added after a piece was saved would otherwise only find pieces saved since.
export type SourceLabels = Map<string, string[]>;

const labelWords = (item: SearchableSavedItem, labels?: SourceLabels): string[] => {
  const words = [displayFolder(item.folder), ...normalizeCategoryLabels(item.categories, item.folder)];
  const currentNames = labels?.get((item.source || '').trim().toLowerCase());
  return currentNames ? [...words, ...currentNames] : words;
};

export function filterSavedItems<T extends SearchableSavedItem>(items: T[], query: string, labels?: SourceLabels): T[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return items;
  return items.filter(item => {
    const haystack = [item.title, item.source, item.author, item.summary, ...labelWords(item, labels)]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return terms.every(term => haystack.includes(term));
  });
}
