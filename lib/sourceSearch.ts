import { normalizeCategoryLabels } from './sourceLabels';
import { displayFolder } from './weeklyReview';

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

// Every row under its folder, for the heading that counts them.
export function groupSourcesByFolder<T extends PlacedSource>(sources: T[]): Record<string, T[]> {
  return sources.reduce((folders, source) => {
    const folder = displayFolder(source.folder);
    (folders[folder] ||= []).push(source);
    return folders;
  }, {} as Record<string, T[]>);
}

// The active rows the list shows: a feed that stopped answering belongs to the failed section,
// not to its old folder. Every word of the query has to appear in the name, address, folder or
// categories, so a second word narrows the list rather than widening it. Folders left with no
// match are dropped, and the rows inside each are sorted by name.
export function filterSourcesByFolder<T extends PlacedSource>(sources: T[], query: string): Record<string, T[]> {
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
    Object.entries(groupSourcesByFolder(matching))
      .map(([folder, rows]) => [folder, [...rows].sort((a, b) => a.title.localeCompare(b.title))]),
  ) as Record<string, T[]>;
}

// Failures are listed together, so one dead site cannot hide inside a folder of working ones.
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
