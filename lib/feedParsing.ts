// Turning a feed document into stories. This is the code every screen depends on, and it used
// to live inside the server's start function, where no test could reach it. It takes the
// document and a description of the source, and answers with the items as the reader sees them.

import { ARTICLE_BODY_CLEANER_VERSION, articleLooksIncomplete, cleanHtml, htmlToReadableText, trimSummaryFurniture } from './markup';
import { DIGEST_MAX_AGE_MS } from './ranking';
import { parseFeedChannelDescription, parseFeedItemAuthor } from './sourceMetadata';
import { storyIdFor } from './storyId';
import { findVideoEmbed, videoEmbedFromUrl, type VideoEmbed } from './videoEmbed';

export interface FeedParseContext {
  sourceTitle: string;
  folder: string;
  baseUrl: string;
  categories: string[];
  // The publication's own one-liner, used when the feed carries no usable blurb.
  fallbackDescription?: string;
  // Pinned in tests so a year-less date and a "Today, 5m ago" line are reproducible.
  now?: Date;
}

export interface ParsedFeedItem {
  id: string;
  source: string;
  author?: string;
  sourceDescription?: string;
  folder: string;
  categories: string[];
  title: string;
  summary: string;
  readTime: string;
  url: string;
  fullText: string;
  bodyCleanerVersion: number;
  stub: boolean;
  teaser: boolean;
  _needsArticleFetch: boolean;
  publishedAt: string;
  publishedAtMs?: number;
  bannerImage?: string;
  video?: VideoEmbed;
  isOutOfBubble: boolean;
  why: string;
}

// Labels are capped and de-duplicated because the same publication can list a story under
// several near-identical categories; a feed that sends none keeps its folder instead.
export function normalizeFeedCategories(raw: unknown, folder: string): string[] {
  const labels = Array.isArray(raw) ? raw : [];
  const seen = new Set<string>();
  const categories: string[] = [];
  for (const value of labels) {
    if (typeof value !== 'string') continue;
    const label = value.replace(/\s+/g, ' ').trim().slice(0, 40);
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    categories.push(label);
  }
  return Array.isArray(raw) ? categories : [folder || 'General'];
}

// Relative only while it is genuinely today; everything older carries the full date and year,
// matching the "Built … · Nov 17, 2026" line on the digest. Hours alone were wrong: at 1am a
// story from 9am yesterday is 16 hours old but still says "Today".
export function formatPublishDate(dateStr: string, now: Date = new Date()): string {
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr || 'Recently';
    const diffMins = Math.floor((now.getTime() - d.getTime()) / 60000);
    if (d.toDateString() === now.toDateString() && diffMins >= 0) {
      return diffMins < 60
        ? `Today, ${Math.max(1, diffMins)}m ago`
        : `Today, ${Math.floor(diffMins / 60)}h ago`;
    }
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return 'Recently';
  }
}

// Fifteen stories keep the Feeds stream's history for a publication that posts rarely. A busy
// one is read on while its stories are still inside the day the digest draws on, so a story that
// arrives after the fifteenth is not invisible; the budget stops a firehose filling the cache.
export const FEED_ITEMS_FLOOR = 15;
export const FEED_ITEMS_BUDGET = 40;

// A feed that lists one story out of order should not end the read on it. Two stories past the
// day in a row means the document has moved on to days the digest will not use.
const STALE_RUN_LIMIT = 2;

// A story with no date cannot prove it belongs to today, so it counts as past the day: an
// undated feed is read to the floor and no further, exactly as it always was.
const pastDigestDay = (publishedAtMs: number, now: Date): boolean =>
  !Number.isFinite(publishedAtMs) || now.getTime() - publishedAtMs > DIGEST_MAX_AGE_MS;

