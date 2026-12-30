// Feed text cleaning. Feeds are inconsistent about how many times they escape their markup,
// so both cleaners below strip, decode entities, then strip again: a single strip-then-decode
// pass leaves real tags behind (`&lt;p&gt;` survives the strip and becomes `<p>` afterwards),
// which is how raw HTML reached the digest cards and collapsed the reader body into one blob.

// Feeds mix named and numeric XML entities; anything left undecoded renders as "&amp;#8217;"
// style noise in the reader, so decode both, then the literal ampersand last.
export const decodeEntities = (str: string): string =>
  str
    .replace(/&#x([0-9a-f]+);/gi, (entity, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : entity;
    })
    .replace(/&#(\d+);/g, (entity, dec: string) => {
      const code = parseInt(dec, 10);
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : entity;
    })
    .replace(/&bull;/gi, '•')
    .replace(/&middot;/gi, '·')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '…')
    .replace(/&rsquo;|&lsquo;/gi, '’')
    .replace(/&rdquo;|&ldquo;/gi, '”')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');

// A link reaches a cleaner as "[label](url)", but the reader wants the words: a promo line that
// happens to be a link ("Learn more") stays a promo line, and a standfirst written in Markdown
// keeps its label and loses its address.
export const linkLabelsOnly = (paragraph: string): string =>
  paragraph.replace(/\[([^\]\n]*)\]\((?:[^)]*)\)/g, '$1');

// Emphasis and code marks come off a line of prose. A lone asterisk or underscore stays where
// it is, and a link is left exactly as written, so its address survives for the reader.
export const stripMarkdownEmphasis = (text: string): string =>
  text
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .replace(/(^|[\s(])\*([^*\s][^*\n]*?)\*/g, '$1$2')
    .replace(/(^|[\s(])_([^_\s][^_\n]*?)_/g, '$1$2');

// Block-level Markdown a body can carry: headings, quotes, lists, rules, fences, tables
// and strikethrough. The words stay; only the scaffolding goes. Shared by the reader and
// the voice, so the page reads what is spoken. A role marker the cleaner wrote is taken off
// with `blockMarker` before this runs, so nothing here has to know about it; a body saved by
// the older cleaner keeps its `• ` bullets, which this leaves and the voice strips.
export const stripMarkdownBlocks = (text: string): string =>
  text
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*[-+*]\s+\[[ xX]\]\s+/gm, '')
    .replace(/^\s*[-+*]\s+/gm, '')
    .replace(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/gm, ' ')
    .replace(/^```\s*\w*\s*$/gm, ' ')
    .replace(/```/g, ' ')
    .replace(/~~/g, ' ')
    .replace(/^\s*\|(?:\s*:?-{1,}:?\s*\|)+\s*$/gm, ' ')
    .replace(/\|/g, ' ')
    .replace(/[ \t]{2,}/g, ' ');

// A table and a picture are part of the piece, not decoration: the chart the article refers to
// and the numbers under it are the argument. A stored body is plain text, so both travel as
// markers the reader draws again — a pipe table (one row per line) and a Markdown image.
const IMAGE_BLOCK = /^!\[[^\]]*\]\(https?:\/\/[^)\s]+\)$/;

/** True for a paragraph that is one picture marker. */
export const isImageBlock = (paragraph: string): boolean => IMAGE_BLOCK.test(paragraph.trim());

/**
 * True for a table block: two lines or more, each a row of pipe-delimited cells. A single line
 * that happens to carry a pipe stays prose.
 */
export const isTableBlock = (paragraph: string): boolean => {
  const lines = paragraph.split('\n').map(line => line.trim()).filter(Boolean);
  return lines.length >= 2 && lines.every(line => line.startsWith('|') && line.endsWith('|'));
};

// ---- Block roles -------------------------------------------------------------
// A heading, a list item and a quotation are divisions the publisher gave its page, and a stored
// body is plain text. Each role travels as the marker the reader draws again, the same way a
// picture and a table do: `## ` for a heading (`###` for a subhead), `- ` or `1. ` for a list item,
// and `> ` for a quotation. The words are never changed, so a saved body without a reader still
// reads as prose, and the marker is the one thing the reader takes off before showing the words.
// A role carries only what drawing it needs: a heading's place in the page's scale (the piece's
// own title is the h1, so 2 or 3), an item's place in its list, and the block's words with the
// marker taken off.
export type BlockMarker =
  | { role: 'heading'; level: 2 | 3; text: string }
  | { role: 'quote'; text: string }
  | { role: 'list-item'; ordered: boolean; text: string };

const HEADING_MARKER = /^(#{2,3})\s+(\S[\s\S]*)$/;
const QUOTE_MARKER = /^>\s?(\S[\s\S]*)$/;
const BULLET_MARKER = /^[-+*]\s+(\S[\s\S]*)$/;
const NUMBERED_MARKER = /^\d{1,3}[.)]\s+(\S[\s\S]*)$/;

/**
 * The role a stored body's block carries, or null for ordinary prose. A block is one of the
 * body's blank-line-separated entries, so a dash or a bracket inside a sentence is left alone.
 */
export function blockMarker(paragraph: string): BlockMarker | null {
  const block = paragraph.trim();
  const heading = HEADING_MARKER.exec(block);
  if (heading) return { role: 'heading', level: heading[1].length >= 3 ? 3 : 2, text: heading[2].trim() };
  const quote = QUOTE_MARKER.exec(block);
  if (quote) return { role: 'quote', text: quote[1].trim() };
  const numbered = NUMBERED_MARKER.exec(block);
  if (numbered) return { role: 'list-item', ordered: true, text: numbered[1].trim() };
  const bullet = BULLET_MARKER.exec(block);
  if (bullet) return { role: 'list-item', ordered: false, text: bullet[1].trim() };
  // A bullet written before the roles travelled: the old cleaner marked an item with a dot.
  if (block.startsWith('• ')) return { role: 'list-item', ordered: false, text: block.slice(2).trim() };
  return null;
}

/** True for a block that stands on its own: a picture, a table, a heading, a list item or a quote. */
export const isWholeBlock = (paragraph: string): boolean =>
  isTableBlock(paragraph) || isImageBlock(paragraph) || blockMarker(paragraph) !== null;

// A blurb written in Markdown reaches the page as prose: a link keeps its label, and the
// emphasis and code marks come off.
export const stripMarkdownSyntax = (text: string): string =>
  stripMarkdownEmphasis(linkLabelsOnly(text));

// One line of plain text: for summaries, titles, dates and feed descriptions. Markdown
// reaches these cleaners as often as markup does, so its links and emphasis marks come off here.
export const cleanHtml = (str: string): string => {
  if (!str) return '';
  // Strip, decode, strip again. A tag must also open with a letter, slash or bang, so prose
  // like "5 < 10 > 3" is not mistaken for markup and swallowed.
  const withoutTags = (input: string): string =>
    input
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<[a-zA-Z/!][^>]*>/g, ' ');

  return stripMarkdownSyntax(withoutTags(decodeEntities(withoutTags(str))))
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const comparableWords = (text: string): string[] =>
  cleanHtml(text).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

