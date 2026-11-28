// Finding a publication's feed from the address a reader has in hand. Two jobs: reading the
// feed links a page advertises, and guessing the conventional addresses when it advertises
// none. Both are pure, so the guessing rules can be tested without a network.

// The paths a feed conventionally lives at. Some servers answer /feed and some answer /feed/
// but not the other, so both are worth a probe. The list is the one the feed-lookup tool
// rsslookup uses (Apache-2.0), reimplemented here: the addresses are facts about the web.
const FEED_PATH_GUESSES = [
  'feed',
  'feed/',
  'feed.xml',
  'feed.rss',
  'rss',
  'rss/',
  'rss.xml',
  'atom',
  'atom.xml',
  'index.rss',
  'index.xml',
] as const;

// Every probe is an outbound request, so a guess list is capped. At a section address the
// origin paths and the section paths are both tried; sixteen covers both lists' best guesses.
const MAX_PATH_CANDIDATES = 16;

// A reader often pastes "example.com" rather than a full address. Completing it here is what
// lets the Add Source form accept what someone actually has, without guessing a scheme twice.
export function ensureHttpProtocol(value: string): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

// The conventional feed addresses to try for a page, resolved against the address that
// actually answered rather than the origin. A site that redirects to www. or https. answers
// only where it landed, and a section address carries its feed below that section:
// https://example.com/blog publishes at /blog/feed, which an origin-only guess never saw.
export function commonFeedPathCandidates(pageUrl: string, limit = MAX_PATH_CANDIDATES): string[] {
  let page: URL;
  try {
    page = new URL(pageUrl);
  } catch {
    return [];
  }
  page.hash = '';
  page.search = '';

  const base = page.toString();
  const sectionBase = base.endsWith('/') ? base : `${base}/`;
  const seen = new Set<string>();
  const candidates: string[] = [];

  const add = (candidate: string | null) => {
    if (!candidate || candidates.length >= Math.max(1, limit) || seen.has(candidate)) return;
    seen.add(candidate);
    candidates.push(candidate);
  };

  // The publication's own feed first: it is the one a reader wants when it exists.
  for (const guess of FEED_PATH_GUESSES) {
    try {
      add(new URL(`/${guess}`, page.origin).toString());
    } catch {
      // An address that cannot carry a path is not a page worth guessing for.
    }
  }
  for (const guess of FEED_PATH_GUESSES) {
    try {
      add(new URL(guess, sectionBase).toString());
    } catch {
      // ignore
    }
  }

  return candidates;
}

// A page keeps its data in <script> blocks: the structured data that describes it (ld+json) and
// the serialized state it was rendered from (application/json). One scan reads both, so the
// rules below search parsed data and never walk the page a second time.
const DATA_SCRIPT_TYPES = new Set(['application/ld+json', 'application/json']);

function pageDataBlocks(html: string): unknown[] {
  const blocks: unknown[] = [];
  const scriptRegex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let script: RegExpExecArray | null;
  while ((script = scriptRegex.exec(html)) !== null) {
    const type = script[1].match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const typeValue = (type?.[1] ?? type?.[2] ?? '').trim().toLowerCase();
    if (!DATA_SCRIPT_TYPES.has(typeValue)) continue;
    const body = script[2].trim();
    if (!body) continue;
    try {
      blocks.push(JSON.parse(body));
    } catch {
      // A block that is not JSON says nothing a rule can use.
    }
  }
  return blocks;
}

// A podcast page names its show in standard structured data and never advertises a feed: a
// podcast platform publishes episodes, not RSS. The name is what lets that address be answered
// from the podcast directory instead of being refused.
export function podcastSeriesName(html: string): string | null {
  for (const block of pageDataBlocks(html)) {
    const name = findPodcastSeriesName(block);
    if (name) return name;
  }
  return null;
}

