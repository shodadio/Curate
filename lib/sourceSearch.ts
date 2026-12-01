import { displayFolder, normalizeCategoryLabels, sourceLabel } from './sourceLabels';

// A subscription row as the Sources screen reads it. The screen passes its own rows, so this
// stays structural rather than depending on the app's type module.
export interface PlacedSource {
  id: string;
  title: string;
  feedUrl: string;
  folder: string;
  categories?: string[];
  status?: string;
}

// Every row under the name it goes by — its own category, or its folder when it has none — for
// the heading that counts them. The rule itself lives with the labels, so a row, a card and a
// heading all name a source the same way.
export function groupSourcesBySection<T extends PlacedSource>(sources: T[]): Record<string, T[]> {
  return sources.reduce((sections, source) => {
    const section = sourceLabel(source.folder, source.categories);
    (sections[section] ||= []).push(source);
    return sections;
  }, {} as Record<string, T[]>);
}

// The active rows the list shows: a feed that stopped answering belongs to the failed section,
// not to its old one. Every word of the query has to appear in the name, address, folder or
// categories, so a second word narrows the list rather than widening it — and a folder stays
// findable even when a category gives the row its heading. Sections left with no match are
// dropped, and the rows inside each are sorted by name.
export function filterSourcesBySection<T extends PlacedSource>(sources: T[], query: string): Record<string, T[]> {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matching = sources.filter(source => {
    if (source.status === 'failing') return false;
    if (terms.length === 0) return true;
    const haystack = [
      source.title,
      source.feedUrl,
      displayFolder(source.folder),
      normalizeCategoryLabels(source.categories, source.folder).join(' '),
    ].join(' ').toLowerCase();
    return terms.every(term => haystack.includes(term));
  });

  return Object.fromEntries(
    Object.entries(groupSourcesBySection(matching))
      .map(([section, rows]) => [section, [...rows].sort((a, b) => a.title.localeCompare(b.title))]),
  ) as Record<string, T[]>;
}

// Failures are listed together, so one dead site cannot hide inside a section of working ones.
export function filterFailedSources<T extends PlacedSource>(sources: T[], query: string): T[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return sources
    .filter(source => source.status === 'failing')
    .filter(source => {
      if (terms.length === 0) return true;
      const haystack = `${source.title} ${source.feedUrl} ${displayFolder(source.folder)}`.toLowerCase();
      return terms.every(term => haystack.includes(term));
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}
