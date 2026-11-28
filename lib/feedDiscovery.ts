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