// The longest run of consecutive words the two share. A feed's summary and the piece's opening
// are the same prose read once, so a long shared run means one telling rather than two; a shared
// idiom shows up as a short one.
const longestSharedWordRun = (left: string[], right: string[]): number => {
  let best = 0;
  let previous = new Array<number>(right.length + 1).fill(0);
  for (let i = 1; i <= left.length; i += 1) {
    const current = new Array<number>(right.length + 1).fill(0);
    for (let j = 1; j <= right.length; j += 1) {
      if (left[i - 1] !== right[j - 1]) continue;
      current[j] = previous[j - 1] + 1;
      if (current[j] > best) best = current[j];
    }
    previous = current;
  }
  return best;
};

// Below this many words the shorter text is a slogan or a label, and any run inside it is a turn
// of phrase rather than a passage printed twice.
const LEAD_DUPLICATE_MIN_WORDS = 10;
// How much of that shorter text the shared run has to cover before the two are one telling.
const LEAD_DUPLICATE_COVERAGE = 0.8;

// The lead can show both a feed standfirst and the article's opening paragraph. Many feeds put
// the beginning of the piece itself in their description and cut it at 280 characters, so the
// summary is the opening with a short label in front of it ("Here was my prompt:") and a stop
// mid-sentence; comparing the two strings whole misses that. The shared run decides instead, so
// the reader is not told the same thing twice.
export const distinctLeadOpening = (summary: string, opening: string): string => {
  const summaryWords = comparableWords(summary);
  const openingWords = comparableWords(opening);
  const shorter = Math.min(summaryWords.length, openingWords.length);
  if (shorter < LEAD_DUPLICATE_MIN_WORDS) return opening;
  const shared = longestSharedWordRun(summaryWords, openingWords);
  return shared >= shorter * LEAD_DUPLICATE_COVERAGE ? '' : opening;
};

// Site chrome: display-settings widgets in the publisher's page reach feeds as a run of very
// short paragraphs (Ars Technica's "Story text / Size / Small Standard Large / Width * /
// Standard Wide / Links / Standard Orange"), which then read as the opening of the article.
// A single short "Links" paragraph can be genuine prose, so labels are only dropped when at
// least three in a row match.
// The publisher's own page ships the same widget with each select box still on its label's line,
// because the options are the words of the block they sit in ("Size Small Standard Large",
// "Width * Standard Wide", "Links Standard Orange"). A label therefore carries its options.
const chromeLabel = /^(?:[•*·]\s*)?(?:story text|story text size|text size|font size|line height|size|small|small standard large|standard large|width\s*\*?|standard wide|wide|links?|standard (?:orange|blue|green|white|black)|dark mode|light mode|reader mode|reading mode)(?:\s+(?:small|standard|large|wide|narrow|orange|blue|green|white|black))*$/i;

const dropChromeRuns = (paragraphs: string[]): string[] => {
  const isLabel = (paragraph: string) => paragraph.length <= 30 && chromeLabel.test(paragraph);
  const kept: string[] = [];

  for (let index = 0; index < paragraphs.length; index++) {
    if (!isLabel(paragraphs[index])) {
      kept.push(paragraphs[index]);
      continue;
    }
    let runEnd = index;
    while (runEnd < paragraphs.length && isLabel(paragraphs[runEnd])) runEnd++;
    if (runEnd - index < 3) kept.push(...paragraphs.slice(index, runEnd));
    index = runEnd - 1;
  }

  return kept;
};

// Teaser feeds hand over a standfirst with its byline still attached as its own paragraph
// ("- by Parisa Khoshnami"). A byline is "by" plus a few capitalised names and nothing else,
// so prose that merely starts with "By Tuesday, ..." is left alone.
const bylineParagraph = /^(?:[-–—•*]\s*)?(?:by|words by|story by|written by|text by)\s+\p{Lu}[\p{L}'’.-]*(?:\s+(?:\p{Lu}[\p{L}'’.-]*|van|von|der|de|del|della|da|di|la|le|bin|al)){0,5}\.?$/iu;