function findPodcastSeriesName(node: unknown, depth = 0): string | null {
  if (depth > 6 || node === null || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const entry of node) {
      const found = findPodcastSeriesName(entry, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const record = node as Record<string, unknown>;
  const type = record['@type'];
  const types = Array.isArray(type) ? type : [type];
  if (types.some(value => typeof value === 'string' && value.toLowerCase() === 'podcastseries')) {
    const name = typeof record.name === 'string' ? record.name.trim() : '';
    if (name) return name;
  }
  for (const value of Object.values(record)) {
    const found = findPodcastSeriesName(value, depth + 1);
    if (found) return found;
  }
  return null;
}

// An Apple Podcasts page does not mark itself a podcast series, but its own serialized data
// carries the show's record: the Apple id from the address, with the feed address beside it.
// Reading that pair is what makes an Apple link answerable; it also keeps a related show, whose
// record sits in the same data, from being offered in place of the one the reader asked for.
export function applePodcastFeedUrl(html: string, pageUrl: string): string | null {
  const showId = applePodcastId(pageUrl);
  if (!showId) return null;
  for (const block of pageDataBlocks(html)) {
    const feedUrl = feedUrlForAppleId(block, showId);
    if (feedUrl) return feedUrl;
  }
  return null;
}

// The Apple id an address names: a show page ends in /id1516093381.
function applePodcastId(pageUrl: string): string | null {
  try {
    const match = new URL(pageUrl).pathname.match(/\/id(\d{4,})\b/i);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

function feedUrlForAppleId(node: unknown, showId: string, depth = 0): string | null {
  if (depth > 8 || node === null || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const entry of node) {
      const found = feedUrlForAppleId(entry, showId, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const record = node as Record<string, unknown>;
  // Only the show's own Apple id counts: a podcast id, a provider id or an episode id beside a
  // feed address belongs to something else in the same data.
  if (String(record.adamId ?? '') === showId) {
    const feedUrl = typeof record.feedUrl === 'string' ? record.feedUrl.trim() : '';
    if (/^https?:\/\//i.test(feedUrl)) return feedUrl;
  }
  for (const value of Object.values(record)) {
    const found = feedUrlForAppleId(value, showId, depth + 1);
    if (found) return found;
  }
  return null;
}

// The directory's name for a show and the page's name for it usually agree word for word; only
// casing, punctuation and a leading "The" differ. Anything looser would let a show on the same
// subject stand in for the one the reader asked for.
export function samePodcastName(showName: string, candidate: string): boolean {
  const normalize = (value: string) => (value || '')
    .replace(/&amp;/gi, ' and ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^the /, '')
    .trim();
  const wanted = normalize(showName);
  return Boolean(wanted) && wanted === normalize(candidate);
}

// The feeds a page advertises in its own head: <link rel="alternate" type="application/rss+xml">
// and the Atom, JSON Feed and bare-XML spellings of the same idea. Attributes arrive in any
// order and in either quoting style, and a malformed page may encode the "+" in the MIME type
// as an entity, so matching is on the parts rather than the whole tag.
export function extractAlternateFeedsFromHtml(html: string, baseUrl: string): string[] {
  const found: string[] = [];
  const linkRegex = /<link\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = linkRegex.exec(html)) !== null) {
    const tag = m[0];
    const rel = tag.match(/\brel\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const relVal = (rel?.[1] ?? rel?.[2] ?? '').toLowerCase();
    if (!relVal.includes('alternate')) continue;

    const type = tag.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const typeVal = (type?.[1] ?? type?.[2] ?? '').toLowerCase();
    if (
      !typeVal.includes('rss') &&
      !typeVal.includes('atom') &&
      !typeVal.includes('feed+json') &&
      !typeVal.includes('xml')
    ) {
      continue;
    }

    const href = tag.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const hrefVal = (href?.[1] ?? href?.[2] ?? '').trim();
    if (!hrefVal) continue;
    try {
      const resolved = new URL(hrefVal, baseUrl).toString();
      if (!found.includes(resolved)) found.push(resolved);
    } catch {
      // ignore invalid href
    }
  }
  return found;
}
