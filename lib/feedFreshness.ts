// "Today" on the Feeds stream: the entries a publisher dated after the reader's own midnight.
// The stream already arrives newest-first, so narrowing it is a filter over the list the page
// holds, not a request. The comparison is on the reader's local calendar (year, month, day) so
// the cutoff really is their midnight, and a daylight-saving shift changes nothing.

// A feed that carries no date cannot be shown to be from today, so it stays out of the narrowed
// stream rather than appearing under a heading that would be guessing.
export function isPublishedToday(item: { publishedAtMs?: number }, nowMs: number = Date.now()): boolean {
  const published = Number(item?.publishedAtMs);
  if (!Number.isFinite(published) || published <= 0) return false;
  const publishedAt = new Date(published);
  const today = new Date(nowMs);
  return publishedAt.getFullYear() === today.getFullYear()
    && publishedAt.getMonth() === today.getMonth()
    && publishedAt.getDate() === today.getDate();
}

// Order is kept: the stream's promise is chronological, and the filter only removes rows.
export function todaysEntries<T extends { publishedAtMs?: number }>(items: T[], nowMs: number = Date.now()): T[] {
  return (Array.isArray(items) ? items : []).filter(item => isPublishedToday(item, nowMs));
}

export const LAST_24_HOURS_MS = 24 * 60 * 60 * 1000;

// The stream's default window is a moving day, not the reader's calendar day. Undated entries
// stay out because they cannot prove they belong; slightly future-dated entries stay in, matching
// the digest's tolerance for publisher clock drift.
export function isWithinLast24Hours(item: { publishedAtMs?: number }, nowMs: number = Date.now()): boolean {
  const published = Number(item?.publishedAtMs);
  if (!Number.isFinite(published) || published <= 0) return false;
  return nowMs - published <= LAST_24_HOURS_MS;
}

export function last24HoursEntries<T extends { publishedAtMs?: number }>(items: T[], nowMs: number = Date.now()): T[] {
  return (Array.isArray(items) ? items : []).filter(item => isWithinLast24Hours(item, nowMs));
}

// A card's dateline, on the reader's own calendar. The server writes one when it reads a feed,
// but its clock is not the reader's: at 00:30 a story from 23:50 belongs to yesterday, while a
// server still on the previous day calls it "Today". The same comparison the Today chip makes
// decides the word, so a card listed under Today never carries another day's date.
export function publishDateLabel(
  item: { publishedAtMs?: number; publishedAt?: string },
  nowMs: number = Date.now(),
): string {
  const published = Number(item?.publishedAtMs);
  if (!Number.isFinite(published) || published <= 0) return item?.publishedAt || '';
  const diffMins = Math.floor((nowMs - published) / 60000);
  if (diffMins >= 0 && isPublishedToday(item, nowMs)) {
    return diffMins < 60
      ? `Today, ${Math.max(1, diffMins)}m ago`
      : `Today, ${Math.floor(diffMins / 60)}h ago`;
  }
  return new Date(published).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// How long a page has left before the reader's calendar turns. A page that stays open across
// midnight needs this once, to notice; the caller adds its own margin because a sleeping tab can
// miss the exact minute.
export function msUntilNextLocalMidnight(nowMs: number = Date.now()): number {
  const now = new Date(nowMs);
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  return Math.max(0, nextMidnight - nowMs);
}

// The newest publication date in a list, or 0 when nothing carries one. Undated feeds cannot
// prove they are newer than anything, so they never count here.
function newestPublishedAt(items: Array<{ publishedAtMs?: number }> | undefined | null): number {
  return (Array.isArray(items) ? items : []).reduce((newest, item) => {
    const published = Number(item?.publishedAtMs);
    return Number.isFinite(published) && published > newest ? published : newest;
  }, 0);
}

// A feed refresh has just read the library. If it came back with a story published after every
// story in the edition on screen, the edition is behind the feeds and needs building again.
// Comparing the lists is what keeps a refresh that brought nothing new from rebuilding the page.
export function hasNewerThan(
  items: Array<{ publishedAtMs?: number }> | undefined | null,
  edition: Array<{ publishedAtMs?: number }> | undefined | null,
): boolean {
  const newest = newestPublishedAt(items);
  return newest > 0 && newest > newestPublishedAt(edition);
}