// An image caption or credit outlives the picture it described: the feed keeps the line, the
// image itself is dropped, and the reader gets a stray paragraph that names no subject
// ("Painting: Cognitive Incline | Leroy David Nunery III - https://longview.gallery/…" or
// "A screenshot of the top of Amazon's homepage. Credit: Scharon Harding/Amazon"). The label
// alone is not enough — a short line is only debris when it also credits someone, links
// off-site or carries a caption's separator — so prose that merely opens with one of these
// words is left alone. Captions also lead with an article ("A screenshot of…", "This photo
// shows…") or sit in brackets, so those forms are recognised too.
const mediaCreditLabel = /^[\s([“"']*(?:(?:a|an|the|this|here(?:'s| is))\s+)?(?:painting|image|photo|photograph|picture|illustration|artwork|graphic|screenshot|caption|credit|video|film still|still|thumbnail|cover art|header image|featured image|figure|fig\.|drawing|cartoon|diagram)\b/i;
// A credit can arrive without a dash between it and the caption: "Credit: Name",
// "(Photo: Reuters)", a trailing "Name/Publication", or "via Name". The word forms are
// matched case-insensitively, but a name's capital has to stay a capital: an insensitive
// \p{Lu} also matches lowercase, which would swallow "Image: the new gallery opens Friday".
const mediaCreditWords = /https?:\/\/|\s[|·]\s|\s[-–—]\s|(?:^|[\s(])(?:(?:image|photo|picture|illustration|artwork|graphic|video|screenshot)\s+)?credit\s*:/i;
// The caption word itself may be capitalised ("Photo: Reuters" opens the line), so only the
// name after the colon is held to a capital letter.
const mediaCreditName = /^[\s([“"']*(?:(?:a|an|the|this)\s+)?[^:]{0,40}:\s*\p{Lu}|[Vv]ia\s+\p{Lu}|\/\p{Lu}[\p{L}'’.-]*(?:\s+\p{Lu}[\p{L}'’.-]*)*$/u;

// A gallery also prints the credit on a line of its own, with no caption in front of it
// ("Scharon Harding/Amazon"). Both sides have to read as names, so a line that merely holds
// a slash — "and/or", "candidates Smith/Jones" — is not touched.
const bareCreditLine = /^[-–—•*\s]*\p{Lu}[\p{L}'’.-]*(?:\s+\p{Lu}[\p{L}'’.-]*){0,3}\s*\/\s*\p{Lu}[\p{L}\p{N}'’&.-]*(?:\s+\p{Lu}[\p{L}\p{N}'’&.-]*){0,3}\.?$/u;

/** True for a caption or picture credit that lost the picture it belonged to. */
export const isMediaCreditParagraph = (paragraph: string): boolean => {
  const text = linkLabelsOnly(paragraph).trim();
  if (text.length <= 80 && bareCreditLine.test(text)) return true;
  return text.length <= 240 && mediaCreditLabel.test(text) &&
    (mediaCreditWords.test(text) || mediaCreditName.test(text));
};

// A player's own controls reach the clean text as paragraphs, because a player is not one of the
// tags the cleaner strips: Substack ships its podcast player's labels as "Playback speed",
// "Share post", "Share post at current time", "Share from 0:00" and a bare "0:00", and they land
// in the reader exactly where the player should be. None of them is prose, and each has to be the
// whole of a short paragraph, so a sentence that merely uses the words is left alone.
const playerChrome = /^(?:playback (?:speed|rate)|share post(?: at (?:current time|\d{1,2}:\d{2}(?::\d{2})?))?|share from \d{1,2}:\d{2}(?::\d{2})?|download (?:audio|video|episode|transcript)|(?:show|hide|view) transcript|\d{1,2}:\d{2}(?::\d{2})?)$/i;

/** True for a line that is one of a media player's controls rather than part of the article. */
export const isPlayerChrome = (paragraph: string): boolean =>
  paragraph.length <= 40 && playerChrome.test(paragraph.trim());

// A cleaner older than this build separated the digits of a large number ("74, 000", "1. 79"),
// and bodies saved by it still carry that damage. Only the shapes that bug produced are rejoined:
// a three-digit thousands group and a two-digit decimal. Anything else keeps its space, so a date
// ("On December 15, 2026") is two numbers and stays that way.
export const repairSplitDigits = (text: string): string =>
  text
    .replace(/(\d), (\d{3})(?!\d)/g, '$1,$2')
    .replace(/(\d)\. (\d{2})(?!\d)/g, '$1.$2');

// Some publishers print a quotation and the attribution that follows it as two paragraphs
// (“… more in the user,” / “said Jackson G. Lu, PhD, an associate professor…”), so the reader
// opened a new paragraph in the middle of a sentence. A paragraph that starts in lower case
// after one that never finished its sentence belongs to that sentence; a break after a comma
// or dash continues it even when the next word is a name. A colon is the exception: it
// introduces the block that follows, so that block keeps its own paragraph.
const sentenceClosers = /["'”’)\]]+$/;
const endsSentence = (paragraph: string): boolean => /[.!?…]$/.test(paragraph.replace(sentenceClosers, ''));
const endsOnContinuation = /[,;–—-]["'”’)\]]*$/;
const endsOnBlockBreak = /:["'”’)\]]*$/;
const startsLowerCase = /^[\p{Ll}]/u;

/** Rejoins a sentence that a publisher split across two paragraphs. */
export const joinContinuedParagraphs = (paragraphs: string[]): string[] => {
  const joined: string[] = [];
  for (const paragraph of paragraphs) {
    const previous = joined[joined.length - 1];
    // A picture, a table, a heading, a list item and a quote are whole blocks of their own, so
    // the sentence rule cannot reach across them: a heading does not end in a full stop, and an
    // item that merely starts in lower case is not the rest of the block above it.
    const continues = previous && !endsSentence(previous) &&
      !isWholeBlock(previous) && !isWholeBlock(paragraph) &&
      (endsOnContinuation.test(previous) ||
        (startsLowerCase.test(paragraph) && !endsOnBlockBreak.test(previous)));
    if (continues) {
      joined[joined.length - 1] = `${previous} ${paragraph}`;
      continue;
    }
    joined.push(paragraph);
  }
  return joined;
};

// Galleries arrive as a caption plus a credit for every image ("Just another day in a thrilling
// life of crime." / "Rockstar"), so the same short line lands in the body a dozen times and the
// reader shows a column of stray lines. A short line repeated word for word is furniture, not
// prose — a real sentence almost never appears twice in one article.
const REPEATED_LINE_MAX_CHARS = 120;

// A feed body often ends with the publication's own furniture: the author card ("Kyle Orland"
// over "Senior Gaming Editor") and a comment count. They are page chrome, not the article.
const authorRoleLine = /\b(?:editor(?:-in-chief)?|reporter|correspondent|columnist|writer|producer|critic)$/i;
const titleCapitalised = /^(?:[A-Z][\p{L}'’.-]*|of|the|and|for|in|at|de|van|von)(?:\s+(?:[A-Z][\p{L}'’.-]*|of|the|and|for|in|at|de|van|von))*$/u;
const nameLine = /^\p{Lu}[\p{L}'’.-]*(?:\s+\p{Lu}[\p{L}'’.-]*){1,3}$/u;
const commentCountLine = /^\d[\d,]*\s+comments?$/i;

export const dropBylineFurniture = (paragraphs: string[]): string[] => {
  const kept: string[] = [];
  for (const paragraph of paragraphs) {
    // A linked author name reads as just the name once the marker is set aside.
    const text = linkLabelsOnly(paragraph);
    if (text.length > 40) {
      kept.push(paragraph);
      continue;
    }
    if (commentCountLine.test(text)) continue;
    // Only a capitalised title line counts: "She is a writer" is prose, not a job title.
    if (authorRoleLine.test(text) && titleCapitalised.test(text) && !/[.!?]/.test(text)) {
      // The name above the title belongs to the same card.
      if (kept.length && nameLine.test(linkLabelsOnly(kept[kept.length - 1]))) kept.pop();
      continue;
    }
    kept.push(paragraph);
  }
  return kept;
};

// The last screenful of a long page is where a publisher puts everything that is not the
// article: the author's bio, a comment count, the comment thread's own controls, footnote
// backlinks. Only the end is trimmed, so a line that reads like this mid-piece is left alone.
const footnoteBacklink = /^(?:↩|↑|⤴|return|back|back to top|top)$/i;
const punctuationOnly = /^[#→↑↩*·•\-–—]+$/;
// A footnote's "return" link usually ends the footnote it belongs to, inside a real paragraph.
const trailingBacklink = /\s*\[(?:return|back|back to top|top|↩|↑|⤴)\](?:\([^)]*\))?\s*$/i;
const commentSummary = /^(?:(?:\d[\d,]*\s+)?(?:comments?|responses?|replies)(?:\s*\(\s*\d[\d,]*\s*\))?|comments?\s*\(\s*\d[\d,]*\s*\))$/i;
const commentPrompt = /^(?:(?:leave|add|post|write|read|view|show|join|start|reply to|respond to)\s+(?:a\s+|the\s+|your\s+|this\s+)?(?:\d+\s+)?(?:comments?|replies|reply|discussion|conversation|thread)|respond|reply)$/i;
const commentSort = /^sort by\b/i;
const threadControl = /^(?:\[?(?:hide|show)\s+repl(?:y|ies)\]?|continue (?:this )?(?:thread|discussion)\b.*)$/i;
const loadingLine = /^(?:like\s+)?loading…?\.?$/i;
// A feed that spills its own template leaves lines like `= startingDepth && model.depth`.
const templateDebris = /<[%]|%>|\{\{|\}\}|model\.[a-z_]|startingdepth|commentid|data-(?:user-vote|vote-count|vote-total|updoots|downboops)/i;
// The share/print/RSS row a publisher prints under the article.
const toolLink = /^(?:rss feed|print|email|e-mail|share|comments?|permalink|twitter|x|facebook|linkedin|mastodon|bluesky|whatsapp|reddit|subscribe)$/i;
// A related-reading block opens with a heading and then runs to the end of the page.
const relatedHeading = /^(?:more by\s+\p{Lu}[\p{L}'’.-]*(?:\s+\p{Lu}[\p{L}'’.-]*){0,3}|related(?: (?:stories|articles|posts|reading|content|coverage))?|read (?:next|more)|you (?:might|may) also like|recommended(?: for you)?)$/iu;

// A podcast page ends with its own player furniture: "Discussion about this video", the show's
// blurb, "Listen on Substack App / Apple Podcasts", "Appears in episode" and a list of recent
// episodes. Feeds carry the whole block, so the reader got a column of episode links where the
// piece ended. The names are specific enough that a real article almost never uses one as a
// heading, so the first of them closes the piece.
const podcastFurnitureHeading = /^(?:discussion about this (?:video|episode|podcast)|appears in episode|recent episodes)$/i;

// A newsletter post closes by selling itself: Substack prints the publication's name over an email
// box ("Subscribe to Richard Hanania's Newsletter"), the publication's own blurb under it, then the
// comment thread under "Discussion about this post". All of it sits inside the piece's container on
// the page, after the last paragraph, so the first of these headings is where the piece ends.
const newsletterFurnitureHeading = /^(?:subscribe to\b.{0,60}|ready for more\?|discussion about this post|give (?:a )?gift subscription|share this post)$/i;

// The site's own sidebar, which most publishers repeat under the piece: a previous-article
// arrow, a membership block, then sections of links under headings and dates. Each line on
// its own looks harmless, so the run is only cut when it holds a date or a "View All" link.
// A run of links with nothing between them: one card, or several cards printed on one line.
const isLinkRun = (paragraph: string): boolean =>
  paragraph.replace(/\[[^\]\n]*\]\([^)\n]*\)/g, ' ').replace(/[•*·←\s]/g, '').length === 0;
const sidebarHeading = /^\p{Lu}[\p{L}\p{N}\s&'’.\-]{0,39}$/u;
const dateLine = /^(?:(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December)\b[^\n]{0,30}\d{4}|\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})$/;
const sidebarAction = /^\[(?:view all|view more|log in|sign in|sign up|subscribe|see all)\]\([^)\n]*\)$/i;

// A paywalled piece stops early and spends the rest of the page selling the subscription; the
// marker is the pitch's opening line, so everything from there on is not the article.
const paywallLine = /^(?:already (?:a )?(?:paid )?(?:subscriber|subscribed)\?|keep reading (?:with|for)\b.*|(?:log|sign) in to (?:continue|keep) reading|subscribe to (?:continue|keep) reading|this (?:article|story|post|content) is (?:for|available to) (?:paid |premium )?(?:subscribers|members)|you(?:'ve| have) reached (?:your|the) (?:free )?(?:article )?limit\.?)$/i;
// A sign-in prompt on its own is not a paywall — plenty of sites print one above a full
// article — so the pitch only counts when the subscription offer follows it.
const pitchLine = /[$£€]\s?\d+(?:\.\d+)?\s*(?:\/|per)\s*(?:month|mo|year|yr|week|wk)\b|\bget access to\b|\bsubscriber-only\b|\bsubscribe now\b|\bstart your (?:free )?trial\b|\b(?:free|7-day|14-day|30-day) trial\b|\bbecome a (?:member|subscriber)\b/i;

// "Jacob is a copy editor at Ars Technica. He resides in Portland…" is a bio, not the last
// paragraph of the piece: a name, a newsroom job, and the publication or a personal detail.
const authorBioOpening = /^\p{Lu}[\p{L}'’.-]+(?:\s+\p{Lu}[\p{L}'’.-]+){0,2}\s+(?:is|was)\s+/u;
const authorBioRole = /\b(?:editor|reporter|correspondent|columnist|writer|producer|critic|journalist|contributor|anchor|host)\b/i;
const authorBioTrace = /@[\w.-]+\.\w+|https?:\/\/|can be reached|follow (?:him|her|them)|\b(?:he|she|they|his|her|their)\b/i;
const authorBioPublication = /\b(?:at|for|with)\s+\p{Lu}/u;

const sidebarActionLabel = /^(?:view all|view more|log in|sign in|sign up|subscribe|see all)$/i;
const watchOnPublication = /^(?:watch|listen|view|play|read|see)\s+(?:on|at|in|via)\s+\p{Lu}[\p{L}\s.&'’]{1,30}$/u;

// A stripped table can leave furniture links standing on their own
// ("| [20 Comments](https://…#comments)", "| [Share](https://…) | [Print](https://…)"),
// which then read as bare links in the middle of the piece. Only a paragraph that holds
// nothing but separators and furniture links counts, so prose that merely mentions comments
// or links elsewhere is left alone.
export const isStrayCommentLink = (paragraph: string): boolean => {
  const trimmed = paragraph.trim();
  if (!trimmed.includes('|') || !trimmed.includes('](')) return false;
  const withoutLinks = trimmed.replace(/\[[^\]\n]*\]\([^)\n]*\)/g, ' ');
  if (withoutLinks.replace(/[\s|•*·←\-–—[\]()]/g, '').length !== 0) return false;
  const labels = [...trimmed.matchAll(/\[([^\]\n]*)\]\([^)\n]*\)/g)]
    .map(match => match[1].trim())
    .filter(label => label.length > 0);
  if (!labels.length) return false;
  return labels.every(label =>
    label.length <= 40 && (
      commentSummary.test(label) || commentPrompt.test(label) || commentSort.test(label) ||
      threadControl.test(label) || toolLink.test(label) || footnoteBacklink.test(label) ||
      sidebarActionLabel.test(label) || watchOnPublication.test(label)));
};

