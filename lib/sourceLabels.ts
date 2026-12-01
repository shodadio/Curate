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

// The label a saved piece shows: a category edited since the piece was saved lives on the source,
// not on the copy kept with the piece, so the library's current name wins. A source that has
// left the library falls back to the folder and categories the piece was saved with.
export const sourceLabelForItem = (
  item: { source?: string; folder?: string; categories?: unknown },
  library: { title: string; folder: string; categories?: unknown }[] = [],
): string => {
  const title = (item.source || '').trim().toLowerCase();
  const current = title
    ? library.find(source => source.title.trim().toLowerCase() === title)
    : undefined;
  return current
    ? sourceLabel(current.folder, current.categories)
    : sourceLabel(item.folder, item.categories);
};
