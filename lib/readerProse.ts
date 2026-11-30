// The reader's own text work: turning a stored body into paragraphs, turning a paragraph into
// link tokens, and reading back the table and picture markers the cleaner wrote. All of it is
// pure text, so it lives here with tests rather than inside the screen.

import {
  decodeEntities,
  dropBylineFurniture,
  dropEndingFurniture,
  dropRepeatedShortParagraphs,
  isImageBlock,
  isMediaCreditParagraph,
  isPlayerChrome,
  isStrayCommentLink,
  isTableBlock,
  isWholeBlock,
  joinContinuedParagraphs,
  linkLabelsOnly,
  repairSplitDigits,
  splitDenseParagraph,
  stripMarkdownBlocks,
  stripMarkdownEmphasis,
} from './markup';

// Only web addresses become links: feed and article addresses are supplied by other sites,
// and anything else (javascript:, data:) must never be followed.
export function webUrlHref(url?: string | null): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

// The lead is set as prose, and the paragraph it shows is the piece's own opening rather than a
// second telling of the summary. A stored body can start with a credit or a line of housekeeping,
// so the first real paragraph is used; a long one is cut at a sentence, and a body with no prose
// yields nothing at all rather than an empty line.
export function openingParagraph(text: string): string {
  // The lead is prose: a picture, a table, a heading, a list item or a quotation is a block of its
  // own, so the first real paragraph is the piece's opening.
  const first = buildArticleParagraphs(text)
    .find(paragraph => paragraph.length > 80 && !isWholeBlock(paragraph));
  if (!first) return '';
  if (first.length <= 520) return first;
  const cut = first.slice(0, 520);
  const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  return stop > 240 ? cut.slice(0, stop + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}

// Reader-side clean-up in case cached feed text still carries markup debris.
export function buildArticleParagraphs(text: string): string[] {
  if (!text) return [];
  const clean = decodeEntities(text)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    // Articles stored before the cleaner was fixed still carry "U. S." for "U.S."; only the
    // dotted-abbreviation shape is rejoined here, so real prose keeps its spaces.
    .replace(/\b(?:[A-Za-z]\.\s+){1,}[A-Za-z]\./g, run => run.replace(/\s+/g, ''))
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    // Only a word that has run into the next one is repaired here. The old rule also fired
    // inside decimals, thousands separators and dotted abbreviations ("1. 79", "74, 000",
    // "U. S.", "e. g."), which the reader showed that way and the voice then read in pieces.
    .replace(/([a-z])([,;:])(?=[A-Za-z])/g, '$1$2 ')
    .replace(/([a-z])([.!?])(?=[A-Z][a-z])/g, '$1$2 ')
    .replace(/\n{3,}/g, '\n\n');

  const paragraphs = repairSplitDigits(clean)
    .split(/\n{2,}/)
    .map(paragraph => {
      // A table's rows are the lines of one block; collapsing them would run the grid together.
      if (isTableBlock(paragraph)) {
        return paragraph.split('\n').map(line => line.trim()).filter(Boolean).join('\n');
      }
      const pictureLine = isImageBlock(paragraph);
      let next = paragraph
        .replace(/\s*\n\s*/g, ' ')
        .replace(/\s+([,.;:!?])/g, '$1')
        .replace(/\s{2,}/g, ' ')
        // A stripped table cell can weld a word to the parameter that followed it ("The?install=").
        // A picture's address carries its own query, so its marker is left whole.
        .replace(/([a-z])(?=[?#][a-z_]+=)/gi, (letter: string) => (pictureLine ? letter : `${letter} `))
        // A URL broken across lines leaves its continuation marked by a bare ampersand.
        .replace(/^&\s*(?=[a-z_]+\s*=)/i, '')
        .trim();
      // A stripped inline link can leave a paragraph starting with the punctuation that followed it.
      if (/^[,;:.]/.test(next)) {
        next = next.replace(/^[,;:.]+/, '');
        next = next.charAt(0).toUpperCase() + next.slice(1);
      }
      return next;
    })
    .filter(paragraph => paragraph.length > 0 && /[\p{L}\p{N}]/u.test(paragraph))
    .filter(paragraph => {
      // Length is measured on the words: a link's address is not part of the line the reader sees.
      const words = linkLabelsOnly(paragraph);
      return !(words.length < 180 && /^(click here|subscribe|sign up|follow me|read more|learn more|share this|advertisement)\b/i.test(words));
    })
    .filter(paragraph => !isMediaCreditParagraph(paragraph))
    // "[return]" and its siblings are footnote machinery, not prose.
    .filter(paragraph => !/^\[[^\]\n]{0,80}\]$/.test(paragraph))
    // "Watch on Aeon" is the player's call to action, left behind when the video is dropped.
    .filter(paragraph => !/^(?:[Ww]atch|[Ll]isten|[Vv]iew|[Pp]lay|[Rr]ead|[Ss]ee)\s+(?:on|at|in|via)\s+[\p{Lu}][\p{L}\s.&’']{1,30}$/u.test(paragraph))
    // A stored body can still carry a player's controls ("Playback speed", "Share post"), which
    // are the player's words rather than the article's.
    .filter(paragraph => !isPlayerChrome(linkLabelsOnly(paragraph).trim()))
    // A caption that is nothing but a hashtag ("#nofilter") is image furniture.
    .filter(paragraph => !/^#[\p{L}\d_]{2,30}$/u.test(paragraph))
    .filter(paragraph => !/^the post .+ appeared first on /i.test(paragraph))
    .filter(paragraph => !isStrayCommentLink(paragraph))
    // A picture standing in its own paragraph is drawn; one that sits inside a sentence is
    // dropped, with the sentence's words kept.
    .map(paragraph => (isImageBlock(paragraph)
      ? paragraph
      : paragraph.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\s{2,}/g, ' ').trim()))
    .filter(paragraph => paragraph.length > 0);

  // A quotation and the attribution a publisher printed as its own paragraph are one
  // sentence; the reader and the voice both take their paragraphs from this list.
  // A section handed over as one <p> is shown as a few shorter paragraphs; read-aloud speaks
  // from this same list, so a spoken paragraph is still a paragraph on screen.
  return joinContinuedParagraphs(dropEndingFurniture(dropBylineFurniture(dropRepeatedShortParagraphs(paragraphs))))
    // A picture, a table, a heading, a list item or a quotation is a whole block: cutting it at a
    // sentence end would leave the rest of it without its role, so only ordinary prose is divided.
    .flatMap(paragraph => (isWholeBlock(paragraph) ? [paragraph] : splitDenseParagraph(paragraph)));
}

// A feed that strips an anchor down to its text leaves a bare URL in the body, which the
// reader showed as inert prose. Those URLs become real links; anything else stays as written.
const INLINE_URL = /(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;

// A link has to lead somewhere: "https://.../demo.db" is how a feed truncates an address,
// and making it tappable would send the reader to nowhere from the middle of a sentence.
const REAL_URL = /^(?:https?:\/\/|www\.)[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?::\d+)?(?:[/?#]|$)/i;

// Sentence punctuation after a URL belongs to the sentence, not the address; brackets are
// only dropped when they were never opened inside the URL.
export function trimUrlTail(raw: string): string {
  let url = raw;
  for (;;) {
    if (/[.,;:!?'"”’\]&]$/.test(url)) {
      url = url.slice(0, -1);
      continue;
    }
    if (url.endsWith(')')) {
      const opened = (url.match(/\(/g) || []).length;
      const closed = (url.match(/\)/g) || []).length;
      if (closed > opened) {
        url = url.slice(0, -1);
        continue;
      }
    }
    return url;
  }
}

export interface ParagraphToken {
  text: string;
  href?: string;
}

export function linkifyBareUrls(text: string): ParagraphToken[] {
  const tokens: ParagraphToken[] = [];
  let cursor = 0;
  INLINE_URL.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = INLINE_URL.exec(text)) !== null) {
    const url = trimUrlTail(match[0]);
    if (url.length < 9 || !REAL_URL.test(url)) continue;
    if (match.index > cursor) tokens.push({ text: text.slice(cursor, match.index) });
    tokens.push({ text: url, href: /^www\./i.test(url) ? `https://${url}` : url });
    cursor = match.index + url.length;
  }
  if (cursor < text.length) tokens.push({ text: text.slice(cursor) });
  return tokens;
}

// The feed cleaner keeps a link's address beside its words ("[the piece](https://…)") so the
// citation survives; the reader turns that marker back into a link.
const MARKDOWN_LINK = /\[([^\]\n]{1,240})\]\(([^)]+)\)/g;

export function linkifyParagraph(paragraph: string): ParagraphToken[] {
  // Prose reads as words; a link keeps its address for the anchor below.
  const prose = (segment: string) => linkifyBareUrls(stripMarkdownEmphasis(stripMarkdownBlocks(segment)));
  const tokens: ParagraphToken[] = [];
  let cursor = 0;
  MARKDOWN_LINK.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = MARKDOWN_LINK.exec(paragraph)) !== null) {
    tokens.push(...prose(paragraph.slice(cursor, match.index)));
    // Whitespace inside the address is cleaner debris; only a followable one becomes a link.
    const href = match[2].replace(/\s+/g, '');
    tokens.push(REAL_URL.test(href) ? { text: match[1], href } : { text: match[0] });
    cursor = match.index + match[0].length;
  }
  tokens.push(...prose(paragraph.slice(cursor)));
  return tokens;
}

// A table the piece published is drawn as a table, so its columns still line up. The stored
// block is one row per line, and the header row is the one a separator line follows.
export interface ReaderTable {
  header: string[] | null;
  rows: string[][];
}

const TABLE_SEPARATOR = /^\|(?:\s*:?-{1,}:?\s*\|)+$/;

export function parseTableBlock(block: string): ReaderTable | null {
  if (!isTableBlock(block)) return null;
  const lines = block.split('\n').map(line => line.trim()).filter(Boolean);
  // A pipe inside a cell was escaped by the cleaner, so it has to survive the split.
  const cells = (line: string): string[] => line
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .replace(/\\\|/g, '\u0000')
    .split('|')
    .map(cell => cell.replace(/\u0000/g, '|').trim());
  const header = lines.length > 1 && TABLE_SEPARATOR.test(lines[1]) ? cells(lines[0]) : null;
  const rows = lines.slice(header ? 2 : 0).map(cells).filter(row => row.some(cell => cell));
  if (!header && rows.length === 0) return null;
  return { header, rows };
}

// A picture the piece carries, drawn where the publisher put it. Only a web address is shown.
export function parseImageBlock(paragraph: string): { alt: string; url: string } | null {
  if (!isImageBlock(paragraph)) return null;
  const match = paragraph.trim().match(/^!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)$/);
  if (!match) return null;
  const url = webUrlHref(match[2]);
  return url ? { alt: match[1], url } : null;
}