const isAuthorBio = (paragraph: string): boolean => {
  const text = linkLabelsOnly(paragraph).trim();
  if (text.length > 600) return false;
  return authorBioOpening.test(text) && authorBioRole.test(text) &&
    (authorBioTrace.test(text) || authorBioPublication.test(text));
};

/** Trims the furniture a page prints after its last sentence. */
export const dropEndingFurniture = (paragraphs: string[]): string[] => {
  // A block's role marker is punctuation the page added, not part of the words being judged, so
  // a heading's name is still recognised by what it says.
  const wordsOf = (paragraph: string): string => linkLabelsOnly(blockMarker(paragraph)?.text ?? paragraph).trim();

  const kept = paragraphs
    .map(paragraph => paragraph.replace(trailingBacklink, '').trim())
    .filter(paragraph => {
      const text = wordsOf(paragraph);
      // A spinner or an unrendered template line is never prose, wherever it sits.
      if (!text || loadingLine.test(text) || templateDebris.test(paragraph)) return false;
      return !(text.length <= 40 && (footnoteBacklink.test(text) || punctuationOnly.test(text)));
    });

  const isFurniture = (paragraph: string): boolean => {
    const text = wordsOf(paragraph);
    return templateDebris.test(paragraph) ||
      commentSummary.test(text) || commentPrompt.test(text) || commentSort.test(text) ||
      threadControl.test(text) || loadingLine.test(text) || toolLink.test(text);
  };

  // A related-reading heading ends the article; only the last one counts, and only when it
  // sits in the back half, so a section heading mid-piece cannot swallow the rest.
  let end = kept.length;
  for (let index = kept.length - 1; index >= Math.floor(kept.length / 2); index--) {
    const text = wordsOf(kept[index]);
    if (text.length <= 80 && relatedHeading.test(text)) {
      end = index;
      break;
    }
  }

  // The podcast player's furniture opens partway through that block, so the first of its headings
  // is the cut: later ones ("Recent Episodes") sit after it and would leave the show's blurb
  // behind. Unlike a related-reading heading, this one is trusted anywhere in the piece, because
  // a podcast page prints its episode list under exactly one of these names.
  for (let index = 1; index < end; index++) {
    const text = wordsOf(kept[index]);
    if (text.length <= 60 && podcastFurnitureHeading.test(text)) {
      end = index;
      break;
    }
  }

  // The same rule for the newsletter's own closing block: its subscribe box and comment thread are
  // the site talking, and a page fetched to get the rest of a piece carries them. This one is only
  // trusted in the back half, so a piece that uses the words as a heading of its own is left whole.
  for (let index = Math.max(1, Math.floor(end / 2)); index < end; index++) {
    const text = wordsOf(kept[index]);
    if (text.length <= 80 && newsletterFurnitureHeading.test(text)) {
      end = index;
      break;
    }
  }

  const isSidebarLine = (paragraph: string): boolean => {
    const text = wordsOf(paragraph);
    return isLinkRun(paragraph) || sidebarAction.test(paragraph.trim()) ||
      dateLine.test(text) ||
      (text.length <= 40 && !/[.!?:;]$/.test(text) && sidebarHeading.test(text));
  };
  let sidebarStart = Math.min(end, kept.length);
  while (sidebarStart > 0 && isSidebarLine(kept[sidebarStart - 1])) sidebarStart--;
  const sidebarRun = kept.slice(sidebarStart, end);
  const sidebarIsNav = sidebarRun.length >= 3 &&
    sidebarRun.some(paragraph => sidebarAction.test(paragraph.trim()) || dateLine.test(wordsOf(paragraph)));
  if (sidebarIsNav) end = sidebarStart;

  const paywallIndex = kept.slice(0, end).findIndex(paragraph => paywallLine.test(wordsOf(paragraph)));
  if (paywallIndex > 0 && end - paywallIndex >= 2 &&
    pitchLine.test(kept.slice(paywallIndex, paywallIndex + 6).join(' '))) {
    end = paywallIndex;
  }

  for (let changed = true; changed && end > 0;) {
    changed = false;
    while (end > 0 && isFurniture(kept[end - 1])) {
      end--;
      changed = true;
    }
    if (end > 0 && isAuthorBio(kept[end - 1])) {
      end--;
      changed = true;
    }
  }
  return kept.slice(0, end);
};

