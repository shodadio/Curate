// The reader's own text work: turning a stored body into paragraphs, turning a paragraph into
// link tokens, and reading back the table and picture markers the cleaner wrote. All of it is
// pure text, so it lives here with tests rather than inside the screen.

import {
  decodeEntities,
  isImageBlock,
  isTableBlock,
  isWholeBlock,
  paragraphsFromText,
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

// A body saved by an older cleaner can still carry markup debris and the dotted abbreviations it
// split; that repair is only needed for what is already stored, so it stays with the reader. The
// paragraphs themselves are the cleaner's own pass, shared with the page.
export function buildArticleParagraphs(text: string): string[] {
  if (!text) return [];
  const plain = decodeEntities(text)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\b(?:[A-Za-z]\.\s+){1,}[A-Za-z]\./g, run => run.replace(/\s+/g, ''));
  return paragraphsFromText(repairSplitDigits(plain))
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
function trimUrlTail(raw: string): string {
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

interface ParagraphToken {
  text: string;
  href?: string;
}

function linkifyBareUrls(text: string): ParagraphToken[] {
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
interface ReaderTable {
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