export function parseFeedItems(xml: string, context: FeedParseContext): ParsedFeedItem[] {
  const { sourceTitle, folder, baseUrl, categories, fallbackDescription = '' } = context;
  const now = context.now || new Date();
  const items: ParsedFeedItem[] = [];
  const feedDescription = parseFeedChannelDescription(xml) || fallbackDescription;
  const regex = /<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi;
  let m: RegExpExecArray | null;

  let staleRun = 0;
  while ((m = regex.exec(xml)) !== null) {
    if (items.length >= FEED_ITEMS_BUDGET || staleRun >= STALE_RUN_LIMIT) break;
    const block = m[1];
    const titleMatch = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = cleanHtml(titleMatch ? titleMatch[1] : 'Untitled');
    if (!title || title.length < 2) continue;

    let link = '';
    const linkHrefMatch = block.match(/<link\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>/i);
    if (linkHrefMatch && linkHrefMatch[1]) {
      link = linkHrefMatch[1].trim();
    } else {
      const linkTagMatch = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
      if (linkTagMatch && linkTagMatch[1]) {
        link = cleanHtml(linkTagMatch[1]).trim();
      }
    }
    if (!link) {
      const guidMatch = block.match(/<guid[^>]*>([\s\S]*?)<\/guid>/i) || block.match(/<id[^>]*>([\s\S]*?)<\/id>/i);
      if (guidMatch && guidMatch[1] && guidMatch[1].startsWith('http')) {
        link = cleanHtml(guidMatch[1]).trim();
      }
    }
    // The feed's own address is only a fallback destination for an item that names no link.
    // It is not the item's identity: using it for that gave every linkless story in a feed
    // one shared id, so the copies collided in the stream and in the reader's history.
    const storyLink = link;
    if (!link && baseUrl) link = baseUrl;
    // The item's address is rendered as a link, so it has to be a web address: a feed that
    // hands over "javascript:…" is not followable, and a path without a leading slash
    // ("2026/05/post.html") is relative to the feed, not to this app.
    if (link && !/^https?:\/\//i.test(link)) {
      try { link = new URL(link, baseUrl || undefined).toString(); } catch { link = ''; }
    }
    if (link && !/^https?:\/\//i.test(link)) link = '';

    const dateMatch = block.match(/<(?:pubDate|published|updated|dc:date)[^>]*>([\s\S]*?)<\/(?:pubDate|published|updated|dc:date)>/i);
    const rawDate = dateMatch ? cleanHtml(dateMatch[1]) : '';
    // Some feeds publish a year-less date ("Sep 11"). Date() anchors those to 2001,
    // which would file this year's posts below everything else, so pin the current year.
    const dated = rawDate && !/\b\d{4}\b/.test(rawDate)
      ? `${rawDate} ${now.getFullYear()}`
      : rawDate;
    const publishedAt = formatPublishDate(dated, now);
    const publishedAtMs = dated ? new Date(dated).getTime() : NaN;
    // Past the floor the read follows the day rather than a count: an older story is not what
    // keeps it going, though the stream still gets its history from the fifteen above this line.
    if (items.length >= FEED_ITEMS_FLOOR && pastDigestDay(publishedAtMs, now)) {
      staleRun += 1;
      continue;
    }
    staleRun = 0;
    // The reader credits the writer; feeds that name nobody leave the publication to speak for it.
    const author = parseFeedItemAuthor(block, sourceTitle);

    const contentMatch = block.match(/<(?:content:encoded|content)[^>]*>([\s\S]*?)<\/(?:content:encoded|content)>/i);
    const descMatch = block.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
    const summaryMatch = block.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i);

    const fullRaw = contentMatch ? contentMatch[1] : (descMatch ? descMatch[1] : (summaryMatch ? summaryMatch[1] : ''));
    // The item's own address is the base for any relative link inside its body.
    const cleanFull = htmlToReadableText(fullRaw, link);

    const summaryRaw = summaryMatch ? summaryMatch[1] : (descMatch ? descMatch[1] : fullRaw);
    let summary = trimSummaryFurniture(cleanHtml(summaryRaw));
    if (summary.length > 280) {
      summary = summary.slice(0, 277).replace(/\s+\S*$/, '') + '...';
    }
    if (!summary) {
      summary = title;
    }

    let bannerImage: string | undefined;
    // A feed that ships its video as an enclosure names it beside the image, so the same tags
    // are read for both: the picture becomes the lead frame, the video becomes the player.
    let enclosureVideoUrl = '';
    const mediaTags = block.match(/<media:(?:content|thumbnail)\b[^>]*>/gi) || [];
    for (const tag of mediaTags) {
      const urlMatch = tag.match(/\burl\s*=\s*["']([^"']+)["']/i);
      if (!urlMatch) continue;
      if (!enclosureVideoUrl &&
        (/\bmedium\s*=\s*["']video["']/i.test(tag) || /\btype\s*=\s*["']video\/[^"']+["']/i.test(tag))) {
        enclosureVideoUrl = urlMatch[1];
      }
      const isImage = /<media:thumbnail\b/i.test(tag) ||
        /\bmedium\s*=\s*["']image["']/i.test(tag) ||
        /\btype\s*=\s*["']image\/[^"']+["']/i.test(tag) ||
        /\.(?:avif|gif|jpe?g|png|webp)(?:[?#]|$)/i.test(urlMatch[1]);
      if (isImage) {
        bannerImage = urlMatch[1];
        break;
      }
    }

    if (!bannerImage) {
      const enclosureMatch = block.match(/<enclosure\b[^>]*url\s*=\s*["']([^"']+)["'][^>]*type\s*=\s*["']image\/[^"']+["'][^>]*>/i) ||
        block.match(/<enclosure\b[^>]*type\s*=\s*["']image\/[^"']+["'][^>]*url\s*=\s*["']([^"']+)["'][^>]*>/i);
      if (enclosureMatch && enclosureMatch[1]) bannerImage = enclosureMatch[1];
    }

    if (!enclosureVideoUrl) {
      const videoEnclosure = block.match(/<enclosure\b[^>]*url\s*=\s*["']([^"']+)["'][^>]*type\s*=\s*["']video\/[^"']+["'][^>]*>/i) ||
        block.match(/<enclosure\b[^>]*type\s*=\s*["']video\/[^"']+["'][^>]*url\s*=\s*["']([^"']+)["'][^>]*>/i);
      if (videoEnclosure && videoEnclosure[1]) enclosureVideoUrl = videoEnclosure[1];
    }

    if (!bannerImage) {
      const imgMatch = fullRaw.match(/<img\b[^>]*src\s*=\s*["'](https?:\/\/[^"']+)["'][^>]*>/i);
      if (imgMatch && imgMatch[1] && !imgMatch[1].includes('feedburner') && !imgMatch[1].includes('tracking') && !imgMatch[1].includes('spacer')) {
        bannerImage = imgMatch[1];
      }
    }

    // The item's own video: a player embedded in its body, an enclosure of type video, or — for
    // a channel feed — the story's link being the video's own page. Only an address the reader
    // can play is kept, so an article that merely links to a video stays a plain article.
    const video: VideoEmbed | null = findVideoEmbed(fullRaw, link) ||
      (enclosureVideoUrl ? videoEmbedFromUrl(enclosureVideoUrl, link) : null) ||
      videoEmbedFromUrl(link);

    const words = cleanFull.split(/\s+/).filter(Boolean).length;
    const minutes = Math.max(2, Math.round(words / 200));
    const readTime = `${minutes} min read`;
    // A feed that ships only the opening of a piece leaves the reader looking cut off. Those
    // pieces earn one page read; the full body replaces the teaser when the page gives it up.
    const needsArticleFetch = Boolean(link) && (
      articleLooksIncomplete({ url: link, fullText: cleanFull }) ||
      /\b(?:continue reading|read more)\b/i.test(fullRaw)
    );

    // Every story gets an id of its own. The first scheme hashed only the opening of the
    // link, so all of a publication's articles shared one id.
    const id = storyIdFor(storyLink, title);

    items.push({
      id,
      source: sourceTitle,
      author: author || undefined,
      sourceDescription: feedDescription || undefined,
      folder: folder || 'General',
      categories,
      title,
      summary,
      readTime,
      url: link,
      fullText: cleanFull.length > 120
        ? cleanFull
        // A piece with a player is not missing its body: the video is the piece, so the reader
        // gets the summary and the player instead of a line pointing at the video's own page.
        : (video ? summary : (summary + '\n\n' + 'Read the complete article directly at: ' + link)),
      // This text came from the current cleaner, so a reader holding it needs no refresh.
      // Saves written by an older one lack the version and are read again once.
      bodyCleanerVersion: ARTICLE_BODY_CLEANER_VERSION,
      // The feed carried no body: a paid post, an image-only issue, or a feed of descriptions.
      // Such a story only earns a slot in an edition if its page can be read, so the card is
      // not one the reader cannot open.
      stub: cleanFull.length <= 120,
      // The feed's own body ended by offering the rest of the piece. The cleaner removes that
      // line, so the excerpt alone can read as complete; the flag tells the reader there is
      // more, and it fetches the page once when the piece is opened.
      teaser: needsArticleFetch,
      _needsArticleFetch: needsArticleFetch,
      publishedAt,
      publishedAtMs: Number.isFinite(publishedAtMs) ? publishedAtMs : undefined,
      bannerImage,
      video: video || undefined,
      isOutOfBubble: false,
      why: `From your ${sourceTitle} subscription.`
    });
  }
  return items;
}
