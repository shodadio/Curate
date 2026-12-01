// A feed's categories arrive as whatever the publisher wrote: strings, arrays, or nothing at all.
// This is the one reading every screen and the search share, so "Tech" and "tech " are one label.
export const normalizeCategoryLabels = (raw: unknown, fallback?: string): string[] => {
  const labels = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of labels) {
    if (typeof value !== 'string') continue;
    const normalized = value.replace(/\s+/g, ' ').trim().slice(0, 40);
    const label = normalized.toLowerCase() === 'uncategorized' ? 'General' : normalized;
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    result.push(label);
  }
  if (result.length === 0 && !Array.isArray(raw) && fallback?.trim()) {
    const normalizedFallback = fallback.replace(/\s+/g, ' ').trim().slice(0, 40);
    result.push(normalizedFallback.toLowerCase() === 'uncategorized' ? 'General' : normalizedFallback);
  }
  return result;
};

// A folder the reader never named is shown under the app's default heading, everywhere.
export const displayFolder = (folder?: string): string =>
  (!folder || folder.trim().toLowerCase() === 'uncategorized') ? 'General' : folder;

// The one name a source goes by wherever the app shows it: a category the reader entered, and
// its folder when it has none. A category that only repeats the folder is the copy a new source
// is seeded with, so it gives way to the next one and, failing that, to the folder itself.
export const sourceLabel = (folder?: string, categories?: unknown): string => {
  const name = displayFolder(folder);
  const folderKey = name.toLowerCase();
  const labels = normalizeCategoryLabels(categories, folder);
  return labels.find(label => label.toLowerCase() !== folderKey) || name;
};

// One reading of the library's sources, keyed by title: the name a piece's source is shown by,
// and the words a search matches it by. Read once and handed to the screens, so a card and a
// search can never disagree about what a publication is called.
export interface SourceLabelEntry {
  label: string;
  words: string[];
}

export type SourceLabels = Map<string, SourceLabelEntry>;

// The key a piece and a listed source meet under.
export const sourceKey = (source?: string): string => (source || '').trim().toLowerCase();

// Everything naming a piece's source needs from the piece.
export interface LabelledItem {
  source?: string;
  folder?: string;
  categories?: unknown;
}

export const sourceLabelsFor = (
  sources: { title: string; folder?: string; categories?: unknown }[],
): SourceLabels => new Map(sources.map(source => [
  sourceKey(source.title),
  {
    label: sourceLabel(source.folder, source.categories),
    // The folder stays searchable even when a category has taken over the name.
    words: [...normalizeCategoryLabels(source.categories, source.folder), displayFolder(source.folder)],
  },
]));

// What a piece's source is called: the library's reading while the publication is still listed,
// and the folder and categories the piece carries once it is not. A category entered after the
// piece was saved still renames it.
export const sourceLabelFor = (item: LabelledItem, labels: SourceLabels): string =>
  labels.get(sourceKey(item.source))?.label ?? sourceLabel(item.folder, item.categories);
