// The Saved queue is searched through the words a reader can see on its cards: the piece's own
// words, the folder it is filed in, and the categories its source goes by. Every term has to
// appear somewhere in the piece, so "postgres indexing" narrows rather than widens.
import { displayFolder, normalizeCategoryLabels, sourceLabel } from './sourceLabels';

export interface SearchableSavedItem {
  title?: string;
  source?: string;
  author?: string;
  folder?: string;
  categories?: unknown;
  summary?: string;
}

// One reading of the source list, keyed by lowercased title: the one name a saved card shows for
// the publication, and the words the search matches it by. A category added after a piece was
// saved would otherwise only find pieces saved since.
export interface SourceLabelEntry {
  label: string;
  words: string[];
}

export type SourceLabels = Map<string, SourceLabelEntry>;

// The one key every saved piece and every listed source is looked up by.
const sourceKey = (source?: string): string => (source || '').trim().toLowerCase();

export const sourceLabelsFor = (
  sources: { title: string; folder?: string; categories?: unknown }[],
): SourceLabels => new Map(sources.map(source => [
  sourceKey(source.title),
  {
    label: sourceLabel(source.folder, source.categories),
    words: [...normalizeCategoryLabels(source.categories, source.folder), displayFolder(source.folder)],
  },
]));

// What a saved card calls the piece's source: the library's name for it while the publication is
// still listed, and the folder and categories the piece was saved with once it is not.
export const savedItemLabel = (item: SearchableSavedItem, labels?: SourceLabels): string =>
  labels?.get(sourceKey(item.source))?.label ?? sourceLabel(item.folder, item.categories);

const labelWords = (item: SearchableSavedItem, labels?: SourceLabels): string[] => {
  const words = [displayFolder(item.folder), ...normalizeCategoryLabels(item.categories, item.folder)];
  const current = labels?.get(sourceKey(item.source));
  return current ? [...words, ...current.words] : words;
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
