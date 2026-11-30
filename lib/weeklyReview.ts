// The weekly reading review, away from the screen that shows it: what the reader finished this
// week, how long it took, and which folder took most of it. Pure, so a test can pin it.

export interface WeeklyReadingItem {
  id: string;
  title: string;
  source: string;
  folder: string;
  readTime: string;
  minutesSpent: number;
  completedAt: number;
  url?: string;
  avatar?: string;
}

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// Older builds seeded demo history. Only those known placeholder ids are dropped, so a real
// story that happens to look like one is kept.
const SEEDED_HISTORY_IDS = new Set(['wh_1', 'wh_2', 'wh_3', 'wh_4', 'wh_5', 'wh_6', 'wh_7']);

export function readWeeklyHistory(raw: string | null): WeeklyReadingItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item: WeeklyReadingItem) => !SEEDED_HISTORY_IDS.has(item?.id));
  } catch {
    return [];
  }
}

// A folder the reader never named is shown under the app's default heading, everywhere.
export const displayFolder = (folder?: string): string =>
  (!folder || folder.trim().toLowerCase() === 'uncategorized') ? 'General' : folder;

export interface WeekSummary {
  recent: WeeklyReadingItem[];
  totalMinutes: number;
  topTopic: string;
}

export function summarizeWeek(history: WeeklyReadingItem[], now: number = Date.now()): WeekSummary {
  const cutoff = now - WEEK_MS;
  const recent = history.filter(item => item.completedAt >= cutoff);
  const totalMinutes = recent.reduce((acc, item) => acc + (item.minutesSpent ?? 0), 0);

  // The folder that took the most of this week's reading time.
  const counts: Record<string, number> = {};
  recent.forEach(item => {
    const key = displayFolder(item.folder);
    counts[key] = (counts[key] || 0) + (item.minutesSpent ?? 0);
  });
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return { recent, totalMinutes, topTopic: sorted[0]?.[0] || '—' };
}
