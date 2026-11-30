// The Saved queue is searched through the words a reader can see on its cards. Every term has to
// appear somewhere in the piece, so "postgres indexing" narrows rather than widens.
export interface SearchableSavedItem {
  title?: string;
  source?: string;
  author?: string;
  folder?: string;
  summary?: string;
}

export function filterSavedItems<T extends SearchableSavedItem>(items: T[], query: string): T[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return items;
  return items.filter(item => {
    const haystack = [item.title, item.source, item.author, item.folder, item.summary]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return terms.every(term => haystack.includes(term));
  });
}