export const dropRepeatedShortParagraphs = (paragraphs: string[]): string[] => {
  // An item repeated in a list is the list's doing, not a gallery's furniture, so items are
  // left out of the count in whatever form their marker takes.
  const isListItem = (paragraph: string): boolean => blockMarker(paragraph)?.role === 'list-item';
  const counts = new Map<string, number>();
  for (const paragraph of paragraphs) {
    if (paragraph.length > REPEATED_LINE_MAX_CHARS || isListItem(paragraph)) continue;
    const key = paragraph.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return paragraphs.filter(paragraph => {
    if (paragraph.length > REPEATED_LINE_MAX_CHARS || isListItem(paragraph)) return true;
    return (counts.get(paragraph.toLowerCase()) ?? 0) < 2;
  });
};

// A link is a citation, so its address has to survive the trip through plain text: the cleaner
// writes it as [label](url), the reader renders that as a real link, and read-aloud still says
// only the label.
const ANCHOR_TAG = /<[^>]+>/g;

// ---- Pictures ---------------------------------------------------------------
// A picture the feed or the page carries is shown where the publisher put it. The body is plain
// text, so the tag becomes an image marker; only an http(s) address is kept, because the reader
// must not load anything else.
const IMAGE_ATTR = (name: string) => new RegExp(`(?:^|\\s)${name}\\s*=\\s*["']([^"']+)["']`, 'i');

const imageAttribute = (tag: string, name: string): string =>
  decodeEntities(tag.match(IMAGE_ATTR(name))?.[1] ?? '').trim();

// A spacer, a tracker, an icon or a logo is not a picture the piece is arguing with.
const pictureDebris = /(?:feedburner|doubleclick|scorecardresearch|tracking|tracker|spacer|pixel|1x1|blank\.(?:gif|png)|transparent\.(?:gif|png))/i;

const pictureIsTiny = (tag: string): boolean => {
  const width = Number(imageAttribute(tag, 'width'));
  const height = Number(imageAttribute(tag, 'height'));
  return (Number.isFinite(width) && width > 0 && width < 64) ||
    (Number.isFinite(height) && height > 0 && height < 64);
};

/** A picture tag as a Markdown image marker, or nothing when it is not a picture to show. */
export const imageMarkdownFromTag = (tag: string): string => {
  if (/\baria-hidden\s*=\s*["']true["']/i.test(tag)) return '';
  // A lazy-loaded picture keeps its real address in a data attribute and a placeholder in src.
  const source = ['data-src', 'data-lazy-src', 'data-original', 'src']
    .map(name => imageAttribute(tag, name))
    .find(value => /^https?:\/\//i.test(value)) ?? '';
  if (!source || pictureDebris.test(source) || pictureIsTiny(tag)) return '';
  const url = source.replace(/\(/g, '%28').replace(/\)/g, '%29');
  const alt = imageAttribute(tag, 'alt')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[[\]|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `![${alt}](${url})`;
};

// ---- Tables -----------------------------------------------------------------
// A table reaches the reader as a row of cells, not a run of words. A header row keeps its
// `<th>` cells and gains the separator line that marks it; every other row is a body row.
const TABLE_ROW = /<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi;
const TABLE_CELL = /<t([hd])\b[^>]*>([\s\S]*?)<\/t\1\s*>/gi;

// A cell's own markup is not part of the value, and a pipe inside it would end the column.
const tableCellText = (cell: string): string => decodeEntities(cell)
  .replace(/<br\s*\/?>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\|/g, '\\|')
  .replace(/\s+/g, ' ')
  .trim();

const tableRow = (row: string): { header: boolean; cells: string[] } => {
  const cells = [...row.matchAll(TABLE_CELL)].map(match => ({
    header: match[1].toLowerCase() === 'h',
    text: tableCellText(match[2]),
  }));
  return {
    header: cells.length > 0 && cells.every(cell => cell.header),
    cells: cells.map(cell => cell.text),
  };
};

const markdownTable = (table: string): string => {
  const rows = [...table.matchAll(TABLE_ROW)]
    .map(match => tableRow(match[1]))
    .filter(row => row.cells.some(cell => cell));
  // A one-row table is a line of words, not a grid; it reads better as prose.
  if (rows.length < 2) return rows.length ? rows[0].cells.join(' ') : ' ';
  const columns = Math.max(...rows.map(row => row.cells.length));
  const line = (cells: string[]) =>
    `| ${Array.from({ length: columns }, (_, index) => cells[index] ?? '').join(' | ')} |`;
  const lines = [line(rows[0].cells)];
  if (rows[0].header) lines.push(`| ${Array.from({ length: columns }, () => '---').join(' | ')} |`);
  for (const row of rows.slice(1)) lines.push(line(row.cells));
  return `\n\n${lines.join('\n')}\n\n`;
};

const markdownLinkFromAnchor = (href: string, label: string, baseUrl: string): string => {
  // An anchor that wraps a picture is the picture: the link around it is a click-through
  // address, and what the reader needs is the image itself.
  const picture = label.match(/!\[[^\]]*\]\(https?:\/\/[^)\s]+\)/);
  if (picture) return picture[0];
  const text = decodeEntities(label)
    .replace(ANCHOR_TAG, ' ')
    .replace(/[[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  let url = decodeEntities(href).replace(/[\s\u0000-\u001f]+/g, '');
  try {
    if (baseUrl) url = new URL(url, baseUrl).toString();
  } catch {
    // A relative address with no usable base cannot be followed; its words still can be read.
  }
  // Only http(s) is followable, so javascript:, data: and mailto: links keep just their words.
  if (!/^https?:\/\//i.test(url)) return text;
  // An anchor with no words was wrapping an image; the image is gone, so nothing is left to read.
  if (!text) return '';
  // An anchor that only wraps a picture file is the same picture in another form.
  if (/^https?:\/\//i.test(text) && /\.(?:avif|gif|jpe?g|png|svg|webp)(?:[?#]|$)/i.test(text)) return '';
  // Brackets close the link in the marker, so parentheses in the address are percent-encoded.
  url = url.replace(/\(/g, '%28').replace(/\)/g, '%29');
  // An anchor whose own text is the address needs no brackets: bare URLs are linked anyway.
  if (/^https?:\/\//i.test(text)) return text;
  return `[${text}](${url})`;
};

// A stored body and a freshly cleaned page are the same shape: blank-line blocks of plain text
// carrying the cleaner's markers. Turning that into the paragraphs the reader shows — and the
// voice speaks — is one pass, so it lives here beside the rules it applies and the page cleaner
// ends with it rather than keeping a second copy.
export function paragraphsFromText(text: string): string[] {
  if (!text) return [];
  const paragraphs = text
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    // Only a word that has run into the next one is repaired here. The old rule also fired
    // inside decimals, thousands separators and dotted abbreviations ("1.79", "74,000",
    // "U.S.", "e.g."), which then reached the reader — and the read-aloud voice — in
    // pieces, because a stray full stop reads as the end of a sentence.
    .replace(/([a-z])([,;:])(?=[A-Za-z])/g, '$1$2 ')
    .replace(/([a-z])([.!?])(?=[A-Z][a-z])/g, '$1$2 ')
    .replace(/\n{3,}/g, '\n\n')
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
        // Inline tags were stripped to spaces, which leaves "“ defund the police ”"
        .replace(/([“‘(])\s+/g, '$1')
        .replace(/\s+([”’)])/g, '$1')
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
      // The heading over a newsletter's email box names the publication it is selling, and the
      // ending cut below hangs on it, so it survives this pass and leaves with the rest of the tail.
      if (words.length <= 80 && /^subscribe to\b/i.test(words)) return true;
      return !(words.length < 180 && /^(click here|subscribe|give (?:a )?gift subscription|sign up|follow me|read more|read on|learn more|share this|advertisement)\b/i.test(words));
    })
    // "* Subscribers only" and its siblings are paywall footnotes, not article text. The footnote's
    // own offer ("Learn more") is glued to the line when it came from the page rather than a feed,
    // so a trailing offer does not make the line part of the piece.
    .filter(paragraph => !/^\*?\s*(?:subscribers?|members?)\s*only\.?(?:\s+learn more)?$/i.test(linkLabelsOnly(paragraph)))
    .filter(paragraph => {
      const words = linkLabelsOnly(paragraph);
      return !(words.length <= 60 && bylineParagraph.test(words));
    })
    .filter(paragraph => !isMediaCreditParagraph(paragraph))
    // "[return]" and its siblings are footnote machinery, not prose.
    .filter(paragraph => !/^\[[^\]\n]{0,80}\]$/.test(paragraph))
    // "Watch on Aeon" is the player's call to action, left behind when the video is dropped.
    .filter(paragraph => !/^(?:[Ww]atch|[Ll]isten|[Vv]iew|[Pp]lay|[Rr]ead|[Ss]ee)\s+(?:on|at|in|via)\s+[\p{Lu}][\p{L}\s.&’']{1,30}$/u.test(paragraph))
    // The player's own controls are the player's, not the article's.
    .filter(paragraph => !isPlayerChrome(linkLabelsOnly(paragraph).trim()))
    // A caption that is nothing but a hashtag ("#nofilter") is image furniture.
    .filter(paragraph => !/^#[\p{L}\d_]{2,30}$/u.test(paragraph))
    .filter(paragraph => !/^the post .+ appeared first on /i.test(linkLabelsOnly(paragraph)))
    // A stripped table cell leaves "| [20 Comments](https://…)": a bare link, not prose.
    .filter(paragraph => !isStrayCommentLink(paragraph))
    // A picture that sits inside a sentence has no place on the page; only one that stands in
    // its own paragraph is drawn, so an inline marker is dropped with its words kept.
    .map(paragraph => (isImageBlock(paragraph)
      ? paragraph
      : paragraph.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\s{2,}/g, ' ').trim()))
    .filter(paragraph => paragraph.length > 0);

  const cleaned = joinContinuedParagraphs(dropEndingFurniture(dropBylineFurniture(dropRepeatedShortParagraphs(dropChromeRuns(paragraphs)))));
  // Identical image URLs are one picture even if the feed repeats them with a different caption.
  const seenImages = new Set<string>();
  return cleaned.filter(paragraph => {
    if (!isImageBlock(paragraph)) return true;
    const url = paragraph.trim().match(/^!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)$/)?.[1];
    if (!url) return true;
    if (seenImages.has(url)) return false;
    seenImages.add(url);
    return true;
  });
}

// Paragraph-shaped plain text for the reader: real paragraphs, no stray lines,
// no promo/repeated boilerplate, no unicode debris.
export const htmlToReadableText = (html: string, baseUrl = ''): string => {
  if (!html) return '';

  const stripMarkup = (input: string): string =>
    input
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<figcaption[\s\S]*?<\/figcaption>/gi, '')
      .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
      // A table is a grid in the piece, not a run of words, so its rows are kept as rows. The
      // pictures inside figures are kept too; only the captions around them go.
      .replace(/<table\b[^>]*>([\s\S]*?)<\/table\s*>/gi, (_match, table: string) => markdownTable(table))
      .replace(/<img\b[^>]*>/gi, (tag: string) => imageMarkdownFromTag(tag))
      .replace(/<figure\b[^>]*>/gi, '\n\n')
      .replace(/<\/figure\s*>/gi, '\n\n')
      // A heading, a list item and a quotation are roles, so they keep their role in the stored
      // body as the marker the reader draws again. The piece's own h1 is the page's title and
      // the reader already prints it, so only h2 and below become headings in the body. An
      // ordered item keeps its number, so the reader can draw the list in its own order.
      .replace(/<h([2-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi, (_match, level: string, content: string) =>
        `\n\n${Number(level) >= 3 ? '###' : '##'} ${content.trim()}\n\n`)
      .replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote\s*>/gi, (_match, content: string) =>
        `\n\n> ${content.replace(/<\/?p\b[^>]*>/gi, ' ').replace(/<br\s*\/?>/gi, ' ').replace(/\s+/g, ' ').trim()}\n\n`)
      .replace(/<ol\b[^>]*>([\s\S]*?)<\/ol\s*>/gi, (_match, content: string) => {
        let position = 0;
        return `\n\n${content.replace(/<li\b[^>]*>([\s\S]*?)<\/li\s*>/gi, (_item, text: string) =>
          `${(position += 1)}. ${text.trim()}\n\n`)}`;
      })
      .replace(/<li\b[^>]*>([\s\S]*?)<\/li\s*>/gi, (_match, content: string) => `\n\n- ${content.trim()}\n\n`)
      // Keep the address behind a link, not only its words.
      .replace(/<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a\s*>/gi, (_match, href: string, label: string) =>
        markdownLinkFromAnchor(href, label, baseUrl))
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|blockquote|section|article)>/gi, '\n\n')
      .replace(/<[^>]+>/g, ' ');

  // The second pass matters most here: without it the body reaches the reader as one long
  // paragraph of visible tags instead of prose with real paragraph breaks.
  const decoded = stripMarkup(decodeEntities(stripMarkup(html)));

  return paragraphsFromText(decoded).join('\n\n');
};

// A teaser feed glues its standfirst, the writer and the publication's own call to action into
// one card summary ("… - by Tom Wooldridge" followed by a "Read on Aeon" link), so every story
// from that publication ends the same way. The body cleaner already drops those lines, so the
// summary gets the same treatment: a card is not the place for a byline.
// The verb keeps its own case rule ("Read on Aeon" opens the link) while the publication's
// capital stays required: an insensitive \p{Lu} would also accept lowercase words.
const summaryCta = /\s*(?:[Ww]atch|[Rr]ead|[Ll]isten|[Vv]iew|[Ss]ee|[Pp]lay)\s+on\s+\p{Lu}[\p{L}'’&.\-]*\s*$/u;
// A byline can arrive on its own, with no link after it, so the name is held to capitals:
// "– by design" is prose, "– by Aeon Video" is a credit.
const summaryByline = /\s*[-–—|·]\s*(?:by|words by|story by)\s+\p{Lu}[\p{L}'’.-]*(?:\s+(?:\p{Lu}[\p{L}'’.-]*|van|von|der|de|del|della|da|di|la|le|bin|al)){0,5}\.?$/u;

/** Trims the byline and call to action a teaser feed glues onto a card summary. */
export const trimSummaryFurniture = (summary: string): string => {
  if (!summary) return '';
  const text = summary
    .replace(summaryCta, '')
    .replace(summaryByline, '')
    .trim();
  return text || summary;
};

// ---- Dense paragraphs --------------------------------------------------------
// Some publishers put a whole section in a single <p>, which reaches the reader as one wall of
// text. The reader shows that as a few shorter paragraphs instead, but only at a real sentence
// end: a full stop after an abbreviation, inside quoted speech or in a decimal is not one.

const SENTENCE_ABBREVIATIONS = new Set([
  'mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'mt', 'ft', 'vs', 'etc', 'al', 'fig', 'figs',
  'no', 'nos', 'vol', 'vols', 'pp', 'ch', 'sec', 'cf', 'approx', 'ca', 'inc', 'ltd', 'co', 'corp',
  'dept', 'univ', 'gen', 'col', 'lt', 'sgt', 'capt', 'rev', 'hon', 'pres', 'gov', 'sen', 'rep',
  'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sept', 'sep', 'oct', 'nov', 'dec',
  'mon', 'tue', 'tues', 'wed', 'thu', 'thur', 'fri', 'sat', 'sun',
  'am', 'pm', 'ad', 'bc', 'bce', 'ce', 'esq', 'messrs', 'mme', 'mlle', 'trans', 'eds', 'repr',
]);

// Dotted forms are matched as written, so "U.S." cannot be confused with the word "us".
const DOTTED_ABBREVIATIONS = new Set([
  'u.s', 'u.k', 'e.u', 'u.n', 'd.c', 'a.m', 'p.m', 'ph.d', 'm.d', 'e.g', 'i.e', 'b.a', 'm.a',
  'b.sc', 'm.sc', 'a.d', 'op.cit',
]);

// A candidate end of sentence: punctuation, any closing quotes or brackets, then the whitespace
// that settles where the next sentence would begin.
const SENTENCE_END = /[.!?]+["'”’)\]]*\s+/g;
// Only a capital, a digit, a quote or an opening bracket can start the next sentence; anything
// else ("e.g. this") means the full stop was not a sentence end.
const STARTS_SENTENCE = /[\p{Lu}\p{N}"“'‘(\[]/u;

const isAbbreviatedStop = (textBeforeStop: string): boolean => {
  const token = /([^\s"'“”‘’()\[\]]+)$/.exec(textBeforeStop)?.[1] ?? '';
  if (!token) return false;
  // A lone letter is an initial ("J. K. Rowling"), never a sentence end.
  if ([...token].length === 1) return true;
  const lower = token.toLowerCase();
  return lower.includes('.') ? DOTTED_ABBREVIATIONS.has(lower) : SENTENCE_ABBREVIATIONS.has(lower);
};

// Straight quotes alternate; curly quotes know which side they are. A lone apostrophe is skipped
// so "don’t" does not look like the start of a quotation.
const quoteDepth = (text: string): number => {
  let depth = 0;
  for (const character of text) {
    if (character === '"') depth = depth === 0 ? 1 : 0;
    else if (character === '“') depth += 1;
    else if (character === '”' && depth > 0) depth -= 1;
  }
  return depth;
};

/** Splits prose at real sentence ends, leaving abbreviations, quotes and decimals intact. */
export function splitSentences(text: string): string[] {
  if (!text) return [];
  const sentences: string[] = [];
  let start = 0;
  SENTENCE_END.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = SENTENCE_END.exec(text)) !== null) {
    const punctuation = match[0].replace(/[\s"'”’)\]]+$/, '');
    // "..." and "…" trail off rather than end a sentence.
    if (/\.{2,}|…/.test(punctuation)) continue;

    const nextIndex = match.index + match[0].length;
    const next = text[nextIndex];
    if (!next || !STARTS_SENTENCE.test(next)) continue;
    if (punctuation.endsWith('.') && isAbbreviatedStop(text.slice(0, match.index))) continue;
    // Closing quotes count, so '"Go home." She left.' still splits after the spoken sentence.
    if (quoteDepth(text.slice(0, nextIndex)) !== 0) continue;

    const sentence = text.slice(start, nextIndex).trim();
    if (sentence) sentences.push(sentence);
    start = nextIndex;
  }

  const rest = text.slice(start).trim();
  if (rest) sentences.push(rest);
  return sentences;
}

const DENSE_PARAGRAPH_SENTENCE_LIMIT = 6;
// A paragraph this short is already a few lines on a phone, however many sentences it holds;
// cutting it would make two stubs rather than short paragraphs.
const DENSE_MIN_PARAGRAPH_CHARS = 400;
// A piece smaller than this reads as a leftover line, so it is merged into a neighbour instead.
const DENSE_MIN_PIECE_CHARS = 150;

/** Folds any stub piece into its shortest neighbour until every piece is a real paragraph. */
const mergeStubPieces = (pieces: string[], minChars: number): string[] => {
  const merged = [...pieces];
  let stub = merged.findIndex(piece => piece.length < minChars);

  while (stub !== -1 && merged.length > 1) {
    // Join the shorter neighbour, so the remaining pieces stay as even as the text allows.
    const takePrevious = stub === merged.length - 1
      || (stub > 0 && merged[stub - 1].length <= merged[stub + 1].length);
    const neighbour = takePrevious ? stub - 1 : stub + 1;
    const first = Math.min(stub, neighbour);
    merged.splice(first, 2, `${merged[first]} ${merged[first + 1]}`);
    stub = merged.findIndex(piece => piece.length < minChars);
  }

  return merged;
};

/**
 * Breaks a dense paragraph into shorter ones, or returns it untouched when it is already short.
 * Sentences are spread evenly over the fewest paragraphs that fit the limit, so eight sentences
 * become 4 + 4 rather than one long block and one short one. A piece that would come out as a
 * stub is merged back, and a paragraph too short to divide well is left alone. The words are
 * never changed, and a boundary is only ever a sentence end, so quotations stay whole.
 */
export function splitDenseParagraph(
  paragraph: string,
  sentenceLimit = DENSE_PARAGRAPH_SENTENCE_LIMIT,
): string[] {
  if (paragraph.length < DENSE_MIN_PARAGRAPH_CHARS) return [paragraph];

  const sentences = splitSentences(paragraph);
  if (sentences.length <= sentenceLimit) return [paragraph];

  const paragraphCount = Math.ceil(sentences.length / sentenceLimit);
  const base = Math.floor(sentences.length / paragraphCount);
  const extra = sentences.length % paragraphCount;

  const chunks: string[] = [];
  let cursor = 0;
  for (let index = 0; index < paragraphCount; index++) {
    const size = base + (index < extra ? 1 : 0);
    chunks.push(sentences.slice(cursor, cursor + size).join(' '));
    cursor += size;
  }

  const balanced = mergeStubPieces(chunks, DENSE_MIN_PIECE_CHARS);
  return balanced.length > 1 ? balanced : [paragraph];
}

// The cleaner that shapes a stored body has grown: it learned to keep a link's address, then the
// pictures and tables a piece publishes, then the headings, list items and quotations. Each of
// those is a version of it, and a body written by an older one is worth reading again once.
// Teaching the cleaner to keep something new is a matter of bumping this number.
export const ARTICLE_BODY_CLEANER_VERSION = 3;

// A body without that version was written before it existed. Those saves carry a pair of flags
// per cleaner instead, and a body holding every feature so far is as complete as the version
// that followed them, so it is never read again.
const legacyBodyIsCurrent = (item: {
  linksCleaned?: boolean;
  linkRefreshAt?: number;
  mediaCleaned?: boolean;
  mediaRefreshAt?: number;
  blocksCleaned?: boolean;
  blocksRefreshAt?: number;
}): boolean =>
  Boolean(item.linksCleaned || item.linkRefreshAt)
  && Boolean(item.mediaCleaned || item.mediaRefreshAt)
  && Boolean(item.blocksCleaned || item.blocksRefreshAt);

const cleanerVersion = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

/** True when a stored body predates the cleaner, or the page it came from was never read again. */
export function articleNeedsBodyRefresh(item: {
  url?: string;
  // The version that wrote the stored body, and the version already asked for when the page gave
  // nothing fuller — so a piece that genuinely holds no links, pictures or divisions of its own is
  // not fetched on every open.
  bodyCleanerVersion?: number;
  bodyCleanerAskedVersion?: number;
  linksCleaned?: boolean;
  linkRefreshAt?: number;
  mediaCleaned?: boolean;
  mediaRefreshAt?: number;
  blocksCleaned?: boolean;
  blocksRefreshAt?: number;
}): boolean {
  if (!item.url) return false;
  if (cleanerVersion(item.bodyCleanerAskedVersion) >= ARTICLE_BODY_CLEANER_VERSION) return false;
  if (cleanerVersion(item.bodyCleanerVersion) >= ARTICLE_BODY_CLEANER_VERSION) return false;
  return !legacyBodyIsCurrent(item);
}

// A feed can carry only the opening of a piece: a short body, a sentence that runs out with an
// ellipsis, or a "Read more" line where the rest should be. The reader then looks as if it cut
// the story off mid-thought, so such a piece earns one page read when it is opened.
// The marker is often a link in the feed's markup ("[Read full article](https://…)"), or a plain
// "Read the full story at https://…" sentence. In both forms the address belongs to the marker,
// not to the article; treating it as the end of the piece leaves the reader with the teaser.
const TEASER_TAIL = /(?:\.{3}|…|\[\s*…\s*\]|(?:\[\s*)?(?:read more|continue reading|read (?:the )?(?:full|complete) (?:article|story|post|piece))(?:\s+at\s*:?\s*https?:\/\/\S+)?\s*\]?(?:\([^)]*\))?)$/i;
const TEASER_MIN_CHARS = 700;

export function articleLooksIncomplete(item: { url?: string; fullText?: string }): boolean {
  if (!item?.url) return false;
  const text = (item.fullText || '').trim();
  if (!text) return true;
  if (/read the complete article directly at:/i.test(text)) return true;
  return text.length < TEASER_MIN_CHARS || TEASER_TAIL.test(text.slice(-200).trim());
}
