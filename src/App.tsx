import { retryTransientStatus } from '../lib/serviceStatus';

import React, { useState, useEffect } from 'react';
import { 
  Bookmark, Rss, RefreshCw, Check, CheckCheck, Plus, Trash2, 
  Download, Upload, Sliders, ExternalLink, ArrowLeft, Sparkles,
  AlertCircle, Info, CircleCheck, TriangleAlert, X, Home, Library,
  ThumbsUp, ThumbsDown, Search, Globe, Volume2, Play, Pause, Square, Headphones,
  RotateCcw, BarChart3, ArrowRight, ChevronDown, Activity, LoaderCircle, CalendarDays,
  HardDrive, Tags, GraduationCap, ScanLine, Settings
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { focusableWithin, trapTabKey } from './overlayFocus';
import { CuratorMark } from './components/CuratorLogo';
import { WeeklyReviewModal, WeeklyReadingItem } from './components/WeeklyReviewModal';
import { InterestsEditor } from './components/InterestsEditor';
import { ProviderTestButton } from './components/ProviderTestButton';
import { ModelField } from './components/ModelField';
import { FeedbackActions } from './components/FeedbackActions';
import { DigestEmptyState } from './components/DigestEmptyState';
import { SettingsSection } from './components/SettingsSection';
import { SourceDescription } from './components/SourceDescription';
import { SourceFeedLink } from './components/SourceFeedLink';
import { ReaderVideo } from './components/ReaderVideo';
import { NewBuildPrompt } from './components/NewBuildPrompt';
import { BuildIdentity } from './components/BuildIdentity';
import { readVideoEmbed, type VideoEmbed } from '../lib/videoEmbed';
import { loadInterests, saveInterests, emptyInterests, suggestionsFromFolders, TAXONOMY_NOTE, type InterestSet } from './interests';
import { clearAppData, safeGetItem, safeSetItem, safeSetJson, subscribeToStorageFailures, downloadAppData, readAppData, type StorageFailure } from './storage';
import { useAutoBackup, exportBackupToFolder, canExportToFolder } from './useAutoBackup';
import { readBackupFile, restorePlan } from '../lib/backup';
import { migrateStoredMarkdown } from '../lib/markdownMigration';
import { migrateStoryIds } from '../lib/storyIdMigration';
import { editionDayLabel, editionMinutes as editionMinutesFor, readEditions, recordEdition, type Edition } from '../lib/editions';
import { hasNewerThan, msUntilNextLocalMidnight, publishDateLabel, todaysEntries } from '../lib/feedFreshness';
import { isDegenerateDescription } from '../lib/sourceMetadata';
import { formatBytes, measureStorage, pruneArticleBodies, pruneReadingStats, type StorageReport } from '../lib/storageHealth';
import { activeSources, applyFeedFailures, matchFailedSource, resumeFeed } from '../lib/sourceRetirement';
import {
  REFRESH_ALL_TRANSPORT_TOAST,
  SINGLE_REFRESH_FAILED_TOAST,
  SINGLE_SOURCE_NETWORK_REASON,
  buildFeedStreamRequest,
  buildRefreshAllRequest,
  buildSingleFeedRequest,
  findRefreshRow,
  postFeedStream,
  readFeedStreamArticles,
  readRefreshAllOutcome,
  readSingleSourceOutcome,
  refreshAllSourceUpdate,
  refreshAllToast,
} from '../lib/feedStreamRequest';
import {
  CALIBRATION_UNREACHABLE,
  buildCalibrationRequest,
  postCalibration,
  readCalibrationOutcome,
} from '../lib/calibrationRequest';
import {
  EMPTY_DIGEST_TOAST,
  buildDigestRequest,
  digestOutcome,
  digestTransportFailure,
  postDigest,
  readReadingStats,
  readShownHistory,
  shownHistoryAfter,
} from '../lib/curationRequest';
import { DEFAULT_FEEDS } from './defaultFeeds';
import { explainFeedFailure } from '../lib/feedHealth';
import { dedupeSources, normalizeFeedUrl } from '../lib/sourceDedupe';
import { ensureHttpProtocol } from '../lib/feedDiscovery';
import {
  SPEECH_VOICE_AUTO,
  SPEECH_VOICE_JAMIE_DEFAULT,
  normaliseForSpeech,
  resolveSpeechVoice,
  speechVoiceChoices,
  splitIntoSentences,
} from '../lib/speech';
import { KOKORO_DEFAULT_VOICE_ID, detectKokoroDevice, findKokoroVoice, type KokoroDevice } from '../lib/kokoroVoices';
import { PIPER_DEFAULT_VOICE_ID, findPiperVoice } from '../lib/piperVoices';
import {
  SPEECH_ENGINE_STORAGE_KEY,
  SPEECH_KOKORO_VOICE_STORAGE_KEY,
  SPEECH_PIPER_VOICE_STORAGE_KEY,
  SPEECH_POSITION_STORAGE_KEY,
  SPEECH_RATE_DEFAULT,
  SPEECH_RATE_MAX,
  SPEECH_RATE_MIN,
  carrySpeechFallback,
  forgetSpeechPosition,
  kokoroStatusLabel,
  readSpeechPositions,
  rememberSpeechPosition,
  nextUnreadPieces,
  resumeSpeechIndex,
  type SpeechEngine,
  type SpeechPositions,
  type VoiceDownloadState,
} from '../lib/readAloud';
import { downloadPiperVoice, piperSupported, removePiperVoice, storedPiperVoices, synthesizePiper } from './lib/piper';
import { prepareKokoro, removeKokoro, synthesizeKokoro } from './lib/kokoro';
import {
  pauseSpeechAudio,
  playSpeechAudio,
  prefetchSpeechAudio,
  primeSpeechAudio,
  resumeSpeechAudio,
  stopSpeechAudio,
  takePrefetchedSpeechAudio,
  trimSpeechSilence,
} from './lib/speechAudio';
import { ARTICLE_BODY_BATCH, readArticleBodies } from './lib/articleBodies';
import { registerListeningCommands, setListeningPiece, type ListeningCommands } from './lib/mediaSession';
import { ReadAloudSettings } from './components/ReadAloudSettings';
import { ARTICLE_BODY_CLEANER_VERSION, articleLooksIncomplete, articleNeedsBodyRefresh, blockMarker, decodeEntities, dropBylineFurniture, dropEndingFurniture, dropRepeatedShortParagraphs, isImageBlock, isMediaCreditParagraph, isPlayerChrome, isStrayCommentLink, isTableBlock, isWholeBlock, joinContinuedParagraphs, linkLabelsOnly, distinctLeadOpening, repairSplitDigits, stripMarkdownBlocks, stripMarkdownEmphasis, stripMarkdownSyntax, splitDenseParagraph, trimSummaryFurniture } from '../lib/markup';

// One-click provider addresses: the popular OpenAI-compatible services, so a working setup
// starts with a name and a key rather than a copied URL and a guessed model ID.
interface ProviderPreset {
  name: string;
  url: string;
  model: string;
}

const CHAT_PROVIDER_PRESETS: ProviderPreset[] = [
  { name: 'OpenAI', url: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { name: 'DeepSeek', url: 'https://api.deepseek.com', model: 'deepseek-flash' },
  { name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
  { name: 'Groq', url: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b' },
  { name: 'Mistral', url: 'https://api.mistral.ai/v1', model: 'mistral-small-latest' },
];

// Matching needs a provider that serves embeddings; DeepSeek and Groq do not, so a preset
// for them there would only ever fail the test.
const MATCHING_PROVIDER_PRESETS: ProviderPreset[] = [
  { name: 'OpenAI', url: 'https://api.openai.com/v1', model: 'text-embedding-3-small' },
  { name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', model: 'openai/text-embedding-3-small' },
  { name: 'Mistral', url: 'https://api.mistral.ai/v1', model: 'mistral-embed' },
];

// A model still sitting at one preset's default follows the next preset picked; a model the
// reader typed themselves is never overwritten.
const PRESET_DEFAULT_MODELS = new Set(
  [...CHAT_PROVIDER_PRESETS, ...MATCHING_PROVIDER_PRESETS].map(preset => preset.model),
);

function PresetChips({
  presets,
  value,
  label,
  onPick,
}: {
  presets: ProviderPreset[];
  value: string;
  label: string;
  onPick: (preset: ProviderPreset) => void;
}) {
  const current = value.trim().replace(/\/+$/, '');
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {presets.map(preset => {
        const selected = current === preset.url;
        return (
          <button
            key={preset.name}
            type="button"
            aria-pressed={selected}
            onClick={() => onPick(preset)}
            className={`px-2.5 py-1 text-xs rounded-lg border transition ${
              selected
                ? 'border-[#1c1a17] bg-[#1c1a17]/10 text-[#1c1a17] font-semibold'
                : 'border-[#c9bc9f] bg-transparent text-[#3f3a33] hover:border-[#1c1a17] hover:text-[#1c1a17]'
            }`}
          >
            {preset.name}
          </button>
        );
      })}
    </div>
  );
}

interface DiscoveredSource {
  title: string;
  siteUrl: string;
  folder: string;
  summary: string;
  rssStatus: 'native' | 'generatable' | 'blocked' | 'unavailable' | 'unreachable';
  canGenerateRss: boolean;
  feedUrl: string | null;
  feedFormat: string | null;
  sampleTitles: string[];
  investigationNote: string;
}

interface DigestItem {
  id: string;
  title: string;
  source: string;
  // The writer the feed credited; absent when the feed named nobody, and the reader then
  // credits the publication alone.
  author?: string;
  folder: string;
  categories?: string[];
  readTime: string;
  why: string;
  summary: string;
  url: string;
  fullText: string;
  isOutOfBubble: boolean;
  bannerImage?: string;
  // A video the feed or the piece's own page carried, played inside the reader instead of
  // sending the reader out to the publisher to watch it.
  video?: VideoEmbed;
  avatar?: string;
  publishedAt?: string;
  // The same moment in milliseconds, so today is decided on the reader's clock, not on the label.
  publishedAtMs?: number;
  quote?: string;
  // The publication's own blurb, carried on the articles a feed returns
  sourceDescription?: string;
  // The version of the cleaner that wrote the stored body. A body from an older cleaner is missing
  // something the reader now draws — a link's address, a picture, a heading — so opening the piece
  // fetches the page once and rewrites the copy; `bodyCleanerAskedVersion` keeps a page that gave
  // nothing fuller for from being fetched on every open.
  bodyCleanerVersion?: number;
  bodyCleanerAskedVersion?: number;
  // The feed itself ended by offering the rest of the piece ("Read more", "Read full article").
  // The cleaner drops that line, so the excerpt alone can look whole; the flag keeps the fact
  // that the publisher said there is more, and the reader fetches the rest once when it opens.
  teaser?: boolean;
  // The page was read and gave up no article: none on it at all, a paywalled preview, or nothing
  // fuller than the feed's excerpt. The card stops offering a reader view then, and the way to the
  // piece is the publisher's own link.
  articleUnavailable?: boolean;
  // A saved piece from before the reader credited writers asks the server for its byline once;
  // the stamp keeps a page that names nobody from being asked again on every launch.
  authorCheckedAt?: number;
}

interface SourceItem {
  id: string;
  title: string;
  feedUrl: string;
  folder: string;
  categories: string[];
  status: 'active' | 'failing';
  failingReason?: string;
  // A feed that keeps failing is paused rather than deleted: it drops out of the digest's
  // reads until the reader resumes it, so a dead address costs one run, not every run.
  consecutiveFailures?: number;
  paused?: boolean;
  pausedReason?: string;
  lastSyncedAt?: number;
  avatar?: string;
  // A concise publication blurb, fetched from the feed or the site's metadata.
  description?: string;
  descriptionCheckedAt?: number;
  descriptionFetchFailed?: boolean;
}

interface SemanticFeedbackItem {
  id: string;
  vote: 'like' | 'dislike';
  title: string;
  text: string;
  timestamp: number;
  source?: string;
  folder?: string;
}

// Feed stories arrive with a note that only names the subscription they came through. That is
// not an editorial reason, so the reader opens straight into the story instead of printing it.
const SUBSCRIPTION_ONLY_NOTE = /^From your .+ subscription\.?$/i;
const hasCuratorNote = (why?: string): boolean => {
  const note = (why || '').trim();
  return Boolean(note) && !SUBSCRIPTION_ONLY_NOTE.test(note);
};

const normalizeCategoryLabels = (raw: unknown, fallback?: string): string[] => {
  const labels = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of labels) {
    if (typeof value !== 'string') continue;
    const normalized = value.replace(/\s+/g, ' ').trim().slice(0, 40);
    const label = normalized.toLowerCase() === 'uncategorized' ? 'General' : normalized;
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    result.push(label);
  }
  if (result.length === 0 && !Array.isArray(raw) && fallback?.trim()) {
    const normalizedFallback = fallback.replace(/\s+/g, ' ').trim().slice(0, 40);
    result.push(normalizedFallback.toLowerCase() === 'uncategorized' ? 'General' : normalizedFallback);
  }
  return result;
};

// Show a feed URL short enough to scan: host plus a path cut on a slash, never
// mid-word. The full URL stays on the title tooltip.
function formatFeedUrlForDisplay(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/\/+$/, '');
    const text = parsed.hostname + path;
    if (text.length <= 44) return text;
    const trimmed = path.slice(0, Math.max(0, 44 - parsed.hostname.length));
    const cut = trimmed.lastIndexOf('/');
    return parsed.hostname + (cut > 0 ? trimmed.slice(0, cut) : trimmed) + '…';
  } catch {
    return url;
  }
}

// Only web addresses become links: feed and article addresses are supplied by other sites,
// and anything else (javascript:, data:) must never be followed.
function webUrlHref(url?: string | null): string | undefined {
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
function openingParagraph(text: string): string {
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
function buildArticleParagraphs(text: string): string[] {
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
        next = next.replace(/^[,;:.]+\s*/, '');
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

function linkifyParagraph(paragraph: string): ParagraphToken[] {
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

// Paragraph text with its links live. A body written in Markdown is read as prose: emphasis
// and code marks come off, while a link keeps its address. The tap is kept from the paragraph
// underneath, so following a link does not also start read-aloud from that paragraph.
function renderParagraphText(
  paragraph: string,
  onExternalClick: (event: React.MouseEvent<HTMLAnchorElement>, url?: string | null) => boolean,
) {
  const tokens = linkifyParagraph(paragraph);
  if (tokens.length === 1 && !tokens[0].href) return tokens[0].text;
  return tokens.map((token, index) =>
    token.href ? (
      <a
        key={index}
        href={token.href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={event => {
          event.stopPropagation();
          onExternalClick(event, token.href);
        }}
        className="reader-inline-link break-words"
        title={`Open ${token.href}`}
      >{token.text}</a>
    ) : (
      <span key={index}>{token.text}</span>
    ),
  );
}

// A table the piece published is drawn as a table, so its columns still line up. The stored
// block is one row per line, and the header row is the one a separator line follows.
interface ReaderTable {
  header: string[] | null;
  rows: string[][];
}

const TABLE_SEPARATOR = /^\|(?:\s*:?-{1,}:?\s*\|)+$/;

function parseTableBlock(block: string): ReaderTable | null {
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
function parseImageBlock(paragraph: string): { alt: string; url: string } | null {
  if (!isImageBlock(paragraph)) return null;
  const match = paragraph.trim().match(/^!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)$/);
  if (!match) return null;
  const url = webUrlHref(match[2]);
  return url ? { alt: match[1], url } : null;
}

// ---- Read Aloud: text preparation and the spoken queue -----------------------

interface SpeechChunk {
  text: string;
  // -1 for the title, byline and summary; otherwise the rendered paragraph it belongs to
  paragraphIndex: number;
}

// Browsers cut a long utterance off (Chrome after roughly fifteen seconds, iOS stalls),
// so the reader speaks a sentence at a time: 220 characters is comfortably inside every
// engine's comfort zone, and the paragraph beat keeps the prose from running together. The
// sentence beat only fills the hand-off between two audio clips — every engine already holds
// its own beat after the full stop — so it stays short enough to sound like punctuation.
const SPEECH_SENTENCE_PAUSE_MS = 20;
// Two sentences are generated ahead of the one playing: one can end before the next has arrived,
// and the second is what keeps that gap from being heard.
const SPEECH_PREFETCH_AHEAD = 2;
// iOS can take a moment before the first utterance starts; give it longer than the eye expects
// before telling the reader the device never spoke.
const SPEECH_START_GRACE_MS = 3000;
const SPEECH_PARAGRAPH_PAUSE_MS = 340;
const SPEECH_NEURAL_PARAGRAPH_PAUSE_MS = 170;

const SPEECH_FALLBACK_LANG = 'en-GB';

// v4 defaults to Jamie (Premium), while retaining an explicitly chosen voice from v3.
const SPEECH_VOICE_STORAGE_KEY = 'curator_speech_voice_v4';
const SPEECH_RATE_STORAGE_KEY = 'curator_speech_rate';

// Jamie (Premium) is the default read-aloud voice. Only some browsers put the quality in
// the name, so the preference order also helps identify the best voice when variants tie.

// Title and byline, then the summary, then the article paragraph by paragraph. Each chunk
// keeps the index of the paragraph it came from, which is what the progress bar, the
// highlight and the tap-to-listen-from-here all follow.
export function buildSpeechQueue(article: DigestItem): SpeechChunk[] {
  const chunks: SpeechChunk[] = [];

  const push = (text: string, paragraphIndex: number) => {
    // A link that was the whole sentence leaves only connectives once it is stripped
    // ("and url= and metadata="). Those are noise, not something to read out.
    const hadLink = /(?:https?:\/\/|www\.)\S/i.test(text);
    for (const sentence of splitIntoSentences(normaliseForSpeech(text))) {
      const words = sentence.split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word));
      if (!words.length) continue;
      if (hadLink && words.length < 4) continue;
      chunks.push({ text: sentence, paragraphIndex });
    }
  };

  push(
    article.author
      ? `${article.title}. By ${article.author}, in ${article.source}.`
      : `${article.title}. By ${article.source}.`,
    -1,
  );
  const paragraphs = buildArticleParagraphs(article.fullText);
  // A feed's summary is often the opening of the piece itself, cut short mid-sentence. Speaking
  // both starts the piece twice over, and the cut is the worse copy: the paragraph is the whole
  // one, and it is the paragraph the page shows and highlights, so the summary is the copy that
  // gives way.
  const summaryRepeatsOpening = paragraphs.length > 0 &&
    distinctLeadOpening(article.summary, paragraphs[0]) === '';
  if (article.summary && !summaryRepeatsOpening) push(article.summary, -1);
  paragraphs.forEach((paragraph, index) => push(paragraph, index));

  return chunks;
}

// ---- Reader appearance ------------------------------------------------------
// The reader is the one screen that is read for minutes at a time, so it carries its own
// appearance: a low-glare theme, a serif or sans body, and a size the reader picks. The
// choice is per device and applies to the reader only — the rest of the app keeps its chrome.

type ReaderThemeId = 'paper' | 'dark' | 'sepia';
type ReaderFaceId = 'serif' | 'sans';

const READER_THEME_STORAGE_KEY = 'curator_reader_theme';
const READER_FACE_STORAGE_KEY = 'curator_reader_face';
const READER_SIZE_STORAGE_KEY = 'curator_reader_size';

// Paper is the default: warm cream behind soft charcoal, the quietest of the three.
const READER_THEMES: { id: ReaderThemeId; label: string; swatch: string; ink: string }[] = [
  { id: 'paper', label: 'Paper', swatch: '#f7f3ea', ink: '#242320' },
  { id: 'dark', label: 'Soft dark', swatch: '#1a1d24', ink: '#d8d6d0' },
  { id: 'sepia', label: 'Sepia', swatch: '#efe4ce', ink: '#362d24' },
];

const READER_SIZES = [16, 18, 20, 22] as const;
const READER_THEME_DEFAULT: ReaderThemeId = 'paper';
const READER_FACE_DEFAULT: ReaderFaceId = 'serif';
// 18px is the size a phone reader should get without touching anything.
const READER_SIZE_DEFAULT = 18;

function storedReaderTheme(): ReaderThemeId {
  const saved = safeGetItem(READER_THEME_STORAGE_KEY);
  return READER_THEMES.some(theme => theme.id === saved) ? (saved as ReaderThemeId) : READER_THEME_DEFAULT;
}

function storedReaderFace(): ReaderFaceId {
  return safeGetItem(READER_FACE_STORAGE_KEY) === 'sans' ? 'sans' : READER_FACE_DEFAULT;
}

function storedReaderSize(): number {
  const saved = Number(safeGetItem(READER_SIZE_STORAGE_KEY));
  return (READER_SIZES as readonly number[]).includes(saved) ? saved : READER_SIZE_DEFAULT;
}

// Reading progress is kept for the recent slice of stories, plus whatever is still in front of the
// reader — the edition on screen and the pieces they saved — whose progress they can see again.
function idsInFrontOfReader(): string[] {
  const ids: string[] = [];
  const push = (value: unknown) => { if (typeof value === 'string' && value) ids.push(value); };
  try {
    const cache = JSON.parse(safeGetItem('curator_digest_cache') || 'null');
    if (Array.isArray(cache && cache.items)) cache.items.forEach((item: { id?: unknown }) => push(item && item.id));
  } catch (e) { /* ignore */ }
  try {
    const saved = JSON.parse(safeGetItem('curator_saved_articles') || '[]');
    if (Array.isArray(saved)) saved.forEach((item: { id?: unknown }) => push(item && item.id));
  } catch (e) { /* ignore */ }
  return ids;
}

// How many rows a long list builds before offering the rest. The stream can hold several hundred
// entries and the library scores of sources, and rendering them all made a page nobody could scroll.
const LIST_PAGE_SIZE = 40;

// How old the edition may be when the reader opens Today and still stand. The server keeps each
// feed's answer for five minutes, so a rebuild sooner than that can only read the same answers;
// waiting longer than the cache is what lets a story published since launch be picked up.
const EDITION_REOPEN_REBUILD_MS = 5 * 60 * 1000;

const TAB_LABELS = { today: 'Today', feeds: 'Feeds', saved: 'Saved', sources: 'Sources' } as const;

export default function App() {
  // Navigation & View state
  const [activeTab, setActiveTab] = useState<'today' | 'saved' | 'sources' | 'settings' | 'feeds'>('today');
  // Settings has no dock tab of its own, so it remembers which screen opened it and offers the
  // way back, instead of leaving the reader with no active tab and no exit.
  const lastTabBeforeSettingsRef = React.useRef<'today' | 'saved' | 'sources' | 'feeds'>('today');
  const [feedVisibleCount, setFeedVisibleCount] = useState<number>(LIST_PAGE_SIZE);
  // The Feeds stream can be narrowed to what was published since the reader's own midnight. It is
  // a way of looking rather than a setting, so it never survives leaving the tab or the feed.
  const [feedTodayOnly, setFeedTodayOnly] = useState(false);
  const [sourceVisibleCount, setSourceVisibleCount] = useState<number>(LIST_PAGE_SIZE);
  const [selectedArticle, setSelectedArticle] = useState<DigestItem | null>(null);
  const [selectedFeedSource, setSelectedFeedSource] = useState<string | null>(null);
  // Feed routes remember where they came from. An article opened from a publisher's feed takes
  // priority over the older Sources route, which stays available after returning to that article.
  const [feedReturnToSources, setFeedReturnToSources] = useState(false);
  const [feedArticleReturn, setFeedArticleReturn] = useState<DigestItem | null>(null);
  const [feedStreamArticles, setFeedStreamArticles] = useState<DigestItem[]>([]);
  const [loadingFeedStream, setLoadingFeedStream] = useState<boolean>(false);
  // Server-side request tally, read whenever the Settings tab opens
  const [usageStats, setUsageStats] = useState<{
    today?: any;
    week?: any;
    month?: any;
    days?: any[];
    usdPerGbp?: number;
    peakNow?: boolean;
    rates?: { inputMiss: number; inputHit: number; output: number };
    retentionDays?: number;
  } | null>(null);
  // Bumped on every stream response so the list remounts cleanly when the filter changes;
  // without it the previous filter's cards were left in place under the new header.
  const [feedStreamRenderKey, setFeedStreamRenderKey] = useState<number>(0);
  const [readSourceIds, setReadSourceIds] = useState<string[]>(() => {
    const saved = safeGetItem('curator_read_sources');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* ignore */ }
    }
    // Every starter feed begins unread, so the first run honestly shows what is waiting.
    return [];
  });
  const [readArticleIds, setReadArticleIds] = useState<string[]>(() => {
    const saved = safeGetItem('curator_read_articles');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* ignore */ }
    }
    return [];
  });
  const [readingStats, setReadingStats] = useState<Record<string, { maxDepth?: number; finished?: boolean; lastRead?: number }>>(() => {
    try {
      const raw = safeGetItem('curator_reading_stats');
      const stored = raw ? JSON.parse(raw) : {};
      return pruneReadingStats(stored, { keepIds: idsInFrontOfReader() }).stats;
    } catch (e) {
      return {};
    }
  });
  const [refreshingSourceId, setRefreshingSourceId] = useState<string | null>(null);
  // A whole-library refresh, offered on the Feeds bar and beside failing sources
  const [refreshingAllFeeds, setRefreshingAllFeeds] = useState<boolean>(false);
  const sourceDescriptionRequestsRef = React.useRef(new Set<string>());
  // Which source descriptions are open — in the Sources list, and on the reader's byline
  const [expandedSourceDescriptionIds, setExpandedSourceDescriptionIds] = useState<string[]>([]);
  const [showReaderSourceNote, setShowReaderSourceNote] = useState<boolean>(false);
  // Reader appearance: theme, face, body size and whether the Aa menu is open
  const [readerTheme, setReaderTheme] = useState<ReaderThemeId>(storedReaderTheme);
  const [readerFace, setReaderFace] = useState<ReaderFaceId>(storedReaderFace);
  const [readerSize, setReaderSize] = useState<number>(storedReaderSize);
  const [showReaderAppearance, setShowReaderAppearance] = useState<boolean>(false);

  // App data state with localStorage persistence
  const [sources, setSources] = useState<SourceItem[]>(() => {
    // A new reader starts with the same eight feeds the server falls back to, so the first
    // digest is an edition rather than one publication's front page.
    const defaultSources: SourceItem[] = DEFAULT_FEEDS.map(feed => ({
      id: feed.id,
      title: feed.title,
      feedUrl: feed.feedUrl,
      folder: feed.folder,
      categories: [feed.folder],
      status: 'active' as const,
    }));

    // A few demo feeds shipped in early builds and were later retired. Drop those rows, and
    // only those rows: treating one stale entry as "the whole list is junk" is what used to
    // replace a tester's entire library with the single default feed.
    const isRetiredDemoFeed = (feedUrl?: string) => {
      const url = (feedUrl || '').toLowerCase();
      return url.includes('pmresearcher') ||
        url.includes('bhaskar.econ') ||
        url.includes('worldhistory.com');
    };

    const saved = safeGetItem('curator_sources');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (!Array.isArray(parsed)) return defaultSources;
        const kept = parsed.filter((source: SourceItem) =>
          source && typeof source === 'object' && !isRetiredDemoFeed(source.feedUrl)
        );
        // An explicitly empty list is the reader's choice to start over; only a nonempty list
        // that contains nothing but retired demo feeds falls back to the starter subscriptions.
        if (parsed.length === 0) return [];
        if (kept.length === 0) return defaultSources;
        // A publication that arrived twice — through an import, an old backup, or an address it
        // used before — becomes one row here, so the digest reads it once and Sources shows it
        // once.
        return dedupeSources(kept.map((source: SourceItem) => ({
          ...source,
          categories: normalizeCategoryLabels(source.categories, source.folder),
        })));
      } catch (e) { /* ignore */ }
    }
    return defaultSources;
  });

  // The last edition this browser built, so a launch with no connection shows yesterday's
  // stories (labelled as such) instead of pretending the feeds were quiet.
  const [digest, setDigest] = useState<DigestItem[]>(() => {
    try {
      const cached = JSON.parse(safeGetItem('curator_digest_cache') || 'null');
      return Array.isArray(cached?.items)
        ? cached.items.map((item: DigestItem) => ({ ...item, summary: trimSummaryFurniture(item.summary) }))
        : [];
    } catch {
      return [];
    }
  });
  const [semanticSummary, setSemanticSummary] = useState<{
    feedbackExamples: number;
    providerVectors: number;
    deprioritized: number;
    localEngine?: boolean;
  } | null>(null);
  const [feedReport, setFeedReport] = useState<{
    attempted: number;
    // What the run that built the edition on screen actually saw: feeds that answered, and feeds
    // that answered with something published inside the day.
    feedsRead?: number;
    feedsWithNews?: number;
    failed: Array<{ title: string; feedUrl?: string; reason: string }>;
    failedCount?: number;
  } | null>(null);
  // Kept with the cached edition as well as in the report, so a reloaded page can still say why
  // its edition is short.
  const [editionFeedCounts, setEditionFeedCounts] = useState<{ read: number; withNews: number } | null>(() => {
    try {
      const cached = JSON.parse(safeGetItem('curator_digest_cache') || 'null');
      const read = Number(cached?.feedsRead);
      const withNews = Number(cached?.feedsWithNews);
      return Number.isFinite(read) && read > 0 && Number.isFinite(withNews) && withNews >= 0
        ? { read, withNews }
        : null;
    } catch {
      return null;
    }
  });

  // First-run calibration flow for the semantic profile
  const [showSetupWizard, setShowSetupWizard] = useState<boolean>(() => {
    try {
      if (safeGetItem('curator_setup_complete')) return false;
      const savedFeedback = JSON.parse(safeGetItem('curator_semantic_feedback') || '[]');
      return !(Array.isArray(savedFeedback) && savedFeedback.length > 0);
    } catch {
      return true;
    }
  });
  const [setupStep, setSetupStep] = useState<1 | 2 | 3>(1);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [loadingCalibration, setLoadingCalibration] = useState<boolean>(false);
  const [calibrationCandidates, setCalibrationCandidates] = useState<DigestItem[]>([]);
  const [calibrationIndex, setCalibrationIndex] = useState<number>(0);
  const [calibrationVotes, setCalibrationVotes] = useState<number>(0);
  const [savedArticles, setSavedArticles] = useState<DigestItem[]>(() => {
    const saved = safeGetItem('curator_saved_articles');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((item: DigestItem) => ({ ...item, summary: trimSummaryFurniture(item.summary) }));
        }
      } catch (e) { /* ignore */ }
    }
    return [];
  });
  const [savedIds, setSavedIds] = useState<string[]>(() => {
    const saved = safeGetItem('curator_saved_ids');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* ignore */ }
    }
    return [];
  });

  // The last few days' editions, so a morning the reader skipped is still readable.
  const [editions, setEditions] = useState<Edition[]>(() => readEditions(safeGetItem('curator_editions')));
  // Which earlier edition the reader has opened in the folio at the end of the page.
  const [openEditionAt, setOpenEditionAt] = useState<number | null>(null);
  const [savedQuery, setSavedQuery] = useState<string>('');
  const [storageReport, setStorageReport] = useState<StorageReport | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const restoreInputRef = React.useRef<HTMLInputElement | null>(null);
  // An optional file on the reader's own disk, rewritten as this browser's copy changes.
  const autoBackup = useAutoBackup();

  const [weeklyHistory, setWeeklyHistory] = useState<WeeklyReadingItem[]>(() => {
    const saved = safeGetItem('curator_weekly_history');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // Older builds seeded demo history; drop only those known placeholder ids
          const seededIds = new Set(['wh_1', 'wh_2', 'wh_3', 'wh_4', 'wh_5', 'wh_6', 'wh_7']);
          return parsed.filter((it: WeeklyReadingItem) => !seededIds.has(it.id));
        }
      } catch (e) { /* ignore */ }
    }
    // Starts empty: history is only what the reader has actually finished
    return [];
  });
  const [showWeeklyReviewModal, setShowWeeklyReviewModal] = useState<boolean>(false);
  const overlayHistoryStackRef = React.useRef<string[]>([]);
  const suppressOverlayPopRef = React.useRef(false);
  const pendingWeeklyArticleRef = React.useRef<DigestItem | null>(null);

  useEffect(() => {
    safeSetJson('curator_weekly_history', weeklyHistory);
  }, [weeklyHistory]);

  useEffect(() => {
    safeSetJson('curator_editions', editions);
  }, [editions]);

  // The first manual export asks for a folder; later exports open there. A browser without both
  // pickers keeps the ordinary download, which is always available in an error screen too.
  const handleExportBackup = async () => {
    const finish = (message: string) => showToast(message);
    if (!canExportToFolder()) {
      finish(downloadAppData() ? 'Library downloaded' : 'Could not export your library');
      return;
    }
    const result = await exportBackupToFolder(readAppData());
    if (result.kind === 'saved') finish(`Library saved as ${result.name}`);
    else if (result.kind === 'failed') finish(result.error);
    else if (result.kind === 'fallback') {
      finish(downloadAppData() ? 'Library downloaded' : 'Could not export your library');
    }
  };

  // Restoring replaces what this browser holds with the file's library, then reloads so no
  // screen keeps a value from the profile that was replaced.
  const handleRestoreBackup = async (file: File) => {
    setRestoreError(null);
    const text = await file.text().catch(() => '');
    const read = readBackupFile(text);
    if (!read.ok) {
      setRestoreError(read.error);
      showToast(read.error);
      return;
    }
    const when = read.exportedAt ? new Date(read.exportedAt).toLocaleString() : 'an unknown date';
    const confirmed = window.confirm(
      `Replace everything Curator has stored in this browser with the backup from ${when}?\n\nThis cannot be undone.`,
    );
    if (!confirmed) return;

    // The file may have been written before stories had ids of their own, so it is converted
    // here rather than left to the reload: what lands in storage is already current.
    const plan = restorePlan(readAppData(), migrateStoredMarkdown(migrateStoryIds(read.data).data).data);
    let refused = 0;
    plan.write.forEach(entry => {
      if (!safeSetItem(entry.key, entry.value)) refused += 1;
    });
    plan.remove.forEach(key => {
      try { localStorage.removeItem(key); } catch { /* the key is already unreadable */ }
    });
    if (refused > 0) {
      const message = 'Some of the backup could not be written: this browser is out of space. Free some space, then restore again.';
      setRestoreError(message);
      showToast(message);
      return;
    }
    window.location.reload();
  };

  // The bodies of saved pieces are the largest thing stored and the only part that can be
  // fetched again, so freeing space starts there and keeps the newest few, plus whatever the
  // edition on screen still holds.
  const freeStorageSpace = () => {
    const result = pruneArticleBodies(savedArticles, 5);
    if (result.prunedCount === 0) {
      showToast('Nothing to free: only your newest saves still hold a full article.');
      return;
    }
    setSavedArticles(result.items);
    setStorageReport(measureStorage({ ...readAppData(), curator_saved_articles: JSON.stringify(result.items) }));
    showToast(`Freed ${formatBytes(result.freedBytes)} from ${result.prunedCount} saved article${result.prunedCount === 1 ? '' : 's'}`);
  };

  const resetAllSources = () => {
    const confirmed = window.confirm(
      `Delete all ${sources.length} subscription${sources.length === 1 ? '' : 's'} from this browser? Saved articles and preferences will remain. You can add feeds or import a fresh list afterward.`,
    );
    if (!confirmed) return;

    digestRequestRef.current += 1;
    digestAbortRef.current?.abort();
    freshRoundPendingRef.current = false;
    deferredRebuildRef.current = false;
    setLoadingDigest(false);
    setDigestSlow(false);
    setDigestError(null);
    feedStreamRequestRef.current += 1;
    setLoadingFeedStream(false);

    const sourcesStored = safeSetJson('curator_sources', []);
    const readSourcesStored = safeSetJson('curator_read_sources', []);
    setSources([]);
    setReadSourceIds([]);
    setSelectedFeedSource(null);
    setFeedStreamArticles([]);
    setPendingDeleteId(null);
    setPendingDeadDelete(false);
    showToast(sourcesStored && readSourcesStored
      ? 'All subscriptions removed'
      : 'Subscriptions reset for this session, but browser storage could not save the change');
  };

  // The reading profile is the only part of Curator that learns: the votes that teach the
  // ranking, the signal lists built from them, and the interests the reader declares by hand.
  // Clearing it returns the ranking to a cold start and leaves the library itself — feeds, saved
  // pieces, reading history — exactly where it is.
  const resetReadingPreferences = () => {
    const confirmed = window.confirm(
      'Reset your reading preferences? This clears every vote that teaches the ranking, the signals built from those votes and the interests you declared. Subscriptions, saved stories and reading history are kept. This cannot be undone.',
    );
    if (!confirmed) return;

    setSemanticFeedback([]);
    setSignals({ moreTopics: [], lessTopics: [], moreIds: [], lessIds: [], more: [], less: [] });
    setInterests(emptyInterests());
    // The inline "Reset profile" button arms itself on the first tap and disappears with the
    // profile; leaving it armed would let one tap wipe a profile built afterwards.
    setPendingReset(false);
    // Rebuild once the cleared profile has landed, so the request carries it rather than the
    // votes it just replaced.
    setRebuildTick(tick => tick + 1);
    showToast('Reading preferences reset');
  };

  const factoryReset = () => {
    const confirmed = window.confirm(
      'Factory reset Curator? This permanently deletes all Curator data saved in this browser, including subscriptions, saved articles, preferences, API keys and reading history. This cannot be undone. Starter feeds will be restored when the app restarts.',
    );
    if (!confirmed) return;
    if (!clearAppData()) {
      showToast('Could not clear all saved data from browser storage. Check storage permissions and try again.');
      return;
    }
    window.location.reload();
  };

  const weekCutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const weeklyRecent = weeklyHistory.filter(it => it.completedAt >= weekCutoff);
  const totalWeeklyMinutes = weeklyRecent.reduce((acc, it) => acc + (it.minutesSpent ?? 0), 0);
  const displayFolder = (folder?: string) =>
    (!folder || folder.trim().toLowerCase() === 'uncategorized') ? 'General' : folder;
  // Feed writers type their excerpts in Markdown, so a standfirst can arrive as
  // "[Headline](https://…)" or "**growth**". The words are what the reader wants, on every
  // page that shows one, so it is cleaned the same way a source blurb is.
  const standfirst = (item: { summary?: string }) => stripMarkdownSyntax(item.summary || '');
  // A feed that writes its headline in Markdown gets the words back, not the emphasis marks.
  const headline = (item: { title?: string }) => stripMarkdownSyntax(item.title || '');

  // The folder that took the most of this week's reading time
  const topWeeklyTopic = (() => {
    const counts: Record<string, number> = {};
    weeklyRecent.forEach(it => {
      const key = displayFolder(it.folder);
      counts[key] = (counts[key] || 0) + (it.minutesSpent ?? 0);
    });
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    return sorted[0]?.[0] || '—';
  })();

  const [signals, setSignals] = useState<{
    moreTopics: string[];
    lessTopics: string[];
    moreIds: string[];
    lessIds: string[];
    more: string[];
    less: string[];
  }>(() => {
    const saved = safeGetItem('curator_signals');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Older versions turned a vote into a broad folder preference. Keep exact article IDs,
        // but clear those topic rules so the semantic profile can learn from article content.
        return {
          moreTopics: [],
          lessTopics: [],
          moreIds: Array.isArray(parsed.moreIds) ? parsed.moreIds : [],
          lessIds: Array.isArray(parsed.lessIds) ? parsed.lessIds : [],
          more: [],
          less: [],
        };
      } catch (e) { /* ignore */ }
    }
    return { moreTopics: [], lessTopics: [], moreIds: [], lessIds: [], more: [], less: [] };
  });

  // Declared interests are settings the reader edits, not learned feedback, so they live
  // beside the vote profile and are sent as topic signals on every digest request.
  const [interests, setInterests] = useState<InterestSet>(() => loadInterests());
  useEffect(() => {
    saveInterests(interests);
  }, [interests]);

  const [semanticFeedback, setSemanticFeedback] = useState<SemanticFeedbackItem[]>(() => {
    try {
      const saved = JSON.parse(safeGetItem('curator_semantic_feedback') || '[]');
      if (!Array.isArray(saved)) return [];
      return saved
        .filter((item: any) => item && typeof item.id === 'string' &&
          (item.vote === 'like' || item.vote === 'dislike') &&
          typeof item.title === 'string' && typeof item.text === 'string' &&
          Number.isFinite(item.timestamp))
        .slice(-40)
        // Older votes stored the title at the head of the excerpt; the title is its own field now.
        .map((item: any) => ({
          ...item,
          text: item.text.startsWith(item.title) ? item.text.slice(item.title.length).trim() : item.text,
        }));
    } catch {
      return [];
    }
  });
  // Everything the ranking has learned or been told. The Danger section offers its reset only
  // while there is a profile to clear.
  const hasReadingProfile = semanticFeedback.length > 0 ||
    signals.moreIds.length > 0 || signals.lessIds.length > 0 ||
    interests.more.length > 0 || interests.less.length > 0;

  const [serverGeminiAvailable, setServerGeminiAvailable] = useState<boolean>(false);
  const [startupApiStatus, setStartupApiStatus] = useState<'checking' | 'healthy' | 'issue'>('checking');
  const [startupApiMessage, setStartupApiMessage] = useState('Checking Curator server and configured providers…');
  const [showStartupApiPrompt, setShowStartupApiPrompt] = useState(false);
  const startupApiCheckRef = React.useRef(0);
  const startupApiCheckStartedRef = React.useRef(false);

  // Settings
  // Three lengths, named rather than a row of bare numbers: the reader is picking a dose of
  // reading, so each one says what it costs in minutes as well as how many stories.
  // Ranges, not a single number: the edition's minutes come from the stories it found, and
  // measured editions ran 14 minutes at five, 40 at eight, 47 at a Deep that could only fill
  // ten of its fifteen, and 69–83 at Deep editions that filled all fifteen. A fixed guess
  // contradicted the dateline on the first screen.
  const DIGEST_DOSES = [
    { count: 5, label: 'Brief', hint: '10–20 min' },
    { count: 8, label: 'Standard', hint: '30–45 min' },
    { count: 15, label: 'Deep', hint: '45–85 min' },
  ] as const;
  const READ_THROUGH_DEPTH = 85;
  // 75s covers a Cloud Run cold start plus a feed sweep; the softer hint at 20s gives the
  // reader a way out long before that.
  const DIGEST_TIMEOUT_MS = 75000;
  // Every reversible action gets the same window: the toast offering the undo and the pending
  // state it protects both stay up this long. Plain notices clear sooner.
  const UNDO_WINDOW_MS = 7000;
  const NOTICE_MS = 3500;
  const DIGEST_SLOW_HINT_MS = 20000;
  const [serendipityDial, setSerendipityDial] = useState<number>(() => {
    const saved = safeGetItem('curator_serendipity');
    return saved ? Number(saved) : 25;
  });
  // When the digest on screen was actually curated, so the header can say so honestly.
  const [digestCuratedAt, setDigestCuratedAt] = useState<number>(() => {
    const saved = Number(safeGetItem('curator_digest_curated_at'));
    if (Number.isFinite(saved) && saved > 0) return saved;
    // Older caches only kept the timestamp inside the payload. Without it a days-old edition
    // has no age to show and the header would have to guess.
    try {
      const cached = JSON.parse(safeGetItem('curator_digest_cache') || 'null');
      const fallback = Number(cached?.curatedAt);
      return Number.isFinite(fallback) && fallback > 0 ? fallback : 0;
    } catch {
      return 0;
    }
  });
  const [itemCount, setItemCount] = useState<number>(() => {
    const savedCount = Number(safeGetItem('curator_item_count'));
    if (!Number.isFinite(savedCount) || savedCount <= 0) return 8;
    // Earlier builds offered 3, 5, 8, 12 and 15, so a saved count snaps to the nearest dose
    // rather than resetting a reader who had picked 3 or 12 to the default.
    return DIGEST_DOSES.reduce((closest, dose) =>
      Math.abs(dose.count - savedCount) < Math.abs(closest.count - savedCount) ? dose : closest
    ).count;
  });
  // Bumped when an edition has to be built again outside the auto-build's own triggers: the
  // reader cleared their votes, or a settings change had to wait for a fresh search.
  const [rebuildTick, setRebuildTick] = useState<number>(0);
  // Count, density and serendipity live behind one pill instead of filling the first screen
  const [showDigestSettings, setShowDigestSettings] = useState<boolean>(false);
  const [aiProvider, setAiProvider] = useState<string>(() => {
    const saved = safeGetItem('curator_ai_provider');
    if (saved === 'openai') return 'openai-compatible';
    if (saved === 'gemini') return 'deterministic';
    return saved || 'deterministic';
  });
  const [customApiKey, setCustomApiKey] = useState<string>(() => safeGetItem('curator_custom_api_key') || '');
  const [aiBaseUrl, setAiBaseUrl] = useState<string>(() => safeGetItem('curator_ai_base_url') || '');
  const [aiModel, setAiModel] = useState<string>(() => safeGetItem('curator_ai_model') || '');
  const [embeddingProvider, setEmbeddingProvider] = useState<string>(() => safeGetItem('curator_embedding_provider') || 'openai-compatible');
  const [embeddingApiKey, setEmbeddingApiKey] = useState<string>(() => safeGetItem('curator_embedding_api_key') || '');
  const [embeddingBaseUrl, setEmbeddingBaseUrl] = useState<string>(() => safeGetItem('curator_embedding_base_url') || '');
  const [embeddingModel, setEmbeddingModel] = useState<string>(() => safeGetItem('curator_embedding_model') || '');
  const embeddingKeyMatchesChatProvider =
    (embeddingProvider === 'gemini' && aiProvider === 'gemini') ||
    (embeddingProvider === 'openai-compatible' && aiProvider === 'openai-compatible');
  const semanticServiceReady = embeddingProvider === 'openai-compatible'
    ? Boolean((embeddingApiKey || (embeddingKeyMatchesChatProvider && customApiKey)) && (embeddingBaseUrl || (embeddingKeyMatchesChatProvider && aiBaseUrl)))
    : embeddingProvider === 'gemini'
      ? Boolean(embeddingApiKey || (embeddingKeyMatchesChatProvider && customApiKey) || serverGeminiAvailable)
      : false;

  // Starts true: the first digest request is queued by an effect right after mount, so the
  // view opens on the "synthesizing" state instead of flashing "no new items today".
  const [loadingDigest, setLoadingDigest] = useState<boolean>(true);
  // True while the build on screen was asked for as a refresh, which re-reads every feed
  // rather than rebuilding from the feeds already read. The Today folio names which of the
  // two is running, so a spinning stamp is never the only word on it.
  const [freshBuildRunning, setFreshBuildRunning] = useState<boolean>(false);
  // The masthead scrolls away, its folio does not: once the wordmark has left the top of the
  // screen the dateline pins itself under the safe area, and this is how that is noticed.
  const [folioPinned, setFolioPinned] = useState<boolean>(false);
  const todayHeaderRef = React.useRef<HTMLElement | null>(null);
  // A digest request can die on a cold container. Both are surfaced in the view, so a
  // stalled request never leaves "Synthesizing…" on screen forever.
  const [digestSlow, setDigestSlow] = useState<boolean>(false);
  const [digestError, setDigestError] = useState<string | null>(null);
  // True when the last attempt failed to reach the server at all, as opposed to the server
  // answering that it had nothing to offer.
  const [digestOffline, setDigestOffline] = useState<boolean>(false);
  // The request tally and its cost estimate are for alpha testing, not for readers: ?debug in
  // the URL, or a stored flag, is the only way to see them.
  const [showDiagnostics] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return new URLSearchParams(window.location.search).has('debug')
        || safeGetItem('curator_debug') === '1';
    } catch {
      return false;
    }
  });
  // Set when this browser refuses to persist the library (quota or blocked storage)
  const [storageFailure, setStorageFailure] = useState<StorageFailure | null>(null);
  const [activeToast, setActiveToast] = useState<{
    id: string;
    message: string;
    actionLabel?: string;
    onAction?: () => void;
    actionIcon?: React.ComponentType<{ className?: string }>;
  } | null>(null);
  const toastTimeoutRef = React.useRef<any>(null);
  // Screen Wake Lock held while read-aloud is playing so the phone does not sleep mid-article
  const wakeLockRef = React.useRef<any>(null);
  const wakeLockWantedRef = React.useRef(false);
  // Monotonic ids so a slow, superseded response can never overwrite newer state
  const digestRequestRef = React.useRef(0);
  // The request in flight, so a retry or a timeout can actually cancel it
  const digestAbortRef = React.useRef<AbortController | null>(null);
  // A "search for a new set" in flight owns the edition until it answers: a settings edit that
  // debounces into a build of its own must not cancel it and drop an ordinary edition in its
  // place, which is the previous cards all over again.
  const freshRoundPendingRef = React.useRef(false);
  // A setting changed while that search ran is not thrown away. It waits for the fresh edition,
  // then builds against the cards actually on screen.
  const deferredRebuildRef = React.useRef(false);
  const feedStreamRequestRef = React.useRef(0);
  // Set when the reader hands off to a feed, so the stream opens at its newest entry
  const scrollFeedStreamTopRef = React.useRef(false);
  // Read Aloud queue: the sentences still to speak, which one is playing, and the session
  // they belong to, so a superseded callback can never speak over a newer one
  const speechQueueRef = React.useRef<SpeechChunk[]>([]);
  const speechIndexRef = React.useRef(0);
  const speechArticleIdRef = React.useRef<string | null>(null);
  const speechSessionRef = React.useRef(0);
  const speechStateRef = React.useRef<'idle' | 'playing' | 'paused'>('idle');
  const speechGapTimerRef = React.useRef<any>(null);
  // The utterance in flight, so resume knows whether to continue one or speak the next
  const speechUtteranceRef = React.useRef<SpeechSynthesisUtterance | null>(null);
  const speechArticleItemRef = React.useRef<DigestItem | null>(null);
  // Whether the engine actually started the current session (iOS refuses silently sometimes)
  const speechStartedRef = React.useRef(false);
  // Set when the chosen neural voice failed, so the rest of the session keeps the device voice
  const speechVoiceFallbackRef = React.useRef(false);
  // Where each piece stopped being listened to. Read on first use and written through on every
  // move, so coming back to a piece carries on from the same sentence.
  const speechPositionsRef = React.useRef<SpeechPositions | null>(null);
  // A reading may carry on into the next unread piece when it ends; this says whether it may,
  // and the token cancels a next piece being prepared after a stop or a newer start.
  const speechQueueRunRef = React.useRef(false);
  const speechRunTokenRef = React.useRef(0);

  // Hidden cards: each "Less like this" keeps the story in place as an inline Undo target
  const [mutedCards, setMutedCards] = useState<Record<string, DigestItem>>({});

  // Add source modal state
  const [showAddSourceModal, setShowAddSourceModal] = useState<boolean>(false);
  const [newSourceTitle, setNewSourceTitle] = useState<string>('');
  const [newSourceUrl, setNewSourceUrl] = useState<string>('');
  const [newSourceTitleError, setNewSourceTitleError] = useState<string | null>(null);
  const [newSourceUrlError, setNewSourceUrlError] = useState<string | null>(null);
  const [newSourceFolder, setNewSourceFolder] = useState<string>('General');
  const [newSourceFolderCustom, setNewSourceFolderCustom] = useState(false);
  const [newSourceValidating, setNewSourceValidating] = useState(false);

  const [newSourceSuggestion, setNewSourceSuggestion] = useState<string | null>(null);
  const [newSourceSuggestionReason, setNewSourceSuggestionReason] = useState<string | null>(null);
  const [newSourceSuggesting, setNewSourceSuggesting] = useState(false);
  const addSourceValidationAbortRef = React.useRef<AbortController | null>(null);
  const addSourceSuggestAbortRef = React.useRef<AbortController | null>(null);
  const addSourcePrefillUrlRef = React.useRef<string | null>(null);

  const clearAddSourceForm = () => {
    addSourceValidationAbortRef.current?.abort();
    addSourceValidationAbortRef.current = null;
    addSourceSuggestAbortRef.current?.abort();
    addSourceSuggestAbortRef.current = null;
    addSourcePrefillUrlRef.current = null;
    setNewSourceTitle('');
    setNewSourceUrl('');
    setNewSourceTitleError(null);
    setNewSourceUrlError(null);
    setNewSourceFolder('General');
    setNewSourceFolderCustom(false);
    setNewSourceValidating(false);
    setNewSourceSuggestion(null);
    setNewSourceSuggestionReason(null);
    setNewSourceSuggesting(false);
  };

  const openAddSourceModal = () => {
    window.history.pushState({ ...(window.history.state || {}), curatorAddSource: true }, '');
    addSourceHistoryRef.current = true;
    setShowAddSourceModal(true);
  };

  const closeAddSourceModal = () => {
    clearAddSourceForm();
    setShowAddSourceModal(false);
    const ownsHistoryEntry = addSourceHistoryRef.current;
    addSourceHistoryRef.current = false;
    if (ownsHistoryEntry && window.history.state?.curatorAddSource) window.history.back();
  };

  // Suggested folder for the manual add-source flow. Library host matches (OPML imports
  // included) win instantly; otherwise the directory-backed /api/suggest-folder answers
  // from the same signals discovery uses. The suggestion never auto-applies: one tap
  // accepts it, the folder control stays the manual fine-tune.
  useEffect(() => {
    if (!showAddSourceModal) return;
    const trimmedUrl = newSourceUrl.trim();
    const trimmedTitle = newSourceTitle.trim();
    if (!trimmedUrl && !trimmedTitle) {
      addSourceSuggestAbortRef.current?.abort();
      setNewSourceSuggesting(false);
      return;
    }
    let host = '';
    try {
      host = new URL(trimmedUrl).hostname.replace(/^www\./, '').toLowerCase();
    } catch {
      host = '';
    }
    if (host) {
      const libraryMatch = sources.find(src => {
        try {
          return new URL(src.feedUrl).hostname.replace(/^www\./, '').toLowerCase() === host;
        } catch {
          return false;
        }
      });
      const libraryFolder = (!libraryMatch?.folder || libraryMatch.folder.trim().toLowerCase() === 'uncategorized')
        ? 'General'
        : libraryMatch.folder.trim();
      if (libraryMatch && libraryFolder.toLowerCase() !== 'general') {
        addSourceSuggestAbortRef.current?.abort();
        setNewSourceSuggesting(false);
        setNewSourceSuggestion(libraryFolder.slice(0, 40));
        setNewSourceSuggestionReason(`Matches ${libraryMatch.title} already in your library`);
        return;
      }
    }
    // A discovery prefill already carries its folder; keep it while the address matches
    // the prefill. Once the address changes, the prefill is stale: drop it so the
    // debounced lookup below can answer for what is actually typed.
    if (newSourceSuggestion && newSourceSuggestionReason?.startsWith('From search:')) {
      if (trimmedUrl === (addSourcePrefillUrlRef.current ?? '').trim()) return;
      addSourcePrefillUrlRef.current = null;
      setNewSourceSuggestion(null);
      setNewSourceSuggestionReason(null);
    }
    const timer = window.setTimeout(async () => {
      addSourceSuggestAbortRef.current?.abort();
      const controller = new AbortController();
      addSourceSuggestAbortRef.current = controller;
      setNewSourceSuggesting(true);
      try {
        const res = await fetch('/api/suggest-folder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: trimmedTitle.slice(0, 200), feedUrl: trimmedUrl }),
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (controller.signal.aborted) return;
        const folder = typeof data?.folder === 'string' ? data.folder.trim() : '';
        if (!folder || folder.toLowerCase() === 'general') {
          setNewSourceSuggestion(null);
          setNewSourceSuggestionReason(null);
          return;
        }
        setNewSourceSuggestion(folder.slice(0, 40));
        setNewSourceSuggestionReason(
          data?.reason === 'known-publication'
            ? 'Known publication in Curator\u2019s directory'
            : 'Based on the title and directory topics'
        );
      } catch {
        if (!controller.signal.aborted) {
          setNewSourceSuggestion(null);
          setNewSourceSuggestionReason(null);
        }
      } finally {
        if (addSourceSuggestAbortRef.current === controller) {
          addSourceSuggestAbortRef.current = null;
          setNewSourceSuggesting(false);
        }
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [showAddSourceModal, newSourceTitle, newSourceUrl]);

  // OPML Import state
  const [importText, setImportText] = useState<string>('');
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [isDraggingOpml, setIsDraggingOpml] = useState<boolean>(false);
  const [isImportingOpml, setIsImportingOpml] = useState<boolean>(false);
  const [showImportModal, setShowImportModal] = useState<boolean>(false);
  // A file that would land on top of an existing list is confirmed in the modal first.
  const [pendingImportText, setPendingImportText] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<{
    totalImported: number;
    duplicates?: number;
    // Feeds in the file that Curator read and refused: reported with the reason, never added.
    unread?: Array<{ title: string; feedUrl: string; reason: string }>;
    // Problems in the file itself: an outline with no address, an address that is not a URL.
    failures?: Array<{ title: string; reason: string }>;
  } | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const addSourceHistoryRef = React.useRef(false);
  const addSourceOverlayRef = React.useRef<HTMLDivElement | null>(null);
  const importOverlayRef = React.useRef<HTMLDivElement | null>(null);
  const wizardOverlayRef = React.useRef<HTMLDivElement | null>(null);

  // Google Search & RSS investigation state
  const [discoverQuery, setDiscoverQuery] = useState<string>('');
  const [sourceSearch, setSourceSearch] = useState<string>('');
  const [categoryEditorSourceId, setCategoryEditorSourceId] = useState<string | null>(null);
  const [categoryDraft, setCategoryDraft] = useState('');
  const [isDiscovering, setIsDiscovering] = useState<boolean>(false);
  const discoverAbortRef = React.useRef<AbortController | null>(null);
  const discoverRequestRef = React.useRef(0);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [discoverResults, setDiscoverResults] = useState<DiscoveredSource[]>([]);
  const [discoverGroundingLinks, setDiscoverGroundingLinks] = useState<Array<{ title: string; uri: string }>>([]);
  // Whether the last search reached Google or answered from Curator's own directory. The screen
  // says which, so a reader without a key understands why the results are limited.
  const [discoverAiAssisted, setDiscoverAiAssisted] = useState<boolean | null>(null);
  // True when the only publications the search matched are already followed here, which is not the
  // same answer as a search that found nothing.
  const [discoverAllInLibrary, setDiscoverAllInLibrary] = useState<boolean>(false);
  const [hasSearchedSources, setHasSearchedSources] = useState<boolean>(false);

  useEffect(() => () => {
    discoverRequestRef.current += 1;
    discoverAbortRef.current?.abort();
    addSourceValidationAbortRef.current?.abort();
  }, []);

  // Reading view timer & depth tracking

  // Read Aloud (onboard speech synthesis). Voice and rate are chosen explicitly now: the
  // device default is often a compact, robotic voice at an odd speed, and the attachment
  // the reader wants is a calm Enhanced voice at just under normal pace.
  const [speechPlaying, setSpeechPlaying] = useState<boolean>(false);
  const [speechPaused, setSpeechPaused] = useState<boolean>(false);
  // The floating listening bar: opened by Start listening, closed by the reader or by the
  // session reaching its end.
  const [speechPanelOpen, setSpeechPanelOpen] = useState<boolean>(false);
  // The article the running session belongs to; null when nothing is being read
  const [speechArticleId, setSpeechArticleId] = useState<string | null>(null);
  const [speechProgress, setSpeechProgress] = useState<{ index: number; total: number; paragraph: number }>({
    index: 0,
    total: 0,
    paragraph: -1
  });
  // Whether any of this session's audio has been audible yet. The bar keeps explaining itself
  // until it has: the voice arrives well before the first sentence does on a slow machine.
  const [speechHeard, setSpeechHeard] = useState<boolean>(false);
  const [speechVoices, setSpeechVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speechVoiceUri, setSpeechVoiceUri] = useState<string>(() => {
    const saved = safeGetItem(SPEECH_VOICE_STORAGE_KEY);
    if (saved) return saved;
    const previous = safeGetItem('curator_speech_voice_v3');
    return previous && previous !== SPEECH_VOICE_AUTO ? previous : SPEECH_VOICE_JAMIE_DEFAULT;
  });
  const [speechRate, setSpeechRate] = useState<number>(() => {
    const saved = Number(safeGetItem(SPEECH_RATE_STORAGE_KEY));
    return Number.isFinite(saved) && saved >= SPEECH_RATE_MIN && saved <= SPEECH_RATE_MAX
      ? saved
      : SPEECH_RATE_DEFAULT;
  });

  // Three voices are offered: the device's own, a Piper voice downloaded once and kept on the
  // device, and Kokoro, which is better still and much larger. The device voice is always the
  // floor, so a chosen engine that fails takes nothing away from the reading.
  const [speechEngine, setSpeechEngine] = useState<SpeechEngine>(() => {
    const saved = safeGetItem(SPEECH_ENGINE_STORAGE_KEY);
    return saved === 'piper' || saved === 'kokoro' ? saved : 'device';
  });
  const [piperVoiceId, setPiperVoiceId] = useState<string>(
    () => safeGetItem(SPEECH_PIPER_VOICE_STORAGE_KEY) || PIPER_DEFAULT_VOICE_ID
  );
  const [piperDownloadState, setPiperDownloadState] = useState<VoiceDownloadState>({ status: 'idle', progress: 0 });
  // Kokoro keeps its model in the speech worker for the session and its weights in the browser's
  // cache afterwards, so this state follows what was loaded here rather than the disk.
  const [kokoroVoiceId, setKokoroVoiceId] = useState<string>(
    () => safeGetItem(SPEECH_KOKORO_VOICE_STORAGE_KEY) || KOKORO_DEFAULT_VOICE_ID
  );
  const [kokoroState, setKokoroState] = useState<VoiceDownloadState>({ status: 'idle', progress: 0 });
  const [kokoroDevice, setKokoroDevice] = useState<KokoroDevice | null>(null);

  // Which copy of the model this machine will fetch is decided before the download starts, so
  // the settings can quote 332 MB on a graphics card rather than the processor's 110 MB.
  useEffect(() => {
    if (speechEngine !== 'kokoro' || kokoroDevice) return;
    let active = true;
    void detectKokoroDevice().then(device => {
      if (active) setKokoroDevice(current => current ?? device);
    });
    return () => {
      active = false;
    };
  }, [speechEngine, kokoroDevice]);

  useEffect(() => {
    safeSetItem(SPEECH_VOICE_STORAGE_KEY, speechVoiceUri);
  }, [speechVoiceUri]);

  useEffect(() => {
    safeSetItem(SPEECH_RATE_STORAGE_KEY, String(speechRate));
  }, [speechRate]);

  useEffect(() => {
    safeSetItem(SPEECH_ENGINE_STORAGE_KEY, speechEngine);
    safeSetItem(SPEECH_PIPER_VOICE_STORAGE_KEY, piperVoiceId);
    safeSetItem(SPEECH_KOKORO_VOICE_STORAGE_KEY, kokoroVoiceId);
  }, [speechEngine, piperVoiceId, kokoroVoiceId]);

  // A downloaded voice lives in this origin's private storage, so whether it is there is asked
  // of the browser rather than remembered here.
  useEffect(() => {
    if (speechEngine !== 'piper') return;
    if (!piperSupported()) {
      setPiperDownloadState({ status: 'unsupported', progress: 0, error: 'This browser cannot keep a downloaded voice.' });
      return;
    }

    let cancelled = false;
    setPiperDownloadState(previous => (previous.status === 'downloading' ? previous : { status: 'checking', progress: 0 }));
    storedPiperVoices()
      .then(stored => {
        if (cancelled) return;
        const ready = stored.includes(piperVoiceId);
        setPiperDownloadState({ status: ready ? 'ready' : 'idle', progress: ready ? 1 : 0 });
      })
      .catch(() => {
        if (!cancelled) setPiperDownloadState({ status: 'idle', progress: 0 });
      });

    return () => {
      cancelled = true;
    };
  }, [speechEngine, piperVoiceId]);

  // Safari fills the voice list lazily and does not always fire voiceschanged
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const loadVoices = () => {
      const next = window.speechSynthesis.getVoices();
      if (next && next.length > 0) setSpeechVoices(next);
    };

    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    const late = setTimeout(loadVoices, 600);

    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
      clearTimeout(late);
    };
  }, []);

  const automaticSpeechVoice = React.useMemo(
    () => resolveSpeechVoice(speechVoices, SPEECH_VOICE_AUTO),
    [speechVoices]
  );

  const activeSpeechVoice = React.useMemo(
    () => (speechVoiceUri === SPEECH_VOICE_AUTO
      ? automaticSpeechVoice
      : resolveSpeechVoice(speechVoices, speechVoiceUri)),
    [speechVoices, speechVoiceUri, automaticSpeechVoice]
  );

  // What the listening bar, the tooltips and Settings name as the voice in use
  const speechVoiceLabel = React.useMemo(() => {
    if (speechEngine === 'piper') return `${findPiperVoice(piperVoiceId).label} (downloaded)`;
    if (speechEngine === 'kokoro') return `${findKokoroVoice(kokoroVoiceId).label} (Kokoro)`;
    return activeSpeechVoice ? activeSpeechVoice.name : 'your device voice';
  }, [speechEngine, piperVoiceId, kokoroVoiceId, activeSpeechVoice]);

  const piperVoiceChoice = findPiperVoice(piperVoiceId);
  const kokoroVoiceChoice = findKokoroVoice(kokoroVoiceId);

  // One entry per voice, English first, by name
  const speechVoiceOptions = React.useMemo(
    () => speechVoiceChoices(speechVoices),
    [speechVoices]
  );
  const jamiePremiumSpeechVoice = React.useMemo(
    () => resolveSpeechVoice(speechVoices, SPEECH_VOICE_JAMIE_DEFAULT),
    [speechVoices]
  );

  // A refused write is worth interrupting for: the reader needs to know that what they save
  // may not survive a reload, and gets a one-tap export while the warning is on screen.
  useEffect(() => subscribeToStorageFailures(setStorageFailure), []);

  useEffect(() => {
    if (activeTab !== 'settings') lastTabBeforeSettingsRef.current = activeTab;
  }, [activeTab]);

  // Each tab keeps its own scroll position. Returning to Saved used to land at whatever offset
  // the previous tab had scrolled to, halfway down a list the reader had not moved.
  const tabScrollPositionsRef = React.useRef<Record<string, number>>({});
  const previousTabRef = React.useRef(activeTab);
  useEffect(() => {
    const previous = previousTabRef.current;
    if (previous === activeTab) return;
    tabScrollPositionsRef.current[previous] = window.scrollY;
    previousTabRef.current = activeTab;
    window.scrollTo({ top: tabScrollPositionsRef.current[activeTab] ?? 0, left: 0, behavior: 'auto' });
  }, [activeTab]);

  // A new stream, a new filter or a typed search starts the list again at one page.
  useEffect(() => { setFeedVisibleCount(LIST_PAGE_SIZE); }, [selectedFeedSource, feedStreamRenderKey]);
  useEffect(() => { setSourceVisibleCount(LIST_PAGE_SIZE); }, [sourceSearch]);

  // The Today chip is a way of looking, not a saved setting: any change of tab or feed puts every
  // entry back, so the page never opens narrowed by a mode nobody remembers choosing.
  useEffect(() => { setFeedTodayOnly(false); }, [activeTab, selectedFeedSource]);

  // The stream the page builds: every entry, or only those dated since local midnight. The whole
  // newest-first list is already in the page, so narrowing it costs no request.
  const visibleFeedStreamArticles = feedTodayOnly ? todaysEntries(feedStreamArticles) : feedStreamArticles;

  useEffect(() => {
    // Saved articles carry their full bodies, so this is the write most likely to hit the
    // origin's quota. If it does, keep the queue by dropping the bodies rather than losing
    // every saved title.
    if (safeSetJson('curator_saved_articles', savedArticles)) return;
    safeSetJson('curator_saved_articles', savedArticles.map(({ fullText, ...rest }) => rest));
  }, [savedArticles]);

  // The edition on screen is also the offline copy, so a piece whose feed only began is read
  // once per edition and kept with it. The server answers those pages from the cache the digest
  // already filled, which makes this a batch of cache hits rather than a crawl. It hangs off the
  // build stamp rather than the list, so a body that arrives cannot start it again.
  const digestBuiltAt = digestCuratedAt;
  useEffect(() => {
    if (digestBuiltAt <= 0) return;
    const edition = JSON.parse(safeGetItem('curator_digest_cache') || 'null');
    if (!Array.isArray(edition?.items) || Number(edition.curatedAt) !== digestBuiltAt) return;
    const missing = (edition.items as DigestItem[]).filter(item => item.url && (item.teaser || articleLooksIncomplete(item)));
    if (missing.length === 0) return;

    const controller = new AbortController();
    void (async () => {
      for (let start = 0; start < missing.length; start += ARTICLE_BODY_BATCH) {
        const answer = await readArticleBodies(missing.slice(start, start + ARTICLE_BODY_BATCH), controller.signal)
          .catch(() => null);
        // Offline: the next launch asks again
        if (!answer) return;
        if (answer.accepted.size === 0) continue;
        setDigest(prev => prev.map(item => {
          const text = answer.accepted.get(item.id);
          return text ? { ...item, fullText: text, teaser: false, articleUnavailable: false } : item;
        }));
      }
    })();
    return () => controller.abort();
  }, [digestBuiltAt]);

  // The cache follows every body that arrives, not only the build that made the edition, so a
  // reload with no connection finds the same pieces the reader had.
  const digestCacheStampRef = React.useRef('');
  useEffect(() => {
    if (digest.length === 0 || digestCuratedAt <= 0) return;
    const counts = editionFeedCounts ? `${editionFeedCounts.read}/${editionFeedCounts.withNews}` : '';
    const stamp = `${digestCuratedAt}|${counts}|${digest.map(item => `${item.id}:${item.fullText ? item.fullText.length : 0}`).join('|')}`;
    if (digestCacheStampRef.current === stamp) return;
    digestCacheStampRef.current = stamp;
    safeSetJson('curator_digest_cache', {
      curatedAt: digestCuratedAt,
      items: digest,
      ...(editionFeedCounts ? { feedsRead: editionFeedCounts.read, feedsWithNews: editionFeedCounts.withNews } : {}),
    });
  }, [digest, digestCuratedAt, editionFeedCounts]);

  // The notice says the server could not be reached, so it lifts as soon as the server answers
  // again: when the connection returns, and when the reader comes back to a tab that never lost
  // it. Nothing is polled, so nothing is spent while all is well.
  useEffect(() => {
    if (!digestOffline) return;
    const clearWhenServerAnswers = () => {
      fetch('/api/health', { cache: 'no-store' })
        .then(response => { if (response.ok) setDigestOffline(false); })
        .catch(() => { /* Still unreachable: the notice waits for the next attempt. */ });
    };
    window.addEventListener('online', clearWhenServerAnswers);
    window.addEventListener('focus', clearWhenServerAnswers);
    return () => {
      window.removeEventListener('online', clearWhenServerAnswers);
      window.removeEventListener('focus', clearWhenServerAnswers);
    };
  }, [digestOffline]);

  // A byline found once is kept; a page that named nobody is asked again only after a week, so
  // an offline launch does not leave a piece unsigned for good.
  const AUTHOR_RECHECK_MS = 7 * 24 * 60 * 60 * 1000;
  const authorBackfillStartedRef = React.useRef(false);

  // Old saves carry no author: they were written when the reader credited only the publication.
  // Their own pages still name the writer, so the queue asks in the background, in the same
  // batches the citations pass uses, and every screen holding the story takes the name.
  useEffect(() => {
    if (authorBackfillStartedRef.current) return;
    authorBackfillStartedRef.current = true;

    const needsAuthor = (entry: DigestItem): boolean => Boolean(entry?.url) && !entry.author &&
      (!entry.authorCheckedAt || Date.now() - entry.authorCheckedAt > AUTHOR_RECHECK_MS);

    const queue: DigestItem[] = [];
    const queued = new Set<string>();
    for (const entry of [...savedArticles, ...digest]) {
      if (!entry?.id || queued.has(entry.id) || !needsAuthor(entry)) continue;
      queued.add(entry.id);
      queue.push(entry);
    }
    if (queue.length === 0) return;

    let cancelled = false;
    const findWriters = async () => {
      for (let start = 0; start < queue.length; start += 16) {
        if (cancelled) return;
        const batch = queue.slice(start, start + 16);
        let data: any = null;
        try {
          const response = await fetch('/api/article-authors', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: batch.map(({ id, url, source }) => ({ id, url, source })) }),
          });
          if (!response.ok) return;
          data = await response.json().catch(() => null);
        } catch {
          // Offline: the unstamped pieces are asked again on the next launch.
          return;
        }
        if (cancelled || !data) return;

        const found = new Map<string, string>();
        const attempted = new Set<string>();
        for (const entry of Array.isArray(data.articles) ? data.articles : []) {
          const id = typeof entry?.id === 'string' ? entry.id : '';
          if (!id) continue;
          attempted.add(id);
          if (typeof entry?.author === 'string' && entry.author.trim()) found.set(id, entry.author.trim());
        }
        if (attempted.size === 0) continue;

        const checkedAt = Date.now();
        const applyBatch = (entry: DigestItem): DigestItem => {
          if (!attempted.has(entry.id)) return entry;
          const author = found.get(entry.id);
          return author
            ? { ...entry, author, authorCheckedAt: checkedAt }
            : { ...entry, authorCheckedAt: checkedAt };
        };
        setSelectedArticle(prev => (prev ? applyBatch(prev) : prev));
        setSavedArticles(prev => prev.map(applyBatch));
        setDigest(prev => prev.map(applyBatch));
        setFeedStreamArticles(prev => prev.map(applyBatch));
      }
    };
    void findWriters();

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    safeSetJson('curator_sources', sources);
  }, [sources]);

  useEffect(() => {
    if (activeTab !== 'sources') {
      sources.forEach(source => {
        if (source.descriptionFetchFailed && !source.descriptionCheckedAt) {
          sourceDescriptionRequestsRef.current.delete(source.id);
        }
      });
      return;
    }

    // A blurb that stops mid-phrase (Hugo's title-less "Recent content on") is refetched the
    // same way a missing one is: the server now answers those with the directory's one-liner.
    const batch = sources
      .filter(source => (!source.description?.trim() || isDegenerateDescription(source.description)) && !source.descriptionCheckedAt && !sourceDescriptionRequestsRef.current.has(source.id))
      .slice(0, 20);
    if (batch.length === 0) return;

    const requestedIds = new Set(batch.map(source => source.id));
    requestedIds.forEach(id => sourceDescriptionRequestsRef.current.add(id));

    const loadDescriptions = async () => {
      try {
        const response = await fetch('/api/source-descriptions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sources: batch.map(({ id, feedUrl }) => ({ id, feedUrl })) }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !Array.isArray(data.sources)) throw new Error('Could not load source descriptions.');

        const descriptions = new Map<string, { description?: string; error?: string }>(
          data.sources.map((entry: { id?: string; description?: string; error?: string }) => [String(entry.id || ''), entry] as const)
        );
        const checkedAt = Date.now();
        setSources(prev => prev.map(source => {
          if (!requestedIds.has(source.id)) return source;
          const result = descriptions.get(source.id);
          const description = typeof result?.description === 'string' ? result.description.trim() : '';
          const failed = !result || Boolean(result.error);
          return {
            ...source,
            description: description || source.description,
            descriptionCheckedAt: failed ? source.descriptionCheckedAt : checkedAt,
            descriptionFetchFailed: failed && !source.description && !description,
          };
        }));
      } catch {
        setSources(prev => prev.map(source => requestedIds.has(source.id)
          ? { ...source, descriptionFetchFailed: !source.description }
          : source));
      }
    };

    void loadDescriptions();
  }, [activeTab, sources]);

  useEffect(() => {
    safeSetJson('curator_saved_ids', savedIds);
  }, [savedIds]);

  useEffect(() => {
    safeSetJson('curator_signals', signals);
  }, [signals]);

  useEffect(() => {
    safeSetJson('curator_semantic_feedback', semanticFeedback);
  }, [semanticFeedback]);

  const checkStartupServices = async () => {
    const checkId = ++startupApiCheckRef.current;
    const isCurrentCheck = () => checkId === startupApiCheckRef.current;
    setStartupApiStatus('checking');
    setStartupApiMessage('Checking Curator server and configured providers…');
    setShowStartupApiPrompt(false);

    const fetchJson = async (url: string, init: RequestInit = {}, timeoutMs = 12000) => {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(url, { ...init, signal: controller.signal });
        const data = await response.json().catch(() => ({}));
        return { response, data };
      } finally {
        window.clearTimeout(timeout);
      }
    };

    const fetchStatusJson = (url: string) =>
      retryTransientStatus(() => fetchJson(url, { cache: 'no-store' }));

    const flagIssue = (message: string) => {
      if (!isCurrentCheck()) return;
      setStartupApiStatus('issue');
      setStartupApiMessage(message);
      setShowStartupApiPrompt(true);
      setActiveTab('settings');
      setShowSetupWizard(false);
      window.setTimeout(() => {
        if (isCurrentCheck()) {
          const advanced = document.getElementById('advanced-configuration') as HTMLDetailsElement | null;
          const provider = document.getElementById('provider-settings') as HTMLDetailsElement | null;
          if (advanced) advanced.open = true;
          if (provider) {
            provider.open = true;
            provider.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }
      }, 150);
    };

    const testProvider = async (
      label: string,
      kind: 'chat' | 'embedding',
      provider: string,
      apiKey: string,
      baseUrl: string,
      model: string,
    ): Promise<string | null> => {
      try {
        const { response, data } = await fetchJson('/api/test-provider', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind, provider, apiKey, baseUrl, model }),
        }, 20000);
        if (!response.ok || !data?.ok) {
          // 405 comes from the host, not the provider: the API is not deployed at this
          // address, so no key would make this test pass.
          if (response.status === 405 && !data?.error) {
            return `${label}: this host serves Curator’s pages but not its API (HTTP 405).`;
          }
          return `${label}: ${String(data?.error || `Test failed (HTTP ${response.status}).`).slice(0, 240)}`;
        }
        return null;
      } catch (error: any) {
        return `${label}: ${error?.name === 'AbortError' ? 'request timed out' : 'could not reach the provider'}.`;
      }
    };

    try {
      const health = await fetchStatusJson('/api/health');
      if (!health.response.ok || health.data?.ok !== true) {
        throw new Error(`Curator server returned HTTP ${health.response.status}.`);
      }

      const usage = await fetchStatusJson('/api/usage');
      if (!usage.response.ok || !Number.isFinite(Number(usage.data?.today?.apiCalls))) {
        throw new Error('Curator server activity tracking did not return a valid status.');
      }

      const semanticStatus = await fetchStatusJson('/api/semantic-status');
      if (!semanticStatus.response.ok) {
        throw new Error(`Service status returned HTTP ${semanticStatus.response.status}.`);
      }
      const serverGeminiConfigured = Boolean(semanticStatus.data?.geminiConfigured);
      if (!isCurrentCheck()) return;
      setServerGeminiAvailable(serverGeminiConfigured);

      const checks: Array<Promise<string | null>> = [];
      const chatKey = customApiKey.trim();
      const chatConfigured = aiProvider === 'openai-compatible'
        ? Boolean(chatKey && aiBaseUrl.trim() && aiModel.trim())
        : aiProvider === 'anthropic'
          ? Boolean(chatKey)
          : aiProvider === 'gemini'
            ? Boolean(chatKey || serverGeminiConfigured)
            : false;
      if (chatConfigured) {
        checks.push(testProvider('Digest writing', 'chat', aiProvider, chatKey, aiBaseUrl.trim(), aiModel.trim()));
      }

      const effectiveEmbeddingKey = embeddingApiKey.trim() || (embeddingKeyMatchesChatProvider ? chatKey : '');
      const effectiveEmbeddingBaseUrl = embeddingBaseUrl.trim() ||
        (embeddingKeyMatchesChatProvider ? aiBaseUrl.trim() : '');
      const embeddingConfigured = embeddingProvider === 'openai-compatible'
        ? Boolean(effectiveEmbeddingKey && effectiveEmbeddingBaseUrl)
        : embeddingProvider === 'gemini'
          ? Boolean(effectiveEmbeddingKey || serverGeminiConfigured)
          : false;
      if (embeddingConfigured) {
        checks.push(testProvider(
          'Topic matching',
          'embedding',
          embeddingProvider,
          effectiveEmbeddingKey,
          effectiveEmbeddingBaseUrl,
          embeddingModel.trim(),
        ));
      }

      const failures = (await Promise.all(checks)).filter((message): message is string => Boolean(message));
      if (!isCurrentCheck()) return;
      if (failures.length > 0) {
        flagIssue(`A configured provider did not respond successfully: ${failures.join(' ')}`);
        return;
      }

      setStartupApiStatus('healthy');
      setStartupApiMessage(checks.length > 0
        ? 'Curator API, server activity tracking, and configured providers are responding.'
        : 'Curator API and server activity tracking are responding. Built-in services are ready; no external provider needs checking.');
    } catch (error: any) {
      if (!isCurrentCheck()) return;
      setServerGeminiAvailable(false);
      // A server that does not answer is not something Settings can fix, and opening it would
      // hide the edition saved in this browser — the one thing a launch with no connection can
      // still read. Today already says which edition is on screen, so this is only reported here.
      setStartupApiStatus('issue');
      setStartupApiMessage(error?.name === 'AbortError'
        ? 'Curator’s server did not answer in time. The edition saved in this browser is still readable.'
        : 'Curator’s server could not be reached. The edition saved in this browser is still readable.');
    }
  };

  useEffect(() => {
    if (startupApiCheckStartedRef.current) return;
    startupApiCheckStartedRef.current = true;
    void checkStartupServices();
  }, []);

  useEffect(() => {
    safeSetItem('curator_serendipity', serendipityDial.toString());
  }, [serendipityDial]);

  useEffect(() => {
    if (digestCuratedAt > 0) {
      safeSetItem('curator_digest_curated_at', String(digestCuratedAt));
    }
  }, [digestCuratedAt]);

  // Hold the page still while a full-screen dialog is open, so the content behind it
  // cannot scroll out from under the reader's finger. Both elements are locked: which one
  // actually scrolls depends on the browser and on the page's overflow rules.
  useEffect(() => {
    if (!showSetupWizard && !showImportModal && !showAddSourceModal) return;
    const root = document.documentElement;
    const previousBody = document.body.style.overflow;
    const previousRoot = root.style.overflow;
    document.body.style.overflow = 'hidden';
    root.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousBody;
      root.style.overflow = previousRoot;
    };
  }, [showSetupWizard, showImportModal, showAddSourceModal]);

  useEffect(() => {
    if (!showDigestSettings) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowDigestSettings(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showDigestSettings]);

  // The three full-screen overlays are dialogs too: Escape closes the top one, Tab stays inside
  // it, and focus moves in when it opens instead of staying on the button behind.
  useEffect(() => {
    const overlay = showAddSourceModal
      ? addSourceOverlayRef.current
      : showImportModal
        ? importOverlayRef.current
        : showSetupWizard
          ? wizardOverlayRef.current
          : null;
    if (!overlay) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        if (showAddSourceModal) closeAddSourceModal();
        else if (showImportModal) setShowImportModal(false);
        else if (showSetupWizard) dismissSetupWizard();
        return;
      }
      trapTabKey(event, overlay);
    };

    window.addEventListener('keydown', onKeyDown, true);
    const focusTimer = window.setTimeout(() => {
      if (!overlay.contains(document.activeElement)) focusableWithin(overlay)[0]?.focus();
    }, 30);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [showAddSourceModal, showImportModal, showSetupWizard]);

  useEffect(() => {
    safeSetItem('curator_item_count', itemCount.toString());
  }, [itemCount]);

  useEffect(() => {
    safeSetItem('curator_custom_api_key', customApiKey);
  }, [customApiKey]);

  useEffect(() => {
    safeSetItem('curator_ai_base_url', aiBaseUrl);
  }, [aiBaseUrl]);

  useEffect(() => {
    safeSetItem('curator_ai_model', aiModel);
  }, [aiModel]);

  useEffect(() => {
    safeSetItem('curator_embedding_provider', embeddingProvider);
  }, [embeddingProvider]);

  useEffect(() => {
    safeSetItem('curator_embedding_api_key', embeddingApiKey);
  }, [embeddingApiKey]);

  useEffect(() => {
    safeSetItem('curator_embedding_base_url', embeddingBaseUrl);
  }, [embeddingBaseUrl]);

  useEffect(() => {
    safeSetItem('curator_embedding_model', embeddingModel);
  }, [embeddingModel]);

  useEffect(() => {
    safeSetJson('curator_read_sources', readSourceIds);
  }, [readSourceIds]);

  useEffect(() => {
    safeSetJson('curator_read_articles', readArticleIds);
  }, [readArticleIds]);

  useEffect(() => {
    // Pruned on the way out: the session keeps everything it has been reading, but the stored
    // profile cannot grow one record per story for as long as the reader keeps reading.
    safeSetJson('curator_reading_stats', pruneReadingStats(readingStats, { keepIds: idsInFrontOfReader() }).stats);
  }, [readingStats]);

  useEffect(() => {
    safeSetItem(READER_THEME_STORAGE_KEY, readerTheme);
  }, [readerTheme]);

  useEffect(() => {
    safeSetItem(READER_FACE_STORAGE_KEY, readerFace);
  }, [readerFace]);

  useEffect(() => {
    safeSetItem(READER_SIZE_STORAGE_KEY, String(readerSize));
  }, [readerSize]);

  useEffect(() => {
    // While setup is open, calibration votes accumulate first and one digest is built at the end.
    if (showSetupWizard) return;
    // Debounced so dragging the serendipity slider or tapping counts issues one request, not dozens.
    // Votes are deliberately not a trigger: a build started by a vote replaces the edition the
    // reader is part-way through, and the rebuild is allowed to pick already-read cards again.
    // A vote is a note for the next edition, as the toast says, so it only changes the payload.
    const timer = setTimeout(() => {
      // A fresh search owns the edition until it answers; a setting changed meanwhile is built
      // straight after that edition lands.
      if (freshRoundPendingRef.current) {
        deferredRebuildRef.current = true;
        return;
      }
      generateDigest();
    }, 450);
    return () => clearTimeout(timer);
  }, [itemCount, serendipityDial, interests, showSetupWizard, rebuildTick]);
  // Coming back to Today asks for today's edition. The page used to keep whatever was built at
  // launch until a setting changed, so a story published afterwards was never picked up. Only a
  // move into the tab builds (the launch build is the auto-build's job), and only once the
  // edition is older than the feed cache that a build would read.
  const lastOpenedTabRef = React.useRef(activeTab);
  useEffect(() => {
    const previous = lastOpenedTabRef.current;
    lastOpenedTabRef.current = activeTab;
    if (activeTab !== 'today' || previous === 'today') return;
    if (digestCuratedAt <= 0 || Date.now() - digestCuratedAt < EDITION_REOPEN_REBUILD_MS) return;
    if (showSetupWizard || sources.length === 0 || activeSources(sources).length === 0) return;
    if (freshRoundPendingRef.current || loadingDigest) return;
    generateDigest();
  }, [activeTab]);
  useEffect(() => {
    if (activeTab === 'feeds') {
      fetchFeedStream(selectedFeedSource || 'all');
    }
  }, [activeTab, selectedFeedSource]);

  useEffect(() => {
    if (activeTab === 'settings') {
      loadUsageStats();
      setStorageReport(measureStorage(readAppData()));
    }
  }, [activeTab]);

  const loadUsageStats = async () => {
    try {
      const res = await fetch('/api/usage');
      if (res.ok) setUsageStats(await res.json());
    } catch {
      // The tally is a convenience; a failure just leaves the last reading in place
    }
  };

  const fetchFeedStream = async (sourceTitle?: string) => {
    const requestId = ++feedStreamRequestRef.current;
    if (sources.length === 0) {
      setLoadingFeedStream(false);
      setFeedStreamArticles([]);
      setFeedStreamRenderKey(prev => prev + 1);
      return;
    }
    setLoadingFeedStream(true);
    try {
      const { data } = await postFeedStream(buildFeedStreamRequest(sourceTitle, activeSources(sources)));
      if (requestId !== feedStreamRequestRef.current) return;
      const articles = readFeedStreamArticles<DigestItem>(data);
      if (articles) {
        setFeedStreamArticles(articles);
        setFeedStreamRenderKey(prev => prev + 1);
        applySourceMetadata(articles);
      }
    } catch (e) {
      // fallback
    } finally {
      if (requestId === feedStreamRequestRef.current) setLoadingFeedStream(false);
    }
  };

  const handleOpenFeedStream = (sourceTitle: string, sourceId?: string, returnTo?: 'sources') => {
    // The tab/source effect performs the fetch; calling it here too caused a duplicate request
    if (returnTo === 'sources') setFeedReturnToSources(true);
    setSelectedFeedSource(sourceTitle);
    setActiveTab('feeds');

    if (sourceId) {
      if (!readSourceIds.includes(sourceId)) {
        setReadSourceIds(prev => [...prev, sourceId]);
        const matched = sources.find(s => s.id === sourceId);
        showToast('Marked updates as read');
      }
    } else if (sourceTitle && sourceTitle !== 'all') {
      const match = sources.find(
        s => s.title.toLowerCase() === sourceTitle.toLowerCase() ||
             sourceTitle.toLowerCase().includes(s.title.toLowerCase())
      );
      if (match && !readSourceIds.includes(match.id)) {
        setReadSourceIds(prev => [...prev, match.id]);
        showToast('Marked updates as read');
      }
    }
  };

  const markAllSourcesAsRead = () => {
    const all = sources.map(s => s.id);
    setReadSourceIds(all);
    showToast('All feeds marked as read — dots dismissed');
  };

  const markAllSourcesAsUnread = () => {
    setReadSourceIds([]);
    showToast('Unread indicators reset');
  };

  // Narrowing the stream starts it again at one page, so switching back to every entry does not
  // land mid-list in a scroll the reader never made.
  const toggleTodayOnly = () => {
    setFeedTodayOnly(previous => !previous);
    setFeedVisibleCount(LIST_PAGE_SIZE);
  };

  // Every article carries its feed's own blurb and proves the feed was just read, so cache
  // both on the matching source: the description stays available offline, and the row's
  // sync status is honest without any extra request.
  const applySourceMetadata = (items: Array<{ source?: string; sourceDescription?: string }>) => {
    if (!items || items.length === 0) return;
    const seen = new Set<string>();
    const descriptions = new Map<string, string>();
    items.forEach(item => {
      const name = (item?.source || '').trim().toLowerCase();
      if (!name) return;
      seen.add(name);
      const description = (item?.sourceDescription || '').trim();
      if (description && !descriptions.has(name)) descriptions.set(name, description);
    });
    if (seen.size === 0) return;

    const syncedAt = Date.now();
    setSources(prev => {
      let changed = false;
      const next = prev.map(src => {
        const key = src.title.trim().toLowerCase();
        if (!seen.has(key)) return src;
        const description = descriptions.get(key) || src.description;
        // A run of overlapping fetches within a minute must not churn state or storage
        const alreadyFresh = src.status === 'active' && !src.failingReason &&
          src.description === description &&
          typeof src.lastSyncedAt === 'number' && syncedAt - src.lastSyncedAt < 60 * 1000;
        if (alreadyFresh) return src;
        changed = true;
        return {
          ...src,
          description,
          descriptionFetchFailed: description ? false : src.descriptionFetchFailed,
          lastSyncedAt: syncedAt,
          status: 'active' as const,
          failingReason: undefined,
          // A feed that answered has not failed in a row any more.
          consecutiveFailures: 0,
        };
      });
      return changed ? next : prev;
    });
  };

  // The digest run also reports which feeds failed. Mark those sources as needing attention,
  // so "Tap to review sources" lands on the rows that actually broke instead of a wall of
  // "Active" with no sign of the problem.
  const applyFeedReport = (report: { failed?: Array<{ title?: string; feedUrl?: string; reason?: string }> } | null) => {
    const failed = Array.isArray(report?.failed) ? report!.failed! : [];
    if (failed.length === 0) return;
    setSources(prev => {
      const next = prev.map(src => {
        // Address first, so a feed that failed is the row marked, not its namesake.
        const match = failed.find(entry => matchFailedSource(prev, entry) === src);
        if (!match) return src;
        return { ...src, status: 'failing' as const, failingReason: (match.reason || 'This feed returned nothing.').trim() };
      });
      // The failure count is what pauses a feed that has stopped working for good.
      return applyFeedFailures(next, failed);
    });
  };

  const generateDigest = async (options?: { fresh?: boolean }) => {
    if (sources.length === 0) {
      if (options?.fresh) showToast('Add or import subscriptions in Sources before building an edition');
      return;
    }
    // Every feed paused is a library the reader still has, and an edition that cannot exist.
    // Say so here rather than sending an empty list and reporting it as a server failure.
    if (activeSources(sources).length === 0) {
      showToast('Every feed is paused — resume one in Sources to build an edition');
      return;
    }
    const requestId = ++digestRequestRef.current;
    if (options?.fresh) freshRoundPendingRef.current = true;
    // A build replaces the one it cancelled, so the folio's word follows the request that is
    // actually running: fresh re-reads every feed, anything else only rebuilds the edition.
    setFreshBuildRunning(Boolean(options?.fresh));
    // A retry must cancel the request it replaces, and a request that never answers has to
    // end in a retryable state rather than an endless "Synthesizing…".
    digestAbortRef.current?.abort();
    const controller = new AbortController();
    digestAbortRef.current = controller;
    setLoadingDigest(true);
    setDigestError(null);
    setDigestSlow(false);
    const timeout = window.setTimeout(() => controller.abort(), DIGEST_TIMEOUT_MS);
    const slowHint = window.setTimeout(() => {
      if (requestId === digestRequestRef.current) setDigestSlow(true);
    }, DIGEST_SLOW_HINT_MS);
    try {
      // Freshness history and the reading tally live in this browser; the request module turns
      // them, the profile and the provider settings into the payload the server ranks against.
      const shownHistory = readShownHistory(safeGetItem('curator_digest_history'));
      // A cached edition from an earlier day is not the edition the reader is in: its cards are
      // history, so they are neither kept nor treated as unseen. A build made today keeps its
      // own cards, which is what stops a settings change from emptying the page being read.
      const currentDigestIds = digest.length > 0 && digestCuratedAt > 0
        && new Date(digestCuratedAt).toDateString() !== new Date().toDateString()
        ? []
        : digest.map(item => item.id);
      const payload = buildDigestRequest({
        sources: activeSources(sources),
        signals,
        interests,
        feedback: semanticFeedback,
        readingStats: readReadingStats(safeGetItem('curator_reading_stats')),
        shownHistory,
        currentDigestIds,
        savedIds,
        mutedIds: Object.keys(mutedCards),
        serendipityDial,
        itemCount,
        model: {
          provider: aiProvider,
          apiKey: customApiKey,
          baseUrl: aiBaseUrl,
          model: aiModel,
          embeddingProvider,
          embeddingApiKey,
          embeddingBaseUrl,
          embeddingModel,
        },
        fresh: Boolean(options?.fresh),
      });

      const { status, data } = await postDigest(payload, { signal: controller.signal });
      if (requestId !== digestRequestRef.current) return;
      const outcome = digestOutcome<DigestItem>(status, data, digest.length > 0);
      if (outcome.kind === 'error') {
        if (outcome.surface === 'card') setDigestError(outcome.message);
        else showToast(outcome.message);
        return;
      }
      setDigestError(null);
      setDigestOffline(false);
      if (outcome.kind === 'empty') {
        if (options?.fresh) showToast(EMPTY_DIGEST_TOAST);
        return;
      }
      if (outcome.items.length > 0) {
        const builtAt = Date.now();
        // The run's own account of the day, kept with the edition it produced.
        const read = Number(outcome.feedReport?.feedsRead);
        const withNews = Number(outcome.feedReport?.feedsWithNews);
        const counts = Number.isFinite(read) && read > 0
          ? { read, withNews: Number.isFinite(withNews) && withNews >= 0 ? withNews : 0 }
          : null;
        // Only an edition that actually arrives is stamped. "Nothing new" leaves the edition on
        // screen as old as it was, so a later rebuild still treats its cards as history.
        setDigestCuratedAt(builtAt);
        setDigest(outcome.items);
        setEditionFeedCounts(counts);
        safeSetJson('curator_digest_cache', {
          curatedAt: builtAt,
          items: outcome.items,
          ...(counts ? { feedsRead: counts.read, feedsWithNews: counts.withNews } : {}),
        });
        // The edition that just arrived joins the archive, so tomorrow's miss is not a loss.
        setEditions(prev => recordEdition(prev, builtAt, outcome.items));
        applySourceMetadata(outcome.items);
        if (outcome.semanticSummary) setSemanticSummary(outcome.semanticSummary);
        if (outcome.feedReport) {
          setFeedReport(outcome.feedReport);
          applyFeedReport(outcome.feedReport);
        }
        safeSetJson('curator_digest_history', shownHistoryAfter(shownHistory, outcome.items, Date.now()));
        if (options?.fresh) {
          showToast(`Edition refreshed · ${outcome.items.length} ${outcome.items.length === 1 ? 'story' : 'stories'}`);
        }
      }
    } catch {
      if (requestId !== digestRequestRef.current) return;
      // With stories already on screen a toast is enough; an empty screen needs a card that
      // stays put, because a passing message looks identical to "nothing to read today".
      const failure = digestTransportFailure(controller.signal.aborted);
      setDigestOffline(true);
      if (digest.length === 0) setDigestError(failure.message);
      else showToast(failure.toast);
    } finally {
      window.clearTimeout(timeout);
      window.clearTimeout(slowHint);
      if (digestAbortRef.current === controller) digestAbortRef.current = null;
      if (requestId === digestRequestRef.current) {
        if (options?.fresh) {
          freshRoundPendingRef.current = false;
          // The setting that was waiting now builds against the edition that just arrived.
          if (deferredRebuildRef.current) {
            deferredRebuildRef.current = false;
            setRebuildTick(tick => tick + 1);
          }
        }
        setLoadingDigest(false);
        setFreshBuildRunning(false);
        setDigestSlow(false);
      }
    }
  };

  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [pendingReset, setPendingReset] = useState(false);
  const [pendingDeadDelete, setPendingDeadDelete] = useState(false);

  useEffect(() => {
    if (!pendingDeleteId && !pendingReset) return;
    const t = setTimeout(() => { setPendingDeleteId(null); setPendingReset(false); }, UNDO_WINDOW_MS);
    return () => clearTimeout(t);
  }, [pendingDeleteId, pendingReset]);

  const showToast = (
    msg: string,
    actionLabel?: string,
    onAction?: () => void,
    actionIcon?: React.ComponentType<{ className?: string }>
  ) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    const item = {
      id: Math.random().toString(36).substring(2, 9),
      message: msg,
      actionLabel,
      onAction,
      actionIcon
    };
    setActiveToast(item);
    toastTimeoutRef.current = setTimeout(() => {
      setActiveToast(prev => (prev?.id === item.id ? null : prev));
    }, onAction ? UNDO_WINDOW_MS : NOTICE_MS);
  };

  // A home-screen app carries no browser chrome to come back with, so a plain link can take the
  // reader off Curator with no way home. A new window leaves the reading page exactly where it
  // was. When the browser refuses that window, the reader decides whether to follow the link
  // here rather than being sent there without a way back.
  const openExternal = (url?: string | null): boolean => {
    if (!url || url === '#') return false;
    try {
      const opened = window.open(url, '_blank');
      if (opened) {
        try { opened.opener = null; } catch { /* cross-origin: already severed */ }
        return true;
      }
    } catch {
      // A browser policy can reject the new context; never replace Curator with the destination.
    }
    showToast('This browser blocked a new window.', 'Open here', () => { window.location.assign(url); }, ExternalLink);
    return false;
  };

  // Modified clicks (a new tab, a new window, a download) keep the browser's own behaviour.
  const handleExternalClick = (event: React.MouseEvent<HTMLAnchorElement>, url?: string | null): boolean => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
    event.preventDefault();
    return openExternal(url);
  };

  const recordSemanticFeedback = (item: DigestItem, vote: 'like' | 'dislike') => {
    // The title travels as its own field, so the excerpt is the body only; the engine joins them.
    const text = `${item.summary || ''}\n${item.fullText || ''}`
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 3000);
    setSemanticFeedback(prev => [
      ...prev.filter(entry => entry.id !== item.id),
      { id: item.id, vote, title: item.title, text, timestamp: Date.now(), source: item.source, folder: item.folder },
    ].slice(-40));
  };

  const removeSemanticFeedback = (itemId: string) => {
    setSemanticFeedback(prev => prev.filter(entry => entry.id !== itemId));
  };

  const markSetupComplete = () => {
    safeSetItem('curator_setup_complete', '1');
  };

  const openSetupWizard = () => {
    setSetupStep(1);
    setSetupError(null);
    setCalibrationIndex(0);
    setCalibrationVotes(0);
    setShowSetupWizard(true);
  };

  const dismissSetupWizard = () => {
    markSetupComplete();
    setShowSetupWizard(false);
  };

  const finishSetup = () => {
    markSetupComplete();
    setShowSetupWizard(false);
    showToast(calibrationVotes > 0
      ? `Calibrated with ${calibrationVotes} verdict${calibrationVotes === 1 ? '' : 's'} — building your digest`
      : 'Setup saved — building your digest');
  };

  const loadCalibration = async () => {
    if (sources.length === 0) {
      setSetupError('Add or import a source before calibrating Curator.');
      return;
    }
    setLoadingCalibration(true);
    setSetupError(null);
    try {
      const { status, data } = await postCalibration(
        buildCalibrationRequest(activeSources(sources), semanticFeedback.map(entry => entry.id)),
      );
      const outcome = readCalibrationOutcome<DigestItem>(status, data);
      if (outcome.kind === 'error') {
        setSetupError(outcome.message);
        return;
      }
      setCalibrationCandidates(outcome.candidates);
      applySourceMetadata(outcome.candidates);
      setCalibrationIndex(0);
      setCalibrationVotes(0);
      setSetupStep(2);
    } catch {
      setSetupError(CALIBRATION_UNREACHABLE);
    } finally {
      setLoadingCalibration(false);
    }
  };

  const answerCalibration = (item: DigestItem, vote: 'like' | 'dislike') => {
    recordSemanticFeedback(item, vote);
    setCalibrationVotes(prev => prev + 1);
    const nextIndex = calibrationIndex + 1;
    setCalibrationIndex(nextIndex);
    if (nextIndex >= calibrationCandidates.length) {
      setSetupStep(3);
    }
  };

  const handleMore = (item: DigestItem) => {
    const alreadyMore = (signals.moreIds || []).includes(item.id);
    const existingFeedback = semanticFeedback.find(entry => entry.id === item.id);
    if (alreadyMore && existingFeedback?.vote === 'like') {
      setSignals(prev => ({
        ...prev,
        moreIds: (prev.moreIds || []).filter(id => id !== item.id),
        moreTopics: [],
        lessTopics: [],
        more: [],
        less: [],
      }));
      removeSemanticFeedback(item.id);
      showToast('Undone — this story is back to unrated');
      return;
    }
    if (alreadyMore) {
      setSignals(prev => ({
        ...prev,
        lessIds: (prev.lessIds || []).filter(id => id !== item.id),
        moreTopics: [],
        lessTopics: [],
        more: [],
        less: [],
      }));
      recordSemanticFeedback(item, 'like');
      showToast('More like this — noted for your next edition');
      return;
    }

    setSignals(prev => ({
      ...prev,
      moreIds: Array.from(new Set([...(prev.moreIds || []), item.id])),
      lessIds: (prev.lessIds || []).filter(id => id !== item.id),
      moreTopics: [],
      lessTopics: [],
      more: [],
      less: [],
    }));
    recordSemanticFeedback(item, 'like');
    showToast('More like this — noted for your next edition');
  };

  const handleLess = (item: DigestItem) => {
    const isAlreadyLess = (signals.lessIds || []).includes(item.id);
    const existingFeedback = semanticFeedback.find(entry => entry.id === item.id);
    if (isAlreadyLess && !mutedCards[item.id]) {
      if (existingFeedback?.vote === 'dislike') {
        undoHandleLess(item.id);
      } else {
        recordSemanticFeedback(item, 'dislike');
        showToast('Less like this — noted for your next edition');
      }
      return;
    }

    setSignals(prev => ({
      ...prev,
      lessIds: Array.from(new Set([...(prev.lessIds || []), item.id])),
      moreIds: (prev.moreIds || []).filter(id => id !== item.id),
      moreTopics: [],
      lessTopics: [],
      more: [],
      less: [],
    }));
    recordSemanticFeedback(item, 'dislike');

    // Retain in mutedCards so the card slot shows an inline Undo fallback
    setMutedCards(prev => ({
      ...prev,
      [item.id]: item
    }));

    showToast('Less like this', 'Undo', () => undoHandleLess(item.id));
  };

  const undoHandleLess = (itemId: string) => {
    const item = mutedCards[itemId] || digest.find(d => d.id === itemId) || feedStreamArticles.find(d => d.id === itemId);

    setMutedCards(prev => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    removeSemanticFeedback(itemId);

    setSignals(prev => ({
      ...prev,
      lessIds: (prev.lessIds || []).filter(id => id !== itemId),
      moreTopics: [],
      lessTopics: [],
      more: [],
      less: [],
    }));

    showToast('Story restored');
  };

  const permanentlyDismissMuted = (itemId: string) => {
    setMutedCards(prev => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    setDigest(prev => prev.filter(d => d.id !== itemId));
  };

  const handleSave = (item: DigestItem) => {
    const isSaved = savedIds.includes(item.id);
    if (isSaved) {
      setSavedIds(prev => prev.filter(id => id !== item.id));
      setSavedArticles(prev => prev.filter(a => a.id !== item.id));
      showToast('Removed from saved items', 'Undo', () => {
        setSavedIds(prev => (prev.includes(item.id) ? prev : [...prev, item.id]));
        setSavedArticles(prev => [item, ...prev.filter(a => a.id !== item.id)]);
      });
    } else {
      setSavedIds(prev => [...prev, item.id]);
      setSavedArticles(prev => [item, ...prev.filter(a => a.id !== item.id)]);
      showToast('Saved to your reading queue');
    }
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newSourceValidating) return;
    const trimmedTitle = newSourceTitle.trim();
    // A reader usually has the publication's address rather than its feed's, so a bare domain
    // is completed here and the server is asked for the feed either way: it answers the address
    // itself when that is a feed, and otherwise the feed that page publishes. Everything below
    // judges the address Curator proved, not the one that was typed.
    const trimmedUrl = ensureHttpProtocol(newSourceUrl);
    // Novalidate on the form means iOS Safari, which shows no native message for a bad
    // type="url" value, still reaches this handler and gets the inline error below.
    if (!trimmedTitle) {
      setNewSourceTitleError('Give the source a name, e.g. "Marginal Revolution".');
      return;
    }
    setNewSourceTitleError(null);
    if (!trimmedUrl) {
      setNewSourceUrlError('A website or feed address is required — it is where Curator fetches new stories.');
      return;
    }
    if (!/^https?:\/\/(localhost(:\d+)?|127\.0\.0\.1(:\d+)?|\S+\.\S+)/i.test(trimmedUrl)) {
      setNewSourceUrlError(`"${trimmedUrl}" does not look like a web address. Try https://example.com or https://example.com/feed.xml.`);
      return;
    }
    setNewSourceUrlError(null);
    // A source is only "active" once Curator has actually read its feed: a page with no feed,
    // a 404 or a login page used to be added and then quietly fail in every digest.
    const validationController = new AbortController();
    addSourceValidationAbortRef.current = validationController;
    setNewSourceValidating(true);
    let provenFeedUrl = trimmedUrl;
    let feedItemCount = 0;
    try {
      const lookup = await fetch('/api/resolve-feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmedUrl }),
        signal: validationController.signal,
      });
      const found = await lookup.json().catch(() => ({}));
      if (validationController.signal.aborted) return;
      if (!lookup.ok || !found?.ok || typeof found.feedUrl !== 'string') {
        setNewSourceUrlError(
          'No RSS or Atom feed was found at that address. Try the feed\u2019s own link, e.g. https://example.com/feed.xml.'
        );
        return;
      }
      provenFeedUrl = found.feedUrl;
      feedItemCount = Number(found.itemCount) || 0;
      // The address found is the one that lands in the library, so it is the one a duplicate is
      // judged against: the page address a reader typed never matches a feed.
      if (sources.some(source => normalizeFeedUrl(source.feedUrl) === normalizeFeedUrl(provenFeedUrl))) {
        setNewSourceUrlError('That feed is already in your sources.');
        return;
      }
    } catch {
      if (!validationController.signal.aborted) {
        setNewSourceUrlError('Could not reach the server to look up that address. Try again in a moment.');
      }
      return;
    } finally {
      if (addSourceValidationAbortRef.current === validationController) {
        addSourceValidationAbortRef.current = null;
        setNewSourceValidating(false);
      }
    }
    if (validationController.signal.aborted) return;

    const requestedFolder = newSourceFolder.trim();
    const chosenFolder = sources
      .map(src => displayFolder(src.folder))
      .find(folder => folder.toLowerCase() === requestedFolder.toLowerCase()) || requestedFolder || 'General';
    const newSrc: SourceItem = {
      id: 'src_' + Date.now(),
      title: trimmedTitle,
      feedUrl: provenFeedUrl,
      folder: chosenFolder,
      categories: [chosenFolder],
      status: 'active'
    };
    setSources(prev => [newSrc, ...prev]);
    setNewSourceFolder(newSrc.folder);
    setNewSourceFolderCustom(false);
    setNewSourceTitle('');
    setNewSourceUrl('');
    setNewSourceTitleError(null);
    setNewSourceUrlError(null);
    closeAddSourceModal();
    showToast(
      normalizeFeedUrl(provenFeedUrl) === normalizeFeedUrl(trimmedUrl)
        ? `Feed added · ${feedItemCount} recent ${feedItemCount === 1 ? 'story' : 'stories'} found`
        : `Feed added · found ${formatFeedUrlForDisplay(provenFeedUrl)} · ${feedItemCount} recent ${feedItemCount === 1 ? 'story' : 'stories'} found`
    );
  };

  const toggleSourceCategory = (sourceId: string, category: string) => {
    setSources(prev => prev.map(source => {
      if (source.id !== sourceId) return source;
      const categories = normalizeCategoryLabels(source.categories, source.folder);
      const isSelected = categories.some(value => value.toLowerCase() === category.toLowerCase());
      return {
        ...source,
        categories: isSelected
          ? categories.filter(value => value.toLowerCase() !== category.toLowerCase())
          : [...categories, category],
      };
    }));
  };

  const addSourceCategory = (source: SourceItem) => {
    const typed = categoryDraft.replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!typed) return;
    const category = sourceCategories.find(value => value.toLowerCase() === typed.toLowerCase()) || typed;
    setSources(prev => prev.map(item => {
      if (item.id !== source.id) return item;
      const categories = normalizeCategoryLabels(item.categories, item.folder);
      if (categories.some(value => value.toLowerCase() === category.toLowerCase())) return item;
      return { ...item, categories: [...categories, category] };
    }));
    setCategoryDraft('');
  };

  const handleDeleteSource = (id: string) => {
    if (pendingDeleteId !== id) {
      setPendingDeleteId(id);
      showToast('Tap again to delete this feed');
      return;
    }
    setPendingDeleteId(null);
    const removed = sources.find(s => s.id === id);
    setSources(prev => prev.filter(s => s.id !== id));
    showToast(
      'Source removed',
      'Undo',
      () => {
        if (removed) setSources(prev => (prev.some(s => s.id === removed.id) ? prev : [removed, ...prev]));
      }
    );
  };

  // One pass over the failed list: feeds that look closed, moved or inactive go together, after a
  // single confirmation. A feed that is only quiet right now is left where it is.
  const deleteDeadSources = () => {
    const dead = sources.filter(src => src.status === 'failing' && explainFeedFailure(src.failingReason).likelyDead);
    if (dead.length === 0) {
      setPendingDeadDelete(false);
      return;
    }
    const deadIds = new Set(dead.map(src => src.id));
    setSources(prev => prev.filter(src => !deadIds.has(src.id)));
    setPendingDeadDelete(false);
    showToast(
      `Removed ${dead.length} dead ${dead.length === 1 ? 'feed' : 'feeds'}`,
      'Undo',
      () => setSources(prev => [...dead.filter(src => !prev.some(entry => entry.id === src.id)), ...prev])
    );
  };

  const processOpmlText = async (rawText: string, options?: { skipConfirm?: boolean }) => {
    if (!rawText.trim()) return;
    // Importing merges, so an existing list is never replaced — but say so before the first file.
    if (!options?.skipConfirm && sources.length > 0) {
      setPendingImportText(rawText);
      return;
    }
    setIsImportingOpml(true);
    setImportError(null);
    setImportResult(null);
    try {
      const res = await fetch('/api/parse-opml', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          opmlText: rawText,
          // The server skips these, so an import only reads what is actually new.
          knownFeedUrls: sources.map(source => source.feedUrl),
        })
      });
      const responseText = await res.text();
      let data: any = null;
      try {
        data = responseText ? JSON.parse(responseText) : null;
      } catch {
        // The server may return a non-JSON error page, such as for an oversized request.
      }
      if (!res.ok) {
        setImportError(res.status === 413
          ? 'This OPML file is too large to import. Try a smaller export.'
          : data?.error || `Could not parse subscription file (HTTP ${res.status}).`);
        return;
      }
      if (!data || typeof data !== 'object') {
        setImportError('The OPML import service returned an invalid response. Please try again.');
        return;
      }
      if (data.success && data.sources) {
        // The server returned only the feeds it read; whatever it refused comes back in `unread`
        // and is reported here instead of being added.
        const added: SourceItem[] = (data.sources as SourceItem[]).map((source, index) => ({
          ...source,
          id: `src_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
          categories: normalizeCategoryLabels(source.categories, source.folder),
        }));
        const unread: Array<{ title: string; feedUrl: string; reason: string }> = Array.isArray(data.unread) ? data.unread : [];
        const duplicates = Number(data.duplicates) || 0;
        if (added.length > 0) setSources(prev => [...added, ...prev]);
        setImportResult({
          totalImported: added.length,
          duplicates,
          unread,
          failures: data.failures || []
        });
        showToast(
          added.length === 0
            ? unread.length > 0
              ? `No feeds added — ${unread.length} could not be read`
              : `No new feeds — ${duplicates === 1 ? 'the only feed in that file is' : `all ${duplicates} feeds are`} already in your list`
            : `Added ${added.length} ${added.length === 1 ? 'feed' : 'feeds'}${duplicates > 0 ? ` · ${duplicates} already in your list` : ''}${unread.length > 0 ? ` · ${unread.length} could not be read` : ''}`
        );
      }
    } catch (e) {
      setImportError('Unable to reach the OPML import service. Please try again.');
    } finally {
      setIsImportingOpml(false);
    }
  };

  const handleImportOPML = async () => {
    await processOpmlText(importText);
  };

  const handleOpmlFileSelected = async (file: File) => {
    setImportFileName(file.name);
    setImportError(null);
    try {
      const text = await file.text();
      setImportText(text);
      await processOpmlText(text);
    } catch (e) {
      setImportError('Could not read the selected file.');
    }
  };

  const openImportModal = () => {
    setImportError(null);
    setImportResult(null);
    setImportFileName(null);
    setPendingImportText(null);
    setShowImportModal(true);
  };

  const resetDiscoverSearch = (clearQuery: boolean) => {
    discoverRequestRef.current += 1;
    discoverAbortRef.current?.abort();
    discoverAbortRef.current = null;
    setIsDiscovering(false);
    if (clearQuery) setDiscoverQuery('');
    setDiscoverError(null);
    setDiscoverResults([]);
    setDiscoverGroundingLinks([]);
    setDiscoverAiAssisted(null);
    setDiscoverAllInLibrary(false);
    setHasSearchedSources(false);
  };

  const stopDiscoverSources = () => resetDiscoverSearch(false);
  const clearDiscoverSearch = () => resetDiscoverSearch(true);

  const handleDiscoverSources = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = discoverQuery.trim();
    if (!q || isDiscovering) return;

    const controller = new AbortController();
    const requestId = ++discoverRequestRef.current;
    discoverAbortRef.current = controller;
    setIsDiscovering(true);
    setDiscoverError(null);
    setDiscoverResults([]);
    setDiscoverGroundingLinks([]);
    setDiscoverAiAssisted(null);
    setDiscoverAllInLibrary(false);
    setHasSearchedSources(true);
    try {
      const res = await fetch('/api/discover-sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // The library goes along with the search so the same feeds are never offered again.
        body: JSON.stringify({ query: q, apiKey: customApiKey, existing: sources.map(s => s.feedUrl) }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (requestId !== discoverRequestRef.current) return;
      if (!res.ok) {
        setDiscoverError(data.error || 'Search failed.');
        setDiscoverResults([]);
        setDiscoverGroundingLinks([]);
        setDiscoverAiAssisted(null);
        setDiscoverAllInLibrary(false);
        return;
      }
      setDiscoverResults(Array.isArray(data.results) ? data.results : []);
      setDiscoverGroundingLinks(Array.isArray(data.groundingLinks) ? data.groundingLinks : []);
      setDiscoverAiAssisted(typeof data.aiAssisted === 'boolean' ? data.aiAssisted : null);
      setDiscoverAllInLibrary(data.allMatchesAlreadyFollowed === true);
    } catch {
      if (requestId !== discoverRequestRef.current) return;
      if (!controller.signal.aborted) {
        setDiscoverError('Could not reach the search service.');
        setDiscoverResults([]);
        setDiscoverAiAssisted(null);
        setDiscoverAllInLibrary(false);
      }
    } finally {
      if (requestId === discoverRequestRef.current) {
        discoverAbortRef.current = null;
        setIsDiscovering(false);
      }
    }
  };

  const handleAddDiscoveredSource = (item: DiscoveredSource) => {
    if (!item.feedUrl) return;
    const normalizedFeedUrl = normalizeFeedUrl(item.feedUrl);
    const alreadyExists = sources.some(s => normalizeFeedUrl(s.feedUrl) === normalizedFeedUrl);
    if (alreadyExists) {
      showToast('That feed is already in your sources');
      return;
    }
    // Discovery hands its folder to the add-source flow as a suggestion: one tap accepts
    // it, the folder control stays the manual fine-tune before anything is added.
    addSourceSuggestAbortRef.current?.abort();
    setNewSourceTitle(item.title);
    setNewSourceUrl(item.feedUrl);
    setNewSourceTitleError(null);
    setNewSourceUrlError(null);
    setNewSourceFolder('General');
    setNewSourceFolderCustom(false);
    setNewSourceValidating(false);
    setNewSourceSuggesting(false);
    const discoveredFolder = (item.folder || '').trim();
    addSourcePrefillUrlRef.current = item.feedUrl;
    if (discoveredFolder && discoveredFolder.toLowerCase() !== 'general') {
      setNewSourceSuggestion(discoveredFolder.slice(0, 40));
      setNewSourceSuggestionReason(`From search: ${item.title}`);
    } else {
      setNewSourceSuggestion(null);
      setNewSourceSuggestionReason(null);
    }
    window.history.pushState({ ...(window.history.state || {}), curatorAddSource: true }, '');
    addSourceHistoryRef.current = true;
    setShowAddSourceModal(true);
  };

  const handleExportOPML = () => {
    const escapeXmlAttribute = (value: string) => value
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const opmlContent = `<?xml version="1.0" encoding="UTF-8"?>
<opml version="1.0">
  <head>
    <title>Curator Subscriptions Export</title>
  </head>
  <body>
    ${sources.map(s => `<outline text="${escapeXmlAttribute(s.title)}" title="${escapeXmlAttribute(s.title)}" type="rss" xmlUrl="${escapeXmlAttribute(s.feedUrl)}" category="${escapeXmlAttribute(s.folder)}" curatorCategories="${escapeXmlAttribute(JSON.stringify(normalizeCategoryLabels(s.categories, s.folder)))}"/>`).join('\n    ')}
  </body>
</opml>`;
    const blob = new Blob([opmlContent], { type: 'text/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'curator_subscriptions.opml';
    a.click();
    showToast('Subscription list exported successfully');
  };

  // A site that publishes nothing larger than a 16×16 icon has no sharper copy to fetch, so
  // stretching it to card size is what made it look blurred. Marked here, drawn as crisp
  // pixels by CSS.
  const markTinyIcon = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const image = event.currentTarget;
    if (image.naturalWidth > 0 && image.naturalWidth < 48) image.dataset.tinyIcon = 'true';
  };

  const getSourceAvatar = (feedUrl?: string): string | undefined => {
    if (!feedUrl) return undefined;
    let hostname: string | undefined;
    try {
      const url = new URL(feedUrl);
      hostname = url.hostname;
      // A scraped publication is stored as our own generated-feed link, so the icon has to be
      // asked for using the site it wraps rather than this host.
      if (/\/api\/generated-feed$/.test(url.pathname)) {
        const target = url.searchParams.get('url');
        if (target) hostname = new URL(target).hostname;
      }
    } catch (e) {
      return undefined;
    }
    if (!hostname || !hostname.includes('.')) return undefined;
    // Served by our own server and cached there: no third-party request per card. The version
    // is part of the URL so a browser that cached a small icon before the server learned to
    // look for a sharper one asks again instead of keeping the blurry copy for a week.
    return `/api/favicon?domain=${encodeURIComponent(hostname)}&v=2`;
  };

  const formatSyncTime = (timestamp?: number): string => {
    if (!timestamp) return 'Not synced yet';
    const diff = Math.max(0, Date.now() - timestamp);
    if (diff < 60 * 1000) return 'Just now';
    const mins = Math.floor(diff / (60 * 1000));
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  // A failed feed's last delivery tells a brand-new failure from one that has been dead for
  // months, so anything older than a day is dated as well as counted.
  const formatLastDelivery = (timestamp?: number): string => {
    if (!timestamp) return '';
    const diff = Math.max(0, Date.now() - timestamp);
    if (diff < 24 * 60 * 60 * 1000) return formatSyncTime(timestamp);
    const date = new Date(timestamp);
    const day = date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
    });
    return `${day} · ${Math.floor(diff / (24 * 60 * 60 * 1000))}d ago`;
  };

  // "4 min ago · Nov 20": how long ago the edition was built, then its date, so nobody has to
  // work out whether "Nov 20 at 6:03 AM" is today. The year only appears when it differs.
  const formatCuratedAt = (value: number): string => {
    if (!Number.isFinite(value) || value <= 0) return '';
    const d = new Date(value);
    // Always carry the year: an edition can be months old, and "Nov 17" on its own is a guess.
    const date = d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
    const relative = formatSyncTime(value);
    return `${relative === 'Just now' ? 'just now' : relative} · ${date}`;
  };

  // Pounds, with enough precision that a few tenths of a penny still show
  const formatGbp = (value: number): string => {
    const safe = Number.isFinite(value) ? value : 0;
    if (safe === 0) return '0.00';
    return safe < 0.01 ? safe.toFixed(4) : safe.toFixed(2);
  };

  const formatTokens = (value: number): string => {
    const safe = Number.isFinite(value) ? value : 0;
    if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(2)}M`;
    if (safe >= 1000) return `${(safe / 1000).toFixed(1)}k`;
    return String(Math.round(safe));
  };

  // A Substack feed often carries the writer's name in the publication's own title, which put
  // "By Sam Freedman" straight after "Comment is Freed (Sam Freedman)". Say it once.
  const bylineFor = (item: { author?: string; source: string }): string => {
    const author = (item.author || '').trim();
    if (!author) return '';
    return item.source.toLowerCase().includes(author.toLowerCase()) ? '' : `By ${author}`;
  };

  // A byline wraps like typeset copy: the dot stays with the word before it, so a narrow screen
  // never opens a line with a stray "·". The read time drops out below the small breakpoint.
  const bylineLineFor = (item: { author?: string; source: string; publishedAt?: string; publishedAtMs?: number; readTime?: string }) => {
    // "Today · 12h ago" is one chunk: it moves to the next line whole rather than splitting "12h"
    // from "ago". The author's name is still free to wrap.
    const published = decodeEntities(publishDateLabel(item)).replace(/ /g, '\u00A0');
    const lead = [bylineFor(item), published].filter(Boolean).join('\u00A0· ');
    return { lead, readTime: decodeEntities(item.readTime || '') };
  };

  const getShortSourceTitle = (title: string): string => {
    if (!title) return '';
    let clean = title.trim();
    // Strip leading articles and honorifics
    clean = clean.replace(/^(the|a|an)\s+/i, '');
    clean = clean.replace(/^dr\.?\s+/i, '');

    // Canonical source abbreviations for concise circle labels
    if (/^Stratechery/i.test(clean)) return 'Stratechery';
    if (/^Marginal Revolution/i.test(clean)) return 'Marginal Rev';
    if (/^World Politics/i.test(clean)) return 'World History';
    if (/^Long Now/i.test(clean)) return 'Long Now';
    if (/^Rest of World/i.test(clean)) return 'Rest of World';
    if (/^Dan Luu/i.test(clean)) return 'Dan Luu';
    if (/^List Apart/i.test(clean)) return 'List Apart';
    if (/^Anthropic/i.test(clean)) return 'Anthropic';
    if (/^Nicole Williams/i.test(clean)) return 'Nicole W.';
    if (/^Prospect/i.test(clean)) return 'Prospect';
    if (/^Bhaskar/i.test(clean)) return 'Bhaskar';

    const parts = clean.split(/\s+/);
    if (parts.length >= 2 && (parts[0].length + parts[1].length) <= 12) {
      return `${parts[0]} ${parts[1]}`;
    }
    return parts[0];
  };

  // A paused feed comes back only when the reader asks, with its counters cleared so one more
  // failure does not immediately pause it again.
  const handleResumeSource = (id: string) => {
    setSources(prev => prev.map(src => src.id === id
      ? { ...src, ...resumeFeed(), status: 'active' as const, failingReason: undefined, pausedReason: undefined }
      : src));
    showToast('Feed resumed — it will be read again on the next edition');
  };

  const handleRefreshSource = async (source: SourceItem) => {
    setRefreshingSourceId(source.id);
    try {
      const { status, data } = await postFeedStream(buildSingleFeedRequest(source, sources));
      const outcome = readSingleSourceOutcome<DigestItem>(status, data);
      if (outcome.fetched) applySourceMetadata(outcome.articles);

      setSources(prev => prev.map(s => {
        if (s.id !== source.id) return s;
        return outcome.fetched
          ? { ...s, lastSyncedAt: Date.now(), status: 'active' as const, failingReason: undefined, consecutiveFailures: 0, paused: false, pausedReason: undefined }
          : { ...s, status: 'failing' as const, failingReason: outcome.failingReason };
      }));

      if (outcome.fetched) {
        if (selectedFeedSource === source.title) {
          setFeedStreamArticles(outcome.articles);
          setFeedStreamRenderKey(prev => prev + 1);
        }
        showToast(`Fetched ${outcome.articles.length} ${outcome.articles.length === 1 ? 'article' : 'articles'}`);
      } else {
        showToast(SINGLE_REFRESH_FAILED_TOAST);
      }
    } catch (e) {
      setSources(prev => prev.map(s => s.id === source.id
        ? { ...s, status: 'failing' as const, failingReason: SINGLE_SOURCE_NETWORK_REASON }
        : s));
      showToast(SINGLE_REFRESH_FAILED_TOAST);
    } finally {
      setRefreshingSourceId(null);
    }
  };

  // A description that failed once is not a dead end: clearing the record and the failure flag
  // lets the description effect ask for it again, so the reader does not have to reload the app.
  const retrySourceDescription = (sourceId: string) => {
    sourceDescriptionRequestsRef.current.delete(sourceId);
    setSources(prev => prev.map(source => source.id === sourceId
      ? { ...source, descriptionFetchFailed: false, descriptionCheckedAt: undefined }
      : source));
  };

  // Re-read every watched feed — and only the feeds, unless the refresh proves the edition on
  // screen is behind them. A rebuild is triggered below only for a story the edition never saw.
  const handleRefreshAllFeeds = async () => {
    if (sources.length === 0) {
      showToast('Add or import subscriptions before refreshing feeds');
      return;
    }
    if (refreshingAllFeeds) return;
    setRefreshingAllFeeds(true);
    try {
      const { status, data } = await postFeedStream(
        buildRefreshAllRequest(selectedFeedSource || 'all', sources),
      );
      const outcome = readRefreshAllOutcome<DigestItem>(status, data);
      if (outcome.kind === 'error') {
        showToast(outcome.message);
        return;
      }

      if (outcome.rows.length > 0) {
        // The server reports one row per feed, so a source is only marked healthy when it
        // actually answered with articles.
        const syncedAt = Date.now();
        setSources(prev => prev.map(src => ({
          ...src,
          ...refreshAllSourceUpdate(findRefreshRow(outcome.rows, src), src, syncedAt),
        })));
      }

      applySourceMetadata(outcome.articles);
      setFeedStreamArticles(outcome.articles);
      setFeedStreamRenderKey(prev => prev + 1);
      showToast(refreshAllToast(outcome.rows, outcome.articles.length));
      // A refresh reads the networks again, so it can bring a story the edition never saw. If it
      // did, Today is behind the library and is built again from what was just read, rather than
      // waiting for the next visit to notice.
      if (!loadingDigest && !freshRoundPendingRef.current && hasNewerThan(outcome.articles, digest)) {
        generateDigest();
      }
    } catch (e) {
      showToast(REFRESH_ALL_TRANSPORT_TOAST);
    } finally {
      setRefreshingAllFeeds(false);
    }
  };

  const releaseWakeLock = () => {
    wakeLockWantedRef.current = false;
    const lock = wakeLockRef.current;
    wakeLockRef.current = null;
    if (lock && typeof lock.release === 'function') {
      try {
        lock.release();
      } catch {
        // already released by the browser
      }
    }
  };

  const requestWakeLock = async () => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator) || wakeLockRef.current) return;
    wakeLockWantedRef.current = true;
    try {
      const lock = await (navigator as any).wakeLock.request('screen');
      if (!wakeLockWantedRef.current) {
        // Playback stopped while the request was in flight
        try { lock.release(); } catch { /* ignore */ }
        return;
      }
      wakeLockRef.current = lock;
      // The browser releases the lock automatically when the page is hidden
      lock.addEventListener?.('release', () => {
        if (wakeLockRef.current === lock) wakeLockRef.current = null;
      });
    } catch {
      // Denied (e.g. Low Power Mode) or unsupported — playback continues normally
    }
  };

  useEffect(() => {
    const onVisibilityChange = () => {
      // Locks are dropped on tab switch; re-acquire only if audio is still running unattended
      if (document.visibilityState === 'visible' && speechPlaying && !speechPaused) {
        requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [speechPlaying, speechPaused]);

  // Release the wake lock only when the app itself goes away
  useEffect(() => () => releaseWakeLock(), []);

  // ---- Read Aloud -------------------------------------------------------------
  // One utterance per sentence, queued: short utterances never hit the engine's
  // long-string truncation (Chrome stops at roughly fifteen seconds, iOS stalls on very
  // long strings), paragraph breaks get a longer beat than sentence breaks, and the queue
  // position is the progress indicator.

  const configureSpeechUtterance = (utterance: SpeechSynthesisUtterance) => {
    // getVoices() can still be empty on the first read after mount, so ask it again here:
    // the very first sentence should already use the chosen voice, not the system default.
    const voice = activeSpeechVoice || (
      typeof window !== 'undefined' && 'speechSynthesis' in window
        ? resolveSpeechVoice(window.speechSynthesis.getVoices() || [], speechVoiceUri)
        : null
    );
    // With no better voice identified, neither the voice nor the language is touched, so the
    // device speaks with the voice chosen in Spoken Content — Jamie (Premium), here.
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang || SPEECH_FALLBACK_LANG;
    }
    utterance.rate = speechRate;
  };

  const savedSpeechPositions = (): SpeechPositions => {
    if (!speechPositionsRef.current) {
      speechPositionsRef.current = readSpeechPositions(safeGetItem(SPEECH_POSITION_STORAGE_KEY));
    }
    return speechPositionsRef.current;
  };

  const storeSpeechPosition = (id: string | null, index: number, total: number, paragraph: number) => {
    if (!id) return;
    const next = rememberSpeechPosition(savedSpeechPositions(), id, { index, total, paragraph });
    if (next === speechPositionsRef.current) return;
    speechPositionsRef.current = next;
    safeSetJson(SPEECH_POSITION_STORAGE_KEY, next);
  };

  const clearSpeechPosition = (id: string | null) => {
    if (!id || !savedSpeechPositions()[id]) return;
    const next = forgetSpeechPosition(savedSpeechPositions(), id);
    speechPositionsRef.current = next;
    safeSetJson(SPEECH_POSITION_STORAGE_KEY, next);
  };

  // What the lock screen shows while a piece is being spoken: its title and the source it came
  // from. A stopped queue clears both, so the phone stops offering controls for nothing.
  const publishListening = (state: MediaSessionPlaybackState) => {
    const article = speechArticleItemRef.current;
    setListeningPiece(article ? { title: article.title, source: article.source } : null, state);
  };

  const stopSpeech = () => {
    speechSessionRef.current += 1;
    // Stopping is the end of the run: nothing may carry on into the next piece after it
    speechQueueRunRef.current = false;
    speechRunTokenRef.current += 1;
    speechStateRef.current = 'idle';
    if (speechGapTimerRef.current) {
      clearTimeout(speechGapTimerRef.current);
      speechGapTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    speechQueueRef.current = [];
    speechIndexRef.current = 0;
    speechArticleIdRef.current = null;
    speechArticleItemRef.current = null;
    speechUtteranceRef.current = null;
    stopSpeechAudio();
    speechVoiceFallbackRef.current = false;
    releaseWakeLock();
    setSpeechPlaying(false);
    setSpeechPaused(false);
    setSpeechArticleId(null);
    setSpeechProgress({ index: 0, total: 0, paragraph: -1 });
    setSpeechHeard(false);
    publishListening('none');
  };

  // Only a queue that ran to its end counts as listening; stopSpeech() is the other exit
  const finishSpeech = () => {
    const finishedId = speechArticleIdRef.current;
    const finishedArticle = speechArticleItemRef.current;
    // Read before the stop, which ends the run
    const carriesOn = speechQueueRunRef.current;
    // Whether the run had already stepped aside to the device voice, so the next piece does
    // not retry the voice that just refused
    const fellBack = speechVoiceFallbackRef.current;
    stopSpeech();
    setSpeechPanelOpen(false);
    if (!finishedId) return;
    // A piece heard to its end has no place to come back to
    clearSpeechPosition(finishedId);
    setReadingStats(prev => ({
      ...prev,
      [finishedId]: { maxDepth: 100, finished: true, lastRead: Date.now() }
    }));
    setReadArticleIds(prev => (prev.includes(finishedId) ? prev : [...prev, finishedId]));
    // A listen that ran to the end is reading time, so it belongs in the weekly review too.
    if (finishedArticle) {
      const minutes = parseInt(finishedArticle.readTime, 10) || 0;
      setWeeklyHistory(prev => {
        if (prev.some(it => it.id === finishedArticle.id)) return prev;
        return [{
          id: finishedArticle.id,
          title: finishedArticle.title,
          source: finishedArticle.source,
          folder: finishedArticle.folder,
          readTime: finishedArticle.readTime,
          minutesSpent: minutes,
          completedAt: Date.now(),
          url: finishedArticle.url
        }, ...prev];
      });
    }
    if (carriesOn) {
      // The reader's next unread piece follows, so a commute can listen through the edition
      void queueNextListeningPiece(finishedId, speechRunTokenRef.current, fellBack);
      return;
    }
    showToast('Finished listening · Read through recorded');
  };

  // Shared by both paths: move the queue on, keeping the longer beat between paragraphs and
  // letting a pause inside that gap win over continuing.
  const advanceSpeechQueue = (chunk: SpeechChunk, index: number, session: number) => {
    speechIndexRef.current = index + 1;
    const next = speechQueueRef.current[index + 1];
    // The queue position is also the place to return to, whatever happens next
    storeSpeechPosition(speechArticleIdRef.current, index + 1, speechQueueRef.current.length, next ? next.paragraphIndex : -1);
    const endsParagraph = Boolean(next) && chunk.paragraphIndex >= 0 && next.paragraphIndex !== chunk.paragraphIndex;
    const neuralSpeechActive = speechEngine !== 'device' && !speechVoiceFallbackRef.current;
    const paragraphPauseMs = neuralSpeechActive ? SPEECH_NEURAL_PARAGRAPH_PAUSE_MS : SPEECH_PARAGRAPH_PAUSE_MS;
    const gapMs = endsParagraph ? paragraphPauseMs : SPEECH_SENTENCE_PAUSE_MS;

    speechGapTimerRef.current = setTimeout(() => {
      speechGapTimerRef.current = null;
      if (session !== speechSessionRef.current) return;
      // Paused inside the gap: resume() picks the queue back up
      if (speechStateRef.current !== 'playing') return;
      speakSpeechChunk();
    }, gapMs);
  };

  // One neural sentence, from whichever model was chosen. Both clips lose the silence their
  // voice opens and closes with, which is what had the reading pausing at every full stop for
  // longer than the punctuation asks for.
  const renderSpeechChunk = async (text: string): Promise<Blob> => {
    const blob = speechEngine === 'kokoro'
      ? await synthesizeKokoro(kokoroVoiceId, text)
      : await synthesizePiper(piperVoiceId, text);
    return trimSpeechSilence(blob);
  };

  // The voice is part of the key, so a change of voice never plays a clip made by the last one
  const speechChunkKey = (text: string) =>
    `${speechEngine}|${speechEngine === 'kokoro' ? kokoroVoiceId : piperVoiceId}|${text}`;

  // A neural voice that fails halfway must not silence the article: the rest of the reading
  // continues in the device voice, from the sentence it had reached.
  const handleNeuralSpeechFailure = (session: number, reason?: unknown) => {
    if (session !== speechSessionRef.current) return;
    stopSpeechAudio();
    speechVoiceFallbackRef.current = true;
    const detail = reason instanceof Error && reason.message ? ` (${reason.message})` : '';
    const which = speechEngine === 'kokoro' ? 'The Kokoro voice' : 'The downloaded voice';
    showToast(`${which} could not speak that passage${detail} — carrying on with ${speechVoiceLabel}.`);
    speakDeviceChunk();
  };

  // Both engines start a sentence the same way: the queue position is the progress indicator
  const beginSpeechChunk = () => {
    const queue = speechQueueRef.current;
    const index = speechIndexRef.current;
    if (index >= queue.length) {
      finishSpeech();
      return null;
    }

    const chunk = queue[index];
    speechStateRef.current = 'playing';
    setSpeechPlaying(true);
    setSpeechPaused(false);
    setSpeechProgress({ index, total: queue.length, paragraph: chunk.paragraphIndex });
    return { queue, chunk, index, session: speechSessionRef.current };
  };

  const speakNeuralChunk = () => {
    const started = beginSpeechChunk();
    if (!started) return;
    const { queue, chunk, index, session } = started;

    // The next sentences are generated while this one plays, which is what keeps the gap short
    for (let ahead = 1; ahead <= SPEECH_PREFETCH_AHEAD; ahead += 1) {
      const upcoming = queue[index + ahead]?.text;
      if (upcoming) prefetchSpeechAudio(speechChunkKey(upcoming), () => renderSpeechChunk(upcoming));
    }

    const pendingAudio = takePrefetchedSpeechAudio(speechChunkKey(chunk.text)) || renderSpeechChunk(chunk.text);
    pendingAudio
      .then(blob => {
        if (session !== speechSessionRef.current || speechStateRef.current === 'idle') return;
        playSpeechAudio(blob, speechRate, {
          onStarted: () => {
            if (session !== speechSessionRef.current) return;
            setSpeechHeard(true);
          },
          onEnded: () => {
            if (session !== speechSessionRef.current || speechStateRef.current === 'idle') return;
            advanceSpeechQueue(chunk, index, session);
          },
          onError: error => handleNeuralSpeechFailure(session, error),
        });
      })
      .catch(error => handleNeuralSpeechFailure(session, error));
  };

  const speakDeviceChunk = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const started = beginSpeechChunk();
    if (!started) return;
    const { chunk, index, session } = started;

    const utterance = new SpeechSynthesisUtterance(chunk.text);
    configureSpeechUtterance(utterance);

    utterance.onstart = () => {
      speechStartedRef.current = true;
      setSpeechHeard(true);
      setSpeechPlaying(true);
      setSpeechPaused(false);
    };

    utterance.onend = () => {
      if (session !== speechSessionRef.current) return;
      if (speechStateRef.current === 'idle') return;

      speechUtteranceRef.current = null;
      advanceSpeechQueue(chunk, index, session);
    };

    utterance.onerror = (event) => {
      if (session !== speechSessionRef.current) return;
      const reason = String(event?.error || '');
      // A cancelled or superseded utterance is not a failure worth reporting
      if (reason === 'interrupted' || reason === 'canceled' || reason === 'cancelled') return;
      console.warn('SpeechSynthesis error:', event);
      stopSpeech();
      showToast('Read aloud stopped — this voice could not speak that passage.');
    };

    speechUtteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  };

  // One entry point: the chosen engine, or the device voice when that engine has stepped aside
  const speakSpeechChunk = () => {
    if (speechEngine === 'device' || speechVoiceFallbackRef.current) {
      speakDeviceChunk();
      return;
    }
    speakNeuralChunk();
  };

  const startSpeech = (article: DigestItem, startIndex?: number, keepFallback = false) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showToast('Speech audio is not supported in this browser.');
      return;
    }

    const queue = buildSpeechQueue(article);
    if (queue.length === 0) {
      showToast('This article has no readable text to speak.');
      return;
    }

    stopSpeech();
    // No sentence named means carry on where this piece stopped last time, which is what a
    // reader reopening it expects. A tap on a paragraph still wins: it names the sentence.
    const resumeAt = startIndex === undefined ? resumeSpeechIndex(savedSpeechPositions(), article.id, queue.length) : 0;
    const first = Math.max(0, Math.min(startIndex ?? resumeAt, queue.length - 1));
    speechQueueRunRef.current = true;
    speechRunTokenRef.current += 1;
    speechQueueRef.current = queue;
    speechIndexRef.current = first;
    speechArticleIdRef.current = article.id;
    speechArticleItemRef.current = article;
    speechStartedRef.current = false;
    storeSpeechPosition(article.id, first, queue.length, queue[first].paragraphIndex);
    // Starting a reading must never quietly pull down a Piper voice mid-sentence, and a piece
    // following a refused one stays on the device voice instead of retrying the voice that just
    // refused. Kokoro is the other way round: pressing Listen fetches whatever is missing and
    // reads as soon as it arrives, which is what a reload would otherwise cost.
    const piperVoiceMissing = speechEngine === 'piper' && piperDownloadState.status !== 'ready';
    const kokoroNotLoaded = speechEngine === 'kokoro'
      && kokoroState.status !== 'ready'
      && kokoroState.status !== 'downloading';
    speechVoiceFallbackRef.current = carrySpeechFallback(
      keepFallback,
      speechEngine,
      speechEngine === 'piper' ? !piperVoiceMissing : true,
    );
    if (piperVoiceMissing) {
      showToast('Download that voice in Settings → Read aloud first — using your device voice meanwhile.');
    }
    if (kokoroNotLoaded) {
      void handlePrepareKokoro();
      showToast('Loading Kokoro — the reading starts as soon as it is ready.');
    }
    if (speechEngine !== 'device' && !speechVoiceFallbackRef.current) primeSpeechAudio();
    setSpeechArticleId(article.id);
    setSpeechPanelOpen(true);
    setSpeechProgress({ index: first, total: queue.length, paragraph: queue[first].paragraphIndex });
    publishListening('playing');
    requestWakeLock();
    // Still inside the tap: iOS only starts speaking from a user gesture
    speakSpeechChunk();

    // Only the device engine can fail silently at the start: a neural sentence is still being
    // generated at this point, so this watchdog would stop a perfectly good reading
    if (speechEngine !== 'device' && !speechVoiceFallbackRef.current) return;
    const session = speechSessionRef.current;
    setTimeout(() => {
      if (speechSessionRef.current !== session) return;
      if (speechStartedRef.current) return;
      stopSpeech();
      showToast('The device did not start speaking — try Read aloud again.');
    }, SPEECH_START_GRACE_MS);
  };

  const pauseSpeech = () => {
    if (speechStateRef.current !== 'playing') return;
    if (speechGapTimerRef.current) {
      clearTimeout(speechGapTimerRef.current);
      speechGapTimerRef.current = null;
    }
    speechStateRef.current = 'paused';
    setSpeechPaused(true);
    publishListening('paused');
    releaseWakeLock();
    // A neural sentence pauses through its audio element; the device voice through its engine
    if (!pauseSpeechAudio() && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.pause();
    }
    showToast('Paused reading aloud');
  };

  const resumeSpeech = () => {
    if (speechStateRef.current !== 'paused') return;

    speechStateRef.current = 'playing';
    setSpeechPaused(false);
    publishListening('playing');
    requestWakeLock();
    showToast('Resumed reading aloud');

    // A sentence paused mid-flight is picked up where it stopped
    if (resumeSpeechAudio(() => speakSpeechChunk())) return;

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    // pause() marks the engine paused even with nothing queued, so always clear it first
    if (window.speechSynthesis.paused) window.speechSynthesis.resume();
    // Paused in the breath between two sentences: nothing is loaded with the engine
    if (!speechUtteranceRef.current) speakSpeechChunk();
  };

  const handleToggleReadAloud = (article: DigestItem) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showToast('Speech audio is not supported in this browser.');
      return;
    }

    const isThisArticle = speechArticleIdRef.current === article.id;
    if (isThisArticle && speechStateRef.current === 'paused') {
      resumeSpeech();
      return;
    }
    if (isThisArticle && speechStateRef.current === 'playing') {
      pauseSpeech();
      return;
    }
    startSpeech(article);
  };

  const handleStopReadAloud = () => stopSpeech();

  // Tapping a paragraph while listening restarts the queue at that paragraph
  const jumpSpeechToParagraph = (paragraphIndex: number) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const at = speechQueueRef.current.findIndex(chunk => chunk.paragraphIndex === paragraphIndex);
    if (at === -1) return;

    speechSessionRef.current += 1;
    speechStateRef.current = 'idle';
    if (speechGapTimerRef.current) {
      clearTimeout(speechGapTimerRef.current);
      speechGapTimerRef.current = null;
    }
    window.speechSynthesis.cancel();
    stopSpeechAudio();
    speechIndexRef.current = at;
    requestWakeLock();
    speakSpeechChunk();
  };

  // Settings › Read aloud › Hear this voice
  const handlePreviewSpeech = () => {
    const preview = 'Curator. Your reading, read aloud.';

    if (speechEngine === 'device' && (typeof window === 'undefined' || !('speechSynthesis' in window))) {
      showToast('Speech audio is not supported in this browser.');
      return;
    }
    if (speechEngine === 'piper' && piperDownloadState.status !== 'ready') {
      showToast('Download that voice first — the device voice is the one you would hear now.');
      return;
    }
    // Hearing the voice is also a way to ask for it: the same on-demand load, then the preview
    if (speechEngine === 'kokoro' && kokoroState.status !== 'ready') {
      void handlePrepareKokoro();
    }

    stopSpeech();

    if (speechEngine === 'device') {
      const utterance = new SpeechSynthesisUtterance(preview);
      configureSpeechUtterance(utterance);
      window.speechSynthesis.speak(utterance);
    } else {
      primeSpeechAudio();
      void renderSpeechChunk(preview)
        .then(blob => playSpeechAudio(blob, speechRate, {
          onEnded: () => {},
          onError: () => showToast('That voice could not speak just now.'),
        }))
        .catch(error => showToast(error?.message || 'That voice could not speak just now.'));
    }

    showToast(`Trying ${speechVoiceLabel} at ${speechRate.toFixed(2)}×`);
  };

  const handleDownloadPiperVoice = async () => {
    setPiperDownloadState({ status: 'downloading', progress: 0 });
    try {
      await downloadPiperVoice(piperVoiceId, fraction => {
        setPiperDownloadState({ status: 'downloading', progress: fraction });
      });
      setPiperDownloadState({ status: 'ready', progress: 1 });
      showToast(`${piperVoiceChoice.label} is ready — reading aloud now works with no connection.`);
    } catch (error: any) {
      const message = error?.message || 'The download did not finish.';
      setPiperDownloadState({ status: 'error', progress: 0, error: message });
      showToast(message);
    }
  };

  const handleRemovePiperVoice = async () => {
    try {
      await removePiperVoice(piperVoiceId);
      setPiperDownloadState({ status: 'idle', progress: 0 });
      showToast(`${piperVoiceChoice.label} was removed from this device.`);
    } catch (error: any) {
      showToast(error?.message || 'That voice could not be removed.');
    }
  };

  const handlePrepareKokoro = async () => {
    setKokoroState({ status: 'downloading', progress: 0 });
    try {
      const device = await prepareKokoro(fraction => {
        setKokoroState({ status: 'downloading', progress: fraction });
      });
      setKokoroDevice(device);
      setKokoroState({ status: 'ready', progress: 1 });
      showToast(`Kokoro is ready — ${kokoroVoiceChoice.label} reads aloud from now on.`);
    } catch (error: any) {
      const message = error?.message || 'The Kokoro voice did not load.';
      setKokoroState({ status: 'error', progress: 0, error: message });
      showToast(message);
    }
  };

  const handleRemoveKokoro = async () => {
    try {
      await removeKokoro();
      setKokoroState({ status: 'idle', progress: 0 });
      setKokoroDevice(null);
      showToast('Kokoro was removed from this device.');
    } catch (error: any) {
      showToast(error?.message || 'That voice could not be removed.');
    }
  };

  // Leaving the article ends the session, so speech never reads a page the reader closed
  useEffect(() => {
    const sessionArticleId = speechArticleIdRef.current;
    if (!sessionArticleId) {
      setSpeechPanelOpen(false);
      return;
    }
    if (selectedArticle && selectedArticle.id === sessionArticleId) return;
    stopSpeech();
    setSpeechPanelOpen(false);
  }, [selectedArticle]);

  // Follow the voice down the page, but only once the spoken paragraph has scrolled away
  useEffect(() => {
    if (!speechPlaying || speechProgress.paragraph < 0) return;
    const element = document.getElementById(`reader-paragraph-${speechProgress.paragraph}`);
    if (!element) return;
    const rect = element.getBoundingClientRect();
    // Leave room for the listening bar, so the spoken paragraph never hides behind it.
    if (rect.top >= 88 && rect.bottom <= window.innerHeight - 140) return;
    element.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [speechPlaying, speechProgress.paragraph]);

  // Reopening a piece lands on the sentence listening stopped at, so the place is not hunted for
  // by scrolling. It waits out the reader's own focus pass, which puts the page back on top.
  React.useEffect(() => {
    const openId = selectedArticle?.id;
    if (!openId) return;
    const saved = savedSpeechPositions()[openId];
    if (!saved || saved.paragraph < 0) return;
    const timer = window.setTimeout(() => {
      const element = document.getElementById(`reader-paragraph-${saved.paragraph}`);
      if (!element) return;
      const rect = element.getBoundingClientRect();
      if (rect.top >= 88 && rect.bottom <= window.innerHeight - 140) return;
      element.scrollIntoView({ block: 'center' });
    }, 90);
    return () => window.clearTimeout(timer);
  }, [selectedArticle?.id]);

  // An article can sit open across midnight, and its dateline is a fact about the reader's day.
  // Wake once when the day turns; the masthead reads the clock again on that render, so it stops
  // calling yesterday "Today".
  const [readerDayTick, setReaderDayTick] = useState(0);
  useEffect(() => {
    if (!selectedArticle) return;
    const timer = window.setTimeout(() => setReaderDayTick(tick => tick + 1), msUntilNextLocalMidnight() + 1000);
    return () => window.clearTimeout(timer);
  }, [selectedArticle?.id, readerDayTick]);

  const getCardActions = (itemId: string) => {
    const stats = readingStats[itemId] || {};

    const isReadThrough = Boolean(stats?.maxDepth && stats.maxDepth >= READ_THROUGH_DEPTH);
    // Older builds also marked articles read when their original link was merely tapped.
    // Only show Opened when there is a matching in-reader timestamp or reading progress.
    const hasReaderOpenRecord = readArticleIds.includes(itemId) && Boolean(stats?.lastRead);
    const isClicked = hasReaderOpenRecord || Boolean(stats?.maxDepth && stats.maxDepth > 0);
    // The one word the byline can add. Votes and saves are already visible on their own
    // controls, so they never take this slot: it only answers "have I been in this piece?".
    const openedLabel = stats?.maxDepth ? `${stats.maxDepth}% read` : 'Opened';
    const isVotedMore = Boolean(signals.moreIds?.includes(itemId));
    const isVotedLess = Boolean(signals.lessIds?.includes(itemId));
    const isSaved = savedIds.includes(itemId);

    const hasAnyAction = isReadThrough || isClicked || isVotedMore || isVotedLess || isSaved;

    return { hasAnyAction, isReadThrough, isClicked, isVotedMore, isVotedLess, openedLabel };
  };

  // Every story outside the edition — the Feeds stream and the Saved queue — is set like the
  // edition's second reads: image, kicker, headline, standfirst and byline on rules, not in a
  // card. The Saved queue differs only in its single save action: taking the piece back out.
  const renderStoryEntry = (item: DigestItem, inSavedQueue: boolean) => {
    const actions = getCardActions(item.id);
    const isSaved = inSavedQueue || savedIds.includes(item.id);
    const byline = bylineLineFor(item);
    const status = actions.isReadThrough ? 'Read through' : actions.isClicked ? actions.openedLabel : '';
    const sourceIcon = getSourceAvatar(item.url);

    return (
      <article
        key={item.id}
        onClick={() => openArticle(item)}
        // A reading surface, not a button: a short name, and the actions inside it stay
        // separately announced instead of being flattened into one label.
        aria-label={`${item.title} — ${item.source}`}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            openArticle(item);
          }
        }}
        className="group cursor-pointer border-t border-[#ddd2bc] pt-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7]"
      >
        {item.bannerImage && (
          <div className="-mx-4 mb-6 overflow-hidden bg-[#ece4d1] sm:-mx-6">
            <img
              src={item.bannerImage}
              alt={item.title}
              loading="lazy"
              className="aspect-[16/9] w-full object-cover"
            />
          </div>
        )}

        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[10px] font-semibold uppercase">
          <span className={`tracking-[0.22em] ${item.isOutOfBubble ? 'text-[#8a5a24]' : 'text-[#6f675c]'}`}>
            {item.isOutOfBubble ? 'Outside your bubble' : displayFolder(item.folder)}
          </span>
          <span aria-hidden="true" className="text-[#b9ad97]">·</span>
          <span className="publication-title flex items-center gap-1.5 tracking-[0.16em]">
            {sourceIcon && (
              <img
                src={sourceIcon}
                alt=""
                loading="lazy"
                className="h-4 w-4 shrink-0 rounded-[2px] object-cover"
                onError={(e) => { (e.currentTarget as HTMLElement).style.display = 'none'; }}
              />
            )}
            {item.source}
          </span>
        </div>

        <h3 className="mt-2 font-serif text-[1.4rem] font-semibold leading-[1.15] text-[#1c1a17] transition-colors group-hover:underline group-hover:underline-offset-4 sm:text-[1.55rem]">
          {headline(item)}
        </h3>

        <p className="mt-2 line-clamp-2 text-[0.95rem] leading-[1.55] text-[#6f675c]">{standfirst(item)}</p>

        <p className="mt-3 text-[11px] uppercase tracking-[0.14em] text-[#6f675c]">
          {byline.lead}
          {byline.readTime && <span className="hidden sm:inline"> · {byline.readTime}</span>}
          {status ? `\u00A0· ${status}` : ''}
        </p>

        <div className="mt-2 flex flex-nowrap items-center gap-x-2 border-t border-[#ddd2bc] pt-2 sm:gap-x-4">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); openArticle(item); }}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 text-xs font-semibold text-[#1c1a17] transition hover:underline hover:underline-offset-4 sm:gap-1.5 sm:text-sm"
          >
            Read in Curator <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
          <a
            href={webUrlHref(item.url) || '#'}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.stopPropagation();
              handleExternalClick(e, item.url);
              setReadArticleIds(prev => (prev.includes(item.id) ? prev : [...prev, item.id]));
              showToast('Opening original');
            }}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 text-xs font-medium text-[#6f675c] transition hover:text-[#1c1a17] sm:gap-1.5"
            aria-label={`Read original on ${item.source}`}
          >
            Original <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); handleSave(item); }}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1 text-xs font-medium transition hover:text-[#1c1a17] sm:gap-1.5 ${
              isSaved ? 'text-[#1c1a17]' : 'text-[#6f675c]'
            }`}
            title={isSaved ? 'Remove from saved' : 'Save for later'}
            aria-label={isSaved ? `Remove "${item.title}" from saved` : `Save "${item.title}" for later`}
            aria-pressed={isSaved}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-[#1c1a17]' : ''}`} />
            {isSaved ? 'Saved' : 'Save'}
          </button>
          <div className="ml-auto flex shrink-0 items-center border-l border-[#ddd2bc] pl-1">
            <FeedbackActions
              isMore={actions.isVotedMore}
              isLess={actions.isVotedLess}
              onMore={() => handleMore(item)}
              onLess={() => handleLess(item)}
            />
          </div>
        </div>
      </article>
    );
  };

  // The reader owns browser history entries (one per open), so the phone's back gesture
  // closes the article instead of leaving the site.
  const readerHistoryDepthRef = React.useRef(0);
  const readerCloseButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const readerHeadingRef = React.useRef<HTMLHeadingElement | null>(null);
  const readerReturnFocusRef = React.useRef<HTMLElement | null>(null);
  const readerAppearanceRef = React.useRef<HTMLDivElement | null>(null);
  const readerAppearanceButtonRef = React.useRef<HTMLButtonElement | null>(null);

  // One refresh attempt per article per session: a failed fetch leaves the stored body alone and
  // is retried when the piece is next opened, not on every render.
  const articleLinkRefreshRef = React.useRef<Set<string>>(new Set());

  // A piece saved before the cleaner kept links has only the link's words in its stored text, so
  // the article is fetched once and the refreshed body replaces the copy in the queue.
  const refreshArticleLinks = async (item: DigestItem) => {
    if (articleLinkRefreshRef.current.has(item.id)) return;
    articleLinkRefreshRef.current.add(item.id);
    try {
      const response = await fetch('/api/article-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: item.url }),
      });
      if (!response.ok) return;
      const data = await response.json().catch(() => ({}));
      const text = typeof data?.text === 'string' ? data.text : '';
      // The page may carry the video the feed only pointed at, so a piece opened before this
      // build can gain its player along with its citations.
      const video = readVideoEmbed(data?.video);
      // The card offered a reader view; when the page has no article to show, it says so instead of
      // promising one. The story keeps its excerpt and its link to the publisher either way.
      const noteUnavailable = () => {
        const mark = (entry: DigestItem): DigestItem => (entry.id === item.id && !entry.articleUnavailable
          ? { ...entry, articleUnavailable: true }
          : entry);
        setSelectedArticle(prev => (prev ? mark(prev) : prev));
        setSavedArticles(prev => prev.map(mark));
        setDigest(prev => prev.map(mark));
        setFeedStreamArticles(prev => prev.map(mark));
      };
      // Short text means the extractor found the page's chrome rather than the piece, so the
      // stored body stays the better read. A page that still stops at a teaser (a paywall, or a
      // feed excerpt the publisher never expanded) is no fuller than what is already stored.
      if (text.length < 200) {
        noteUnavailable();
        return;
      }
      if (articleLooksIncomplete(item) && articleLooksIncomplete({ url: item.url, fullText: text })) {
        noteUnavailable();
        return;
      }
      // A teaser is worth opening a page for only if the page gives more than the excerpt did.
      if (item.teaser && text.length <= item.fullText.length) {
        noteUnavailable();
        return;
      }
      const upgrade = (entry: DigestItem): DigestItem => entry.id === item.id
        ? { ...entry, fullText: text, bodyCleanerVersion: ARTICLE_BODY_CLEANER_VERSION, teaser: false, articleUnavailable: false, video: entry.video || video || undefined }
        : entry;
      setSelectedArticle(prev => (prev && prev.id === item.id ? upgrade(prev) : prev));
      setSavedArticles(prev => prev.map(upgrade));
      setDigest(prev => prev.map(upgrade));
      // The Feeds stream holds the same story under the same id, and opening it from there within
      // this session must not fall back to the body that predates the refresh.
      setFeedStreamArticles(prev => prev.map(upgrade));
    } catch {
      // Offline, or the article is gone: the saved text still reads, and the next open retries.
    }
  };

  const [readerScrollProgress, setReaderScrollProgress] = useState(0);
  const [linkRefreshProgress, setLinkRefreshProgress] = useState<{ done: number; total: number } | null>(null);
  // Stopping mid-queue aborts the request in flight and the loop that follows it; pieces already
  // written stay written, so pressing the button again picks up the rest.
  const linkRefreshAbortRef = React.useRef<AbortController | null>(null);

  // The whole queue can be upgraded at once, so a piece is not left on an older cleaner just
  // because it was never reopened. The server reads a batch at a time through the same cache the
  // digest uses, and only a body long enough to be the article replaces the stored copy.
  const refreshSavedQueueLinks = async () => {
    if (linkRefreshProgress) return;
    const queue = savedArticles.filter(articleNeedsBodyRefresh);
    if (queue.length === 0) {
      showToast('Every saved piece already has its full text');
      return;
    }
    setLinkRefreshProgress({ done: 0, total: queue.length });
    const controller = new AbortController();
    linkRefreshAbortRef.current = controller;
    let upgraded = 0;
    let completed = true;
    // A stop lands either between batches (the loop breaks) or inside one (the aborted request
    // throws), so both paths report the same thing: what was written before the stop.
    const reportStop = () => showToast(upgraded > 0
      ? `Stopped — refreshed the full text of ${upgraded} saved ${upgraded === 1 ? 'piece' : 'pieces'}`
      : 'Stopped refreshing saved pieces');
    try {
      for (let start = 0; start < queue.length; start += ARTICLE_BODY_BATCH) {
        if (controller.signal.aborted) break;
        const batch = queue.slice(start, start + ARTICLE_BODY_BATCH);
        const answer = await readArticleBodies(batch, controller.signal);
        if (!answer) {
          completed = false;
          break;
        }
        const { accepted, attempted } = answer;
        upgraded += accepted.size;
        if (attempted.size > 0) {
          const applyBatch = (entry: DigestItem): DigestItem => {
            if (!attempted.has(entry.id)) return entry;
            const text = accepted.get(entry.id);
            // A piece the server could not read (a dead page, a paywall) keeps its stored body;
            // the version records that this pass asked, so the count does not sit at one forever.
            return text
              ? { ...entry, fullText: text, bodyCleanerVersion: ARTICLE_BODY_CLEANER_VERSION, teaser: false }
              : { ...entry, bodyCleanerAskedVersion: ARTICLE_BODY_CLEANER_VERSION };
          };
          setSelectedArticle(prev => (prev ? applyBatch(prev) : prev));
          setSavedArticles(prev => prev.map(applyBatch));
          setDigest(prev => prev.map(applyBatch));
          setFeedStreamArticles(prev => prev.map(applyBatch));
        }
        setLinkRefreshProgress({ done: Math.min(start + batch.length, queue.length), total: queue.length });
      }
      if (controller.signal.aborted) {
        reportStop();
      } else if (!completed) {
        showToast('The queue was only partly refreshed — try again in a moment');
      } else if (upgraded === 0) {
        showToast('No saved pieces could be refreshed just now');
      } else {
        showToast(`Refreshed the full text of ${upgraded} saved ${upgraded === 1 ? 'piece' : 'pieces'}`);
      }
    } catch {
      if (controller.signal.aborted) reportStop();
      else showToast('Could not reach the server to refresh saved pieces');
    } finally {
      linkRefreshAbortRef.current = null;
      setLinkRefreshProgress(null);
    }
  };

  const stopSavedQueueLinks = () => {
    linkRefreshAbortRef.current?.abort();
  };

  const openArticle = (item: DigestItem) => {
    setFeedArticleReturn(null);
    setSelectedArticle(item);
    // A new piece starts at the top, so the progress line starts empty.
    setReaderScrollProgress(0);
    // The byline's source description starts collapsed on every article, and so does the
    // appearance menu — opening a new article should never inherit an open popover.
    setShowReaderSourceNote(false);
    setShowReaderAppearance(false);

    // Mark article as read / clicked
    setReadArticleIds(prev => (prev.includes(item.id) ? prev : [...prev, item.id]));

    // Update reading stats
    setReadingStats(prev => {
      const current = prev[item.id] || { maxDepth: 0, finished: false };
      return {
        ...prev,
        [item.id]: {
          ...current,
          lastRead: Date.now()
        }
      };
    });

    // Mark corresponding source as read to dismiss its unread mark immediately
    const match = sources.find(
      s => s.title.toLowerCase() === item.source.toLowerCase() ||
           item.source.toLowerCase().includes(s.title.toLowerCase())
    );
    if (match && !readSourceIds.includes(match.id)) {
      setReadSourceIds(prev => [...prev, match.id]);
    }

    // A piece the feed only began — its own "Read more" line, or an excerpt that stops short —
    // earns one page read when it is opened, whatever its excerpt looks like.
    if (articleNeedsBodyRefresh(item) || articleLooksIncomplete(item) || item.teaser) void refreshArticleLinks(item);

    window.history.pushState({ curatorReader: true }, '');
    readerHistoryDepthRef.current += 1;
  };

  // A piece with no body in the digest — one the feed only began — earns a page read before it
  // can be spoken. Nothing is upgraded here: the reading needs the text, and nothing more.
  const ensureSpeakableText = async (item: DigestItem): Promise<DigestItem | null> => {
    if (buildSpeechQueue(item).length > 0) return item;
    try {
      const response = await fetch('/api/article-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: item.url }),
      });
      if (!response.ok) return null;
      const data = await response.json().catch(() => ({}));
      const text = typeof data?.text === 'string' ? data.text : '';
      if (text.length < 200) return null;
      return { ...item, fullText: text, articleUnavailable: false };
    } catch {
      return null;
    }
  };

  // A piece that runs to its end hands over to the next unread piece in the edition, so a
  // commute can listen through the digest. Stopping, closing the reader or starting another
  // reading changes the token, and the handover is dropped.
  const queueNextListeningPiece = async (finishedId: string, token: number, keepFallback = false) => {
    const order = nextUnreadPieces(digest.map(item => item.id), finishedId, id => Boolean(readingStats[id]?.finished));
    if (order.length === 0) {
      // A piece outside the edition has nothing to follow it, and an edition read through has
      // nothing unread left: either way the run stops instead of reaching for another page.
      showToast(digest.some(item => item.id === finishedId)
        ? 'Finished listening — nothing unread left.'
        : 'Finished listening · Read through recorded');
      return;
    }
    for (const id of order) {
      if (speechRunTokenRef.current !== token) return;
      const candidate = digest.find(item => item.id === id);
      if (!candidate) continue;
      const ready = await ensureSpeakableText(candidate);
      if (speechRunTokenRef.current !== token) return;
      if (!ready) continue;
      openArticle(ready);
      startSpeech(ready, undefined, keepFallback);
      showToast(`Listening on: ${ready.title}`);
      return;
    }
    showToast('Finished listening — nothing unread left.');
  };

  // A headphone skip moves the reading to the next or previous unread piece. Nothing is marked
  // finished: the listener moved on, they did not hear it through.
  const playAdjacentListeningPiece = (direction: 1 | -1) => {
    const currentId = speechArticleIdRef.current;
    if (!currentId) return;
    const order = nextUnreadPieces(digest.map(item => item.id), currentId, id => Boolean(readingStats[id]?.finished));
    if (order.length === 0) {
      showToast('Nothing else unread in this edition');
      return;
    }
    const candidate = digest.find(item => item.id === (direction > 0 ? order[0] : order[order.length - 1]));
    if (!candidate) return;
    // A piece the feed only began earns its page before it can be spoken, and a stop during the
    // wait cancels the skip rather than starting a reading nobody asked for.
    const token = speechRunTokenRef.current;
    void ensureSpeakableText(candidate).then(ready => {
      if (speechRunTokenRef.current !== token) return;
      if (!ready) {
        showToast('That piece has no text to read.');
        return;
      }
      openArticle(ready);
      startSpeech(ready);
      showToast(`Listening: ${ready.title}`);
    });
  };

  // One sentence either way, from the lock screen's skip buttons. Past the last sentence the
  // piece ends the way it would on its own, so the queue can carry on into the next one.
  const skipSpeechSentence = (direction: 1 | -1) => {
    const queue = speechQueueRef.current;
    if (speechStateRef.current === 'idle' || queue.length === 0) return;
    const target = speechIndexRef.current + direction;
    if (target < 0) return;
    if (target >= queue.length) {
      finishSpeech();
      return;
    }
    speechSessionRef.current += 1;
    speechStateRef.current = 'idle';
    if (speechGapTimerRef.current) {
      clearTimeout(speechGapTimerRef.current);
      speechGapTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    stopSpeechAudio();
    speechIndexRef.current = target;
    storeSpeechPosition(speechArticleIdRef.current, target, queue.length, queue[target].paragraphIndex);
    requestWakeLock();
    speakSpeechChunk();
  };

  // The lock screen and the headphones press these. The ref keeps them pointed at this render's
  // closures rather than the ones that existed when the buttons were first registered.
  const listeningCommandsRef = React.useRef<ListeningCommands | null>(null);
  useEffect(() => {
    listeningCommandsRef.current = {
      play: () => resumeSpeech(),
      pause: () => pauseSpeech(),
      stop: () => stopSpeech(),
      nextPiece: () => playAdjacentListeningPiece(1),
      previousPiece: () => playAdjacentListeningPiece(-1),
      nextSentence: () => skipSpeechSentence(1),
      previousSentence: () => skipSpeechSentence(-1),
    };
  });
  useEffect(() => {
    registerListeningCommands(() => listeningCommandsRef.current);
    return () => registerListeningCommands(null);
  }, []);

  // The reader never changes the tab underneath, so its way back names the page it came from.
  const readerBackLabel = activeTab === 'feeds'
    ? 'Back to Feeds'
    : activeTab === 'saved'
      ? 'Back to Saved'
      : activeTab === 'settings'
        ? 'Back to Settings'
        : 'Back to Digest';

  const backgroundInert = Boolean(selectedArticle)
    || showAddSourceModal
    || showImportModal
    || showSetupWizard
    || showWeeklyReviewModal
    || showDigestSettings;
  // Keep browser Back inside whichever dialog or sheet is currently on top. Add Source owns its
  // own entry above; the rest share this stack so nested setup/import flows unwind one at a time.
  const activeOverlayKey = showStartupApiPrompt
    ? 'service-alert'
    : showDigestSettings
      ? 'edition-settings'
      : showImportModal
        ? 'import-opml'
        : showSetupWizard
          ? 'setup-wizard'
          : showWeeklyReviewModal
            ? 'weekly-review'
            : showReaderAppearance
              ? 'reader-appearance'
              : null;

  const overlayIsOpen = (key: string) => {
    switch (key) {
      case 'service-alert': return showStartupApiPrompt;
      case 'edition-settings': return showDigestSettings;
      case 'import-opml': return showImportModal;
      case 'setup-wizard': return showSetupWizard;
      case 'weekly-review': return showWeeklyReviewModal;
      case 'reader-appearance': return showReaderAppearance;
      default: return false;
    }
  };

  useEffect(() => {
    const stack = overlayHistoryStackRef.current;
    if (activeOverlayKey) {
      const activeIndex = stack.lastIndexOf(activeOverlayKey);
      if (activeIndex >= 0 && activeIndex === stack.length - 1) return;
      if (activeIndex >= 0) {
        const removeCount = stack.length - activeIndex - 1;
        stack.splice(activeIndex + 1, removeCount);
        suppressOverlayPopRef.current = true;
        window.history.go(-removeCount);
        return;
      }
      const previous = stack[stack.length - 1];
      if (previous && !overlayIsOpen(previous) && window.history.state?.curatorOverlay === previous) {
        stack[stack.length - 1] = activeOverlayKey;
        window.history.replaceState({ ...(window.history.state || {}), curatorOverlay: activeOverlayKey }, '');
        return;
      }
      window.history.pushState({ ...(window.history.state || {}), curatorOverlay: activeOverlayKey }, '');
      stack.push(activeOverlayKey);
      return;
    }
    if (stack.length > 0) {
      const removeCount = stack.length;
      stack.length = 0;
      suppressOverlayPopRef.current = true;
      window.history.go(-removeCount);
    }
  }, [activeOverlayKey]);

  const closeOverlayByHistoryKey = (key: string) => {
    switch (key) {
      case 'service-alert': setShowStartupApiPrompt(false); break;
      case 'edition-settings': setShowDigestSettings(false); break;
      case 'import-opml': setShowImportModal(false); break;
      case 'setup-wizard': dismissSetupWizard(); break;
      case 'weekly-review': setShowWeeklyReviewModal(false); break;
      case 'reader-appearance': setShowReaderAppearance(false); break;
    }
  };

  const closeArticle = () => {
    if (showReaderAppearance) {
      setShowReaderAppearance(false);
      return;
    }
    if (readerHistoryDepthRef.current > 0 && window.history.state?.curatorReader) {
      // Consuming the pushed entry fires popstate, which does the actual close below —
      // one back press equals one close, even when articles were opened on top of each other.
      window.history.back();
      return;
    }
    handleStopReadAloud();
    setSelectedArticle(null);
  };

  // Browser back while the reader is open closes the article; Escape closes it too, and
  // focus moves into the dialog on open and back to the trigger on close.
  React.useEffect(() => {
    const onPopState = () => {
      if (suppressOverlayPopRef.current) {
        suppressOverlayPopRef.current = false;
        const pendingArticle = pendingWeeklyArticleRef.current;
        if (pendingArticle) {
          pendingWeeklyArticleRef.current = null;
          openArticle(pendingArticle);
        }
        return;
      }
      if (showAddSourceModal) {
        // Back closes the dialog entry instead of navigating away from Curator.
        addSourceHistoryRef.current = false;
        closeAddSourceModal();
        return;
      }
      const overlayKey = overlayHistoryStackRef.current.pop();
      if (overlayKey) {
        closeOverlayByHistoryKey(overlayKey);
        return;
      }
      if (readerHistoryDepthRef.current > 0) {
        readerHistoryDepthRef.current -= 1;
        // Clearing the article also stops read-aloud via the session effect above.
        setSelectedArticle(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeArticle();
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyDown);
    };
  });

  // The Aa menu is a small popover inside the reading header: a tap anywhere else or Escape
  // closes it, and Escape must close the menu rather than the article underneath.
  React.useEffect(() => {
    if (!showReaderAppearance) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!readerAppearanceRef.current?.contains(event.target as Node)) setShowReaderAppearance(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setShowReaderAppearance(false);
      readerAppearanceButtonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [showReaderAppearance]);

  React.useEffect(() => {
    if (selectedArticle) {
      readerReturnFocusRef.current = (document.activeElement as HTMLElement) || null;
      // Wait a frame: the reader paints in this commit, and focusing before it lands makes iOS
      // scroll the page instead of the reader.
      requestAnimationFrame(() => readerHeadingRef.current?.focus());
    } else if (readerReturnFocusRef.current) {
      readerReturnFocusRef.current.focus?.();
      readerReturnFocusRef.current = null;
    }
  }, [selectedArticle]);

  useEffect(() => {
    if (savedIds.length > 0) {
      const allKnownArticles = [...digest, ...feedStreamArticles];
      if (allKnownArticles.length > 0) {
        setSavedArticles(prev => {
          const existingIds = new Set(prev.map(a => a.id));
          const missing = allKnownArticles.filter(item => savedIds.includes(item.id) && !existingIds.has(item.id));
          if (missing.length > 0) {
            return [...prev, ...missing];
          }
          return prev;
        });
      }
    }
  }, [digest, feedStreamArticles, savedIds]);

  const sourcesByFolder = sources.reduce((acc, src) => {
    const folder = displayFolder(src.folder);
    if (!acc[folder]) acc[folder] = [];
    acc[folder].push(src);
    return acc;
  }, {} as Record<string, SourceItem[]>);
  const sourceFolders = Array.from(new Set(['General', ...sources.map(src => displayFolder(src.folder))])).sort((a, b) => a.localeCompare(b));
  const sourceCategories = Array.from(new Set([
    'General',
    ...sourceFolders,
    ...sources.flatMap(src => normalizeCategoryLabels(src.categories, src.folder)),
  ])).sort((a, b) => a.localeCompare(b));
  const filteredSourcesByFolder = Object.entries(sourcesByFolder).reduce((acc, [folder, folderSources]) => {
    const matching = folderSources
      // A feed that stopped answering belongs to the failed list, not to its old folder.
      .filter(src => src.status !== 'failing')
      .filter(src => `${src.title} ${src.feedUrl} ${folder} ${normalizeCategoryLabels(src.categories, src.folder).join(' ')}`.toLowerCase().includes(sourceSearch.trim().toLowerCase()))
      .sort((a, b) => a.title.localeCompare(b.title));
    if (matching.length > 0) acc[folder] = matching;
    return acc;
  }, {} as Record<string, SourceItem[]>);

  // Failed feeds are listed together, so one dead site cannot hide inside a folder of working ones.
  const failedSources = sources
    .filter(src => src.status === 'failing')
    .filter(src => {
      const query = sourceSearch.trim().toLowerCase();
      return !query || `${src.title} ${src.feedUrl} ${displayFolder(src.folder)}`.toLowerCase().includes(query);
    })
    .sort((a, b) => a.title.localeCompare(b.title));

  // Only the failures that will not fix themselves are offered for a bulk delete; a site that is
  // merely quiet today keeps its place until the reader decides.
  const deadFailedSources = sources.filter(src => src.status === 'failing' && explainFeedFailure(src.failingReason).likelyDead);

  // The source an open article came from, plus its cached description (the article's own
  // copy of the blurb wins when the feed supplied one).
  const readerSource = selectedArticle
    ? sources.find(src => src.title.trim().toLowerCase() === selectedArticle.source.trim().toLowerCase())
    : undefined;
  const readerSourceDescription = (selectedArticle?.sourceDescription || readerSource?.description || '').trim();
  // The publication's own icon is the reader's one visual anchor; the article's host answers
  // when the feed itself is not in the saved list.
  const readerAvatar = selectedArticle
    ? getSourceAvatar(readerSource?.feedUrl || selectedArticle.url)
    : undefined;
  // The feed the masthead points at: the saved source when it matches, otherwise the
  // article's own publication name.
  const readerSourceTitle = readerSource?.title || selectedArticle?.source || '';
  // The same dateline the card carried, so opening a story never changes its date.
  const readerDateline = selectedArticle ? publishDateLabel(selectedArticle) : '';

  // The publication in the masthead is also a way back to it: tapping the icon or the name
  // closes the reader and opens that feed's own chronological stream.
  const openReaderSourceFeed = () => {
    if (!selectedArticle) return;
    setFeedArticleReturn(selectedArticle);
    scrollFeedStreamTopRef.current = true;
    handleOpenFeedStream(readerSourceTitle, readerSource?.id);
    closeArticle();
  };

  const returnToArticleFromFeed = () => {
    if (!feedArticleReturn) return;
    const article = feedArticleReturn;
    setFeedArticleReturn(null);
    openArticle(article);
  };

  // Landing on a feed should start at its newest entry, not at whatever the page under the
  // reader happened to be scrolled to. Declared after the close effect, which may focus a card.
  React.useEffect(() => {
    if (!scrollFeedStreamTopRef.current || selectedArticle || activeTab !== 'feeds') return;
    scrollFeedStreamTopRef.current = false;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [selectedArticle, activeTab]);

  // Editable feed categories, rather than organizational folders, seed interest suggestions.
  // A folder carried by several feeds is a subject worth offering; a label carried by one feed is
  // that feed's own name (a folder called "Substack"), which made a poor suggestion either way.
  const interestSuggestions = suggestionsFromFolders((() => {
    const counts = new Map<string, number>();
    sources.forEach(src => {
      const labels = new Set(normalizeCategoryLabels(src.categories, src.folder).map(label => label.trim()).filter(Boolean));
      labels.forEach(label => counts.set(label, (counts.get(label) || 0) + 1));
    });
    return [...counts.entries()].filter(([, count]) => count > 1).map(([label]) => label);
  })());

  // Pieces whose stored body came from an older cleaner, which the Saved header upgrades in one pass.
  const staleSavedCount = savedArticles.filter(articleNeedsBodyRefresh).length;
  const linkRefreshPercent = linkRefreshProgress && linkRefreshProgress.total > 0
    ? Math.round((linkRefreshProgress.done / linkRefreshProgress.total) * 100)
    : 0;

  const savedDigestItems = [
    ...savedArticles,
    ...digest.filter(d => savedIds.includes(d.id) && !savedArticles.some(s => s.id === d.id)),
    ...feedStreamArticles.filter(a => savedIds.includes(a.id) && !savedArticles.some(s => s.id === a.id))
  ];
  // A saved queue only stays useful if it can be searched: every word has to appear somewhere
  // in the piece, so "postgres indexing" narrows rather than widens.
  const savedVisibleItems = (() => {
    const terms = savedQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return savedDigestItems;
    return savedDigestItems.filter(item => {
      const haystack = [item.title, item.source, item.author, item.folder, item.summary]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return terms.every(term => haystack.includes(term));
    });
  })();
  // Older cached editions can still hold pieces the engine already marked as unreadable. Keep
  // them out of Today immediately, even while a fresh edition is being built or the server is offline.
  const todayDigest = digest.filter(item => !item.articleUnavailable);
  const mutedDigestItems = todayDigest.filter(item => Boolean(mutedCards[item.id]));
  // The app only builds when it is opened, and a failed build leaves the cached edition on
  // screen. Once that edition is from an earlier day the heading cannot say "Today's".
  const editionIsToday = digestCuratedAt > 0
    && new Date(digestCuratedAt).toDateString() === new Date().toDateString();
  // The settings sheet names the same edition the page is showing, so the two never disagree.
  const editionSheetTitle = todayDigest.length === 0 || editionIsToday ? 'Today\u2019s edition' : 'Your last edition';
  const editionStatusLabel = digestCuratedAt <= 0
    ? loadingDigest ? 'Building today\u2019s edition' : 'No edition yet'
    : editionIsToday ? 'Today\u2019s edition' : 'Last edition';
  // While a build runs the folio says which build it is, in place of the dateline. A refresh
  // re-reads every feed; any other build only rebuilds the edition from the feeds already
  // read. The first build of the day names itself, the way it always has.
  const editionBuildLabel = digestCuratedAt <= 0
    ? 'Building today\u2019s edition'
    : freshBuildRunning ? 'Re-reading every feed' : 'Rebuilding the edition';
  // The dateline belongs to the edition, not to the moment it is read: an edition left open
  // overnight must not be dated this morning.
  const mastheadDateline = new Date(digestCuratedAt > 0 ? digestCuratedAt : Date.now())
    .toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })
    .toUpperCase();
  // The folio at the end lists the mornings this browser kept — never the edition being read,
  // which is the page itself.
  const earlierEditions = editions.filter(edition =>
    !(digestCuratedAt > 0 && edition.curatedAt === digestCuratedAt),
  );
  const editionItems = todayDigest.filter(item => !mutedCards[item.id]);
  const editionMinutes = editionItems.reduce((total, item) => total + (parseInt(item.readTime, 10) || 0), 0);
  // The piece after the open one in the list the reader came from, so the end of an article can
  // continue into the next story instead of simply stopping.
  const readerQueue = activeTab === 'saved'
    ? savedDigestItems
    : activeTab === 'feeds'
      ? feedStreamArticles
      : todayDigest;
  const readerQueueIndex = selectedArticle ? readerQueue.findIndex(item => item.id === selectedArticle.id) : -1;
  const nextInReaderQueue = readerQueueIndex >= 0 ? readerQueue[readerQueueIndex + 1] : undefined;
  const allDigestItemsMuted = todayDigest.length > 0 && mutedDigestItems.length === todayDigest.length;
  // A story counts as dealt with the way its actions do: opened, read through, saved or voted
  // on. Once every story is in that state, the edition is finished.
  const allDigestItemsActioned = todayDigest.length > 0
    && todayDigest.every(item => Boolean(mutedCards[item.id]) || getCardActions(item.id).hasAnyAction);
  // A short edition should say why it is short rather than look like a failure. The run's own
  // counts decide it: an edition shorter than a normal one, from a day in which few feeds had
  // anything to publish. A reader who asked for three stories an edition never sees the note.
  const thinDayNote = (() => {
    if (!editionFeedCounts || todayDigest.length === 0) return '';
    if (todayDigest.length >= Math.min(itemCount, 4)) return '';
    const feeds = editionFeedCounts.read === 1 ? 'feed' : 'feeds';
    return `A thin day for your feeds: ${editionFeedCounts.withNews} of the ${editionFeedCounts.read} ${feeds} read published anything new.`;
  })();

  // A new round replaces the edition under the reader's feet, so land them on its first story
  // rather than wherever the finished edition had scrolled to. Only move when the edition
  // actually changed: a "nothing new" answer should leave them beside the button and its notice.
  const freshRoundStartRef = React.useRef<DigestItem[] | null>(null);
  // Its own flag, not the shared digest spinner: a settings change can start a background build
  // that must not make this button claim it is searching for a new set.
  const [startingFreshRound, setStartingFreshRound] = useState(false);
  const searchAnotherRound = () => {
    freshRoundStartRef.current = digest;
    setStartingFreshRound(true);
    void generateDigest({ fresh: true });
  };
  React.useEffect(() => {
    if (!freshRoundStartRef.current || loadingDigest) return;
    const previousEdition = freshRoundStartRef.current;
    freshRoundStartRef.current = null;
    setStartingFreshRound(false);
    // If the reader wandered to another tab while it searched, leave that page where it is.
    if (digest !== previousEdition && activeTab === 'today') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [loadingDigest, digest, activeTab]);
  // The wordmark scrolls away like a printed masthead, the folio under its rules must not:
  // the moment the page has carried the nameplate off the top of the screen, the dateline
  // pins itself under the safe area, so Settings and a fresh build stay one tap away from
  // anywhere in a long edition. Watching the masthead rather than the scroll offset means
  // nothing runs on the scroll path, and no layout is read while the page is moving.
  React.useEffect(() => {
    const masthead = todayHeaderRef.current;
    setFolioPinned(false);
    if (activeTab !== 'today' || !masthead || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      setFolioPinned(!(entries[0]?.isIntersecting ?? false));
    });
    observer.observe(masthead);
    return () => observer.disconnect();
  }, [activeTab]);
  // One row of doses, drawn the same in the Today edition sheet and in Settings: the word
  // carries the intent, the number the count, and the hint the time it will take.
  const renderDoseRow = (ariaLabel: string) => (
    <div role="group" aria-label={ariaLabel} className="grid grid-cols-3 gap-2">
      {DIGEST_DOSES.map((dose) => {
        const selected = itemCount === dose.count;
        return (
          <button
            key={dose.count}
            type="button"
            onClick={() => setItemCount(dose.count)}
            aria-pressed={selected}
            aria-label={`${dose.label} — ${dose.count} stories, ${dose.hint}`}
            className={`min-h-[68px] rounded-xl px-2 py-2.5 text-center transition ${
              selected ? 'bg-[#1c1a17] text-[#f6f1e7]' : 'border border-[#c9bc9f] text-[#6f675c] hover:text-[#1c1a17]'
            }`}
          >
            {/* No wrap: this row is narrower in Settings, where "Standard" broke in two. */}
            <span className="block whitespace-nowrap text-[9px] font-semibold uppercase leading-none tracking-[0.1em]">{dose.label}</span>
            <span className="mt-1 block text-lg font-semibold leading-none">{dose.count}</span>
            <span className={`mt-1 block text-[10px] leading-none ${selected ? 'text-[#c9bc9f]' : 'text-[#6f675c]'}`}>{dose.hint}</span>
          </button>
        );
      })}
    </div>
  );

  // The dose is named once, in Settings' "Today's edition" panel, so the folio reports only
  // what the edition actually holds — a short Deep edition reads "13 stories", not the setting.
  const currentDose = DIGEST_DOSES.find(dose => dose.count === itemCount) ?? DIGEST_DOSES[1];
  const editionCountLabel = todayDigest.length === 0
    ? 'No stories yet'
    : `${todayDigest.length} ${todayDigest.length === 1 ? 'story' : 'stories'}`;

  // The front page sets the edition by size: one lead, two second reads, and the rest as a
  // ruled index. The engine's order is kept inside each group, so the top of the page is still
  // its judgement of what matters most.
  //
  // The stretch picks are not part of that run. They are the edition's one aside, set inset at
  // the turn of the page — after the second reads, before the index — so a piece chosen for range
  // interrupts the reading once instead of being appended as a second digest. The aside only has
  // a place when the page has its own stories to interrupt; an edition made only of stretch picks
  // is the edition, not an aside to it.
  const readableDigest = todayDigest.filter(item => !mutedCards[item.id]);
  const stretchStories = readableDigest.filter(item => item.isOutOfBubble);
  const regularStories = readableDigest.filter(item => !item.isOutOfBubble);
  const showsStretchAside = regularStories.length > 0 && stretchStories.length > 0;
  const frontPageStories = regularStories.length > 0 ? regularStories : readableDigest;
  const leadStory = frontPageStories[0];
  const secondReads = frontPageStories.slice(1, 3);
  const indexStories = frontPageStories.slice(3);
  const mutedDigestStories = todayDigest.filter(item => Boolean(mutedCards[item.id]));
  const stretchAsideStories = showsStretchAside ? stretchStories : [];
  // A set-aside stretch keeps its row inside the aside, where Undo can be found where the story
  // was; every other set-aside story keeps its row in the index.
  const setAsideStretchStories = showsStretchAside
    ? mutedDigestStories.filter(item => item.isOutOfBubble)
    : [];
  const setAsideStories = showsStretchAside
    ? mutedDigestStories.filter(item => !item.isOutOfBubble)
    : mutedDigestStories;
  const leadActions = getCardActions(leadStory?.id || '');
  const leadStatus = leadActions.isReadThrough ? 'Read through' : leadActions.isClicked ? leadActions.openedLabel : '';
  const leadByline = leadStory ? bylineLineFor(leadStory) : { lead: '', readTime: '' };
  const leadSaved = Boolean(leadStory && savedIds.includes(leadStory.id));
  const leadOpening = leadStory
    ? distinctLeadOpening(leadStory.summary || '', openingParagraph(leadStory.fullText || ''))
    : '';

  const restoreAllMutedCards = () => {
    const restoredIds = mutedDigestItems.map(item => item.id);
    if (restoredIds.length === 0) return;

    // Muting starts a background refresh. Cancel it so a response built from the dislike
    // cannot land after the restore and replace the stories the reader just brought back.
    digestRequestRef.current += 1;
    setLoadingDigest(false);

    setMutedCards((current) => {
      const next = { ...current };
      restoredIds.forEach((id) => { delete next[id]; });
      return next;
    });
    setSemanticFeedback((current) => current.filter(entry => !restoredIds.includes(entry.id)));
    setSignals((current) => ({
      ...current,
      lessIds: (current.lessIds || []).filter(id => !restoredIds.includes(id)),
      moreTopics: [],
      lessTopics: [],
      more: [],
      less: [],
    }));

    showToast(restoredIds.length === 1
      ? 'Restored 1 hidden story to your digest'
      : `Restored ${restoredIds.length} hidden stories to your digest`);
  };
  const currentCalibrationItem = calibrationCandidates[calibrationIndex];
  const articleParagraphs = selectedArticle ? buildArticleParagraphs(selectedArticle.fullText) : [];
  // A video read back from storage is checked again before the reader plays it, so a damaged save
  // or a hand-edited backup cannot put an arbitrary page in a frame.
  const articleVideo = selectedArticle ? readVideoEmbed(selectedArticle.video) : null;
  // A piece with a video gives the video the lead slot: a picture above the player would show the
  // same frame twice, so the feed's own still becomes the player's still instead.
  const articleVideoWithPoster = articleVideo
    ? { ...articleVideo, poster: articleVideo.poster || selectedArticle?.bannerImage }
    : null;
  const readAloudActive = Boolean(selectedArticle && speechArticleId === selectedArticle.id);
  // The tick on the progress line marks the furthest point this piece has been read to, so
  // scrolling back up does not wipe out where the reader actually got to.
  const readerFurthestDepth = selectedArticle
    ? Math.min(100, readingStats[selectedArticle.id]?.maxDepth || 0)
    : 0;
  const readerHasFinished = Boolean(selectedArticle && (
    readingStats[selectedArticle.id]?.finished || readerFurthestDepth >= READ_THROUGH_DEPTH
  ));
  const speechPercent = speechProgress.total > 0
    ? Math.min(100, Math.round((speechProgress.index / speechProgress.total) * 100))
    : 0;
  // The bar explains the quiet from the first press until the first clip is audible. The voice
  // downloads, and then a machine without a graphics card spends seconds writing that first
  // sentence; through both there is nothing to pause and no sentence to count.
  const speechDownloading = readAloudActive && speechEngine === 'kokoro' && kokoroState.status === 'downloading';
  const speechPreparing = readAloudActive && speechEngine !== 'device' && !speechHeard;
  const speechBarPercent = speechDownloading ? Math.round(kokoroState.progress * 100) : speechPercent;

  // Which paragraph the reader is on now: the first one still in view below the sticky header.
  const readerParagraphOnScreen = () => {
    for (let i = 0; i < articleParagraphs.length; i += 1) {
      const element = document.getElementById(`reader-paragraph-${i}`);
      if (!element) continue;
      if (element.getBoundingClientRect().bottom > 96) return i;
    }
    return 0;
  };

  // One listen control, reachable from any scroll position. Starting mid-article speaks from the
  // paragraph on screen rather than dropping the reader back at the headline; once listening, the
  // same control pauses and resumes, and the floating bar carries the rest.
  const handleListenTap = (article: DigestItem) => {
    if (readAloudActive) {
      setSpeechPanelOpen(true);
      handleToggleReadAloud(article);
      return;
    }
    const queue = buildSpeechQueue(article);
    const fromParagraph = readerParagraphOnScreen();
    const at = queue.findIndex(chunk => chunk.paragraphIndex >= fromParagraph);
    startSpeech(article, at === -1 ? 0 : at);
  };

  return (
    <div className="min-h-screen bg-[#f6f1e7] text-[#1c1a17] flex flex-col font-sans selection:bg-[#1c1a17]/15 selection:text-[#1c1a17] w-full max-w-full overflow-x-clip">
      {/* Toast status and Undo action, kept clear of the reading header and text */}
      {activeToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed safe-toast left-1/2 -translate-x-1/2 z-[60] w-fit max-w-[calc(100vw-2rem)] bg-[#1c1a17] border border-[#1c1a17] text-[#f6f1e7] text-xs px-3 py-2 rounded-xl shadow-2xl flex items-center gap-2 animate-fade-in"
        >
          <Info className="w-3 h-3 shrink-0" />
          <span className="min-w-0 truncate leading-tight">{activeToast.message}</span>
          {activeToast.actionLabel && activeToast.onAction && (
            <button
              type="button"
              onClick={() => {
                activeToast.onAction?.();
                setActiveToast(null);
              }}
              className="ml-auto shrink-0 inline-flex min-h-8 items-center justify-center gap-1 rounded-lg border border-[#f6f1e7]/40 bg-transparent px-2.5 text-[11px] font-semibold transition hover:bg-[#f6f1e7]/15 cursor-pointer"
            >
              {activeToast.actionIcon
                ? <activeToast.actionIcon className="w-3 h-3" />
                : <RotateCcw className="w-3 h-3" />}
              <span>{activeToast.actionLabel}</span>
            </button>
          )}
        </div>
      )}

      {/* Offers the new bundle when the server has moved on, so an installed app does not keep
          showing an old build stamp after a deploy. */}
      <NewBuildPrompt />

      {/* Reading View Modal */}
      {selectedArticle && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedArticle.title}
          data-reader-theme={readerTheme}
          className="reader-surface fixed inset-0 z-50 overflow-y-auto flex flex-col"
          onScroll={(e) => {
            const target = e.currentTarget;
            const scrollHeight = target.scrollHeight - target.clientHeight;
            if (scrollHeight > 0 && selectedArticle) {
              const progress = Math.min(100, Math.round((target.scrollTop / scrollHeight) * 100));
              // The bar follows where the reader is now; the stats below keep the furthest point
              // they reached, which is what decides whether a piece counts as read.
              setReaderScrollProgress(prev => (prev === progress ? prev : progress));
              const previousDepth = readingStats[selectedArticle.id]?.maxDepth || 0;
              const wasFinished = previousDepth >= READ_THROUGH_DEPTH;
              setReadingStats(prev => {
                const current = prev[selectedArticle.id] || { maxDepth: 0, finished: false };
                const newMax = Math.max(current.maxDepth || 0, progress);
                const finished = newMax >= READ_THROUGH_DEPTH;
                if (newMax === (current.maxDepth || 0) && finished === Boolean(current.finished)) return prev;
                return {
                  ...prev,
                  [selectedArticle.id]: { maxDepth: newMax, finished, lastRead: Date.now() }
                };
              });
              if (progress >= READ_THROUGH_DEPTH || wasFinished) {
                setReadArticleIds(prev => (prev.includes(selectedArticle.id) ? prev : [...prev, selectedArticle.id]));
                const minutes = parseInt(selectedArticle.readTime) || 0;
                setWeeklyHistory(prev => {
                  if (prev.some(it => it.id === selectedArticle.id)) return prev;
                  return [{
                    id: selectedArticle.id,
                    title: selectedArticle.title,
                    source: selectedArticle.source,
                    folder: selectedArticle.folder,
                    readTime: selectedArticle.readTime,
                    minutesSpent: minutes,
                    completedAt: Date.now(),
                    url: selectedArticle.url
                  }, ...prev];
                });
              }
            }
          }}
        >
          <header className="reader-header sticky top-0 z-30 safe-reader-header px-3 pb-2 backdrop-blur-md sm:px-5 flex items-center justify-between gap-2">
            {/* How far through the piece the reader has scrolled. The line starts just below the
                phone's safe area, because the header's top padding is where the notch sits and a
                line drawn at the very top disappears underneath it. */}
            <div className="reader-header-progress absolute inset-x-0 top-[env(safe-area-inset-top,0px)] h-[2px] overflow-hidden">
              <div
                className="reader-fill h-full"
                style={{ width: `${readerScrollProgress}%` }}
                role="progressbar"
                aria-valuenow={readerScrollProgress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Article reading progress"
              />
              {readerFurthestDepth > readerScrollProgress && (
                <div
                  className="reader-furthest absolute inset-y-0 w-[2px]"
                  style={{ right: `${100 - readerFurthestDepth}%` }}
                  aria-hidden="true"
                />
              )}
            </div>

            <button
              type="button"
              ref={readerCloseButtonRef}
              onClick={closeArticle}
              className="reader-dim-button flex min-h-11 max-w-[11rem] items-center gap-1.5 rounded-full pl-1 pr-2 text-sm font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="truncate">{readerBackLabel}</span>
            </button>

            <div className="flex items-center gap-1">
              {/* The voice is one tap away wherever the reader is: the byline's Listen sits at the
                  top of the page and scrolls away, so this is the copy that stays. */}
              <button
                type="button"
                onClick={() => handleListenTap(selectedArticle)}
                aria-pressed={readAloudActive}
                className={`reader-icon ${readAloudActive ? 'is-on' : ''}`}
                title={
                  readAloudActive
                    ? (speechPaused ? 'Resume reading aloud' : 'Pause reading aloud')
                    : 'Listen — read aloud from here'
                }
                aria-label={
                  readAloudActive
                    ? (speechPaused ? 'Resume reading aloud' : 'Pause reading aloud')
                    : `Listen — read aloud from here with ${speechVoiceLabel}`
                }
              >
                <Headphones className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => handleSave(selectedArticle)}
                aria-pressed={savedIds.includes(selectedArticle.id)}
                className={`reader-icon ${savedIds.includes(selectedArticle.id) ? 'is-on' : ''}`}
                title={savedIds.includes(selectedArticle.id) ? 'Remove from saved' : 'Save for later'}
                aria-label={savedIds.includes(selectedArticle.id) ? `Remove "${selectedArticle.title}" from saved` : `Save "${selectedArticle.title}" for later`}
              >
                <Bookmark className={`w-4 h-4 ${savedIds.includes(selectedArticle.id) ? 'fill-current' : ''}`} />
              </button>

              {/* Settings for the app itself; Aa covers how this page looks. */}
              <button
                type="button"
                onClick={() => {
                  closeArticle();
                  setActiveTab('settings');
                }}
                className="reader-icon"
                title="Settings — edition, interests and providers"
                aria-label="Open Settings"
              >
                <Settings className="w-4 h-4" />
              </button>

              {/* Reading appearance: theme, face and size, one tap from the article */}
              <div className="relative" ref={readerAppearanceRef}>
                <button
                  type="button"
                  ref={readerAppearanceButtonRef}
                  onClick={() => setShowReaderAppearance(open => !open)}
                  aria-expanded={showReaderAppearance}
                  aria-controls="reader-appearance-menu"
                  className={`reader-icon ${showReaderAppearance ? 'is-on' : ''}`}
                  title="Reading appearance — theme, typeface, text size"
                  aria-label="Reading appearance"
                >
                  <span aria-hidden="true" className="reader-serif text-[0.95rem] font-medium leading-none">Aa</span>
                </button>

                {showReaderAppearance && (
                  <div
                    id="reader-appearance-menu"
                    role="group"
                    aria-label="Reading appearance"
                    className="reader-panel absolute right-0 top-full z-40 mt-2 w-[min(17.5rem,calc(100vw-3rem))] rounded-2xl border p-3 shadow-2xl animate-fade-in"
                  >
                    <p className="reader-dim text-[0.6875rem] font-semibold uppercase tracking-[0.14em] mb-2">Theme</p>
                    <div className="grid grid-cols-3 gap-2">
                      {READER_THEMES.map(theme => (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => setReaderTheme(theme.id)}
                          aria-pressed={readerTheme === theme.id}
                          className="reader-button flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-[0.6875rem] font-medium transition"
                        >
                          <span
                            aria-hidden="true"
                            className="h-6 w-6 rounded-full border"
                            style={{ backgroundColor: theme.swatch, borderColor: `${theme.ink}33` }}
                          />
                          <span>{theme.label}</span>
                        </button>
                      ))}
                    </div>

                    <p className="reader-dim text-[0.6875rem] font-semibold uppercase tracking-[0.14em] mt-3 mb-2">Typeface</p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setReaderFace('serif')}
                        aria-pressed={readerFace === 'serif'}
                        className="reader-serif reader-button rounded-xl border px-2 py-2.5 text-sm transition"
                      >
                        Serif
                      </button>
                      <button
                        type="button"
                        onClick={() => setReaderFace('sans')}
                        aria-pressed={readerFace === 'sans'}
                        className="reader-sans reader-button rounded-xl border px-2 py-2.5 text-sm transition"
                      >
                        Sans-serif
                      </button>
                    </div>

                    <p className="reader-dim text-[0.6875rem] font-semibold uppercase tracking-[0.14em] mt-3 mb-2">Text size</p>
                    <div className="grid grid-cols-4 gap-2">
                      {READER_SIZES.map(size => (
                        <button
                          key={size}
                          type="button"
                          onClick={() => setReaderSize(size)}
                          aria-pressed={readerSize === size}
                          className="reader-button rounded-xl border px-1 py-2 text-xs font-semibold tabular-nums transition"
                          aria-label={`Text size ${size} pixels`}
                        >
                          {size}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

            </div>
          </header>

          <main
            className={`reader-column mx-auto flex-1 px-5 pt-4 sm:px-6 ${speechPanelOpen ? 'pb-40' : 'pb-28'} ${readerFace === 'serif' ? 'reader-serif' : 'reader-sans'}`}
            style={{ fontSize: `${readerSize}px` }}
          >
            {/* The masthead is the page's identity: the publication's avatar, its name, the
                headline and one line of credit — no frame around any of it. */}
            <div className="reader-masthead">
              <div className="flex items-center gap-3">
                {/* The icon and the name are both doors to the same feed. */}
                <button
                  type="button"
                  onClick={openReaderSourceFeed}
                  className="reader-avatar shrink-0 transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50"
                  title={`Open the ${readerSourceTitle} feed`}
                  aria-label={`Open the ${readerSourceTitle} feed`}
                >
                  {readerAvatar && (
                    <img
                      src={readerAvatar}
                      alt=""
                      decoding="async"
                      onLoad={markTinyIcon}
                      onError={(event) => { (event.currentTarget as HTMLElement).style.display = 'none'; }}
                    />
                  )}
                  <span className="reader-avatar-initials font-sans" aria-hidden="true">{selectedArticle.source.slice(0, 2).toUpperCase()}</span>
                </button>
                <div className="min-w-0 font-sans">
                  <div className="flex max-w-full items-center gap-0.5">
                    <button
                      type="button"
                      onClick={openReaderSourceFeed}
                      title={`Open the ${readerSourceTitle} feed`}
                      aria-label={`Open the ${readerSourceTitle} feed`}
                      className="reader-strong inline-flex min-w-0 max-w-full items-center rounded-lg text-left text-[0.82rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50"
                    >
                      <span className="publication-title truncate">{selectedArticle.source}</span>
                    </button>
                    {readerSourceDescription && (
                      <button
                        type="button"
                        onClick={() => setShowReaderSourceNote(prev => !prev)}
                        aria-expanded={showReaderSourceNote}
                        title={showReaderSourceNote ? 'Hide the source description' : `About ${selectedArticle.source}`}
                        aria-label={showReaderSourceNote ? 'Hide the source description' : `About ${selectedArticle.source}`}
                        className="reader-dim-button -my-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors"
                      >
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showReaderSourceNote ? 'rotate-180' : ''}`} />
                      </button>
                    )}
                  </div>
                  <div className="reader-dim mt-1 text-[0.64rem] font-medium uppercase tracking-[0.2em]">
                    {displayFolder(selectedArticle.folder)}
                  </div>
                </div>
              </div>

              {showReaderSourceNote && readerSourceDescription && (
                <p className="reader-dim mt-3 max-w-[46ch] font-sans text-xs leading-relaxed">{readerSourceDescription}</p>
              )}

              <h1
                ref={readerHeadingRef}
                tabIndex={-1}
                className="reader-heading reader-ink mt-6 text-balance text-[1.95em] font-semibold leading-[1.12] tracking-[-0.024em] focus:outline-none"
              >
                {headline(selectedArticle)}
              </h1>

              <div className="reader-dim mt-4 flex flex-wrap items-center gap-x-2 gap-y-1.5 font-sans text-[0.75rem]">
                {selectedArticle.author && (
                  <span className="reader-ink font-medium">By {selectedArticle.author}</span>
                )}
                {readerDateline && (
                  <span>{decodeEntities(readerDateline)}</span>
                )}
                {selectedArticle.readTime && (
                  <span>{decodeEntities(selectedArticle.readTime)}</span>
                )}
                {/* The voice is its own mark rather than a continuation of the byline: a
                    separator before it began the second line with a stray dot on a phone. */}
                <button
                  type="button"
                  onClick={() => handleListenTap(selectedArticle)}
                  aria-pressed={readAloudActive}
                  className="reader-listen-trigger inline-flex min-h-10 items-center gap-1.5 rounded-full px-1 text-[0.75rem] font-semibold transition-colors"
                  aria-label={
                    readAloudActive
                      ? (speechPaused ? 'Resume reading aloud' : 'Pause reading aloud')
                      : `Listen — read aloud with ${speechVoiceLabel}`
                  }
                >
                  <Headphones className="h-3.5 w-3.5" />
                  <span>{readAloudActive ? 'Listening' : 'Listen'}</span>
                </button>
              </div>
              <p className="reader-dim mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-[0.68rem]">
                <span className="inline-flex items-center gap-1.5">
                  {storageFailure ? <AlertCircle aria-hidden="true" className="h-3 w-3" /> : <Check aria-hidden="true" className="h-3 w-3" />}
                  {storageFailure
                    ? 'Progress may not be saved on this device'
                    : readerHasFinished
                      ? 'Finished · progress saved on this device'
                      : readerFurthestDepth > 0
                        ? `${readerFurthestDepth}% read · progress saved on this device`
                        : 'Progress saves on this device as you read'}
                </span>
                {savedIds.includes(selectedArticle.id) && (
                  <span className="inline-flex items-center gap-1.5">
                    <Bookmark aria-hidden="true" className="h-3 w-3 fill-current" />
                    Saved for later
                  </span>
                )}
              </p>
            </div>

            {!articleVideoWithPoster && selectedArticle.bannerImage && (
              <figure className="reader-figure font-sans mt-7">
                <img
                  src={selectedArticle.bannerImage}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  onError={(event) => { (event.currentTarget.parentElement as HTMLElement).style.display = 'none'; }}
                />
              </figure>
            )}

            {articleVideoWithPoster && (
              <ReaderVideo
                video={articleVideoWithPoster}
                title={selectedArticle.title}
                onExternalClick={handleExternalClick}
              />
            )}

            {hasCuratorNote(selectedArticle.why) && (
              <div className="reader-note font-sans mt-8">
                <div className="reader-accent text-[0.62rem] font-semibold uppercase tracking-[0.22em]">Curator’s note</div>
                <p className="reader-ink mt-2 text-[0.94rem] italic leading-relaxed opacity-85">{selectedArticle.why}</p>
              </div>
            )}

            <div className="reader-body mt-11">
              {articleParagraphs.length > 0 ? articleParagraphs.map((paragraph, idx) => {
                const isSpeakingHere = readAloudActive && speechProgress.paragraph === idx;
                const picture = parseImageBlock(paragraph);
                if (picture) {
                  // The lead picture already sits above the byline; a body that repeats it would
                  // show the same image twice.
                  if (webUrlHref(selectedArticle.bannerImage) === picture.url) return null;
                  return (
                    <figure key={idx} className="reader-body-figure font-sans">
                      <img
                        src={picture.url}
                        alt={picture.alt}
                        loading="lazy"
                        decoding="async"
                        onError={(event) => { (event.currentTarget.parentElement as HTMLElement).style.display = 'none'; }}
                      />
                    </figure>
                  );
                }
                const table = parseTableBlock(paragraph);
                if (table) {
                  return (
                    <div
                      key={idx}
                      id={`reader-paragraph-${idx}`}
                      className={`reader-table-wrap font-sans${isSpeakingHere ? ' reader-speaking reader-ink' : ''}`}
                    >
                      <table className="reader-table">
                        {table.header && (
                          <thead>
                            <tr>{table.header.map((cell, column) => <th key={column} scope="col">{cell}</th>)}</tr>
                          </thead>
                        )}
                        <tbody>
                          {table.rows.map((row, rowIndex) => (
                            <tr key={rowIndex}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                }
                // Read-aloud makes every block a place to start from, so the body's blocks share
                // one target: the id the voice scrolls to, the tap, and the highlight on the block
                // being spoken.
                const speechTarget = (index: number, label: string) => ({
                  id: `reader-paragraph-${index}`,
                  onClick: readAloudActive ? () => jumpSpeechToParagraph(index) : undefined,
                  title: readAloudActive ? label : undefined,
                  className: index === speechProgress.paragraph && readAloudActive
                    ? 'reader-speaking reader-ink'
                    : readAloudActive ? 'cursor-pointer' : '',
                });
                const marker = blockMarker(paragraph);
                if (marker?.role === 'heading') {
                  // The piece's title is the page's h1, so a heading from the body steps in at h2
                  // and a sub-subhead at h3.
                  const Heading = marker.level === 3 ? 'h3' : 'h2';
                  return (
                    <Heading key={idx} {...speechTarget(idx, 'Listen from this heading')}>
                      {renderParagraphText(marker.text, handleExternalClick)}
                    </Heading>
                  );
                }
                if (marker?.role === 'quote') {
                  return (
                    <blockquote key={idx} {...speechTarget(idx, 'Listen from this passage')}>
                      {renderParagraphText(marker.text, handleExternalClick)}
                    </blockquote>
                  );
                }
                if (marker?.role === 'list-item') {
                  // Consecutive items are one list, so its first item draws it and the rest join
                  // it. A numbered run keeps its order and is drawn in an <ol>.
                  const previous = idx > 0 ? blockMarker(articleParagraphs[idx - 1]) : null;
                  if (previous?.role === 'list-item' && previous.ordered === marker.ordered) return null;
                  const items: Array<{ index: number; text: string }> = [];
                  for (let cursor = idx; cursor < articleParagraphs.length; cursor += 1) {
                    const item = blockMarker(articleParagraphs[cursor]);
                    if (item?.role !== 'list-item' || item.ordered !== marker.ordered) break;
                    items.push({ index: cursor, text: item.text });
                  }
                  const listItems = items.map(item => (
                    <li key={item.index} {...speechTarget(item.index, 'Listen from this item')}>
                      {renderParagraphText(item.text, handleExternalClick)}
                    </li>
                  ));
                  return marker.ordered
                    ? <ol key={idx}>{listItems}</ol>
                    : <ul key={idx}>{listItems}</ul>;
                }
                return (
                  <p key={idx} {...speechTarget(idx, 'Listen from this paragraph')}>
                    {renderParagraphText(paragraph, handleExternalClick)}
                  </p>
                );
              }) : (
                <p className="reader-dim text-base">This feed supplied no readable body text. Use “Read original” below to open the article.</p>
              )}
            </div>

            <div className="reader-dim flex items-center justify-center pt-10 pb-8">
              <span className="select-none text-sm tracking-[0.6em] opacity-40" aria-hidden="true">· · ·</span>
            </div>

            <footer className="reader-footer font-sans">
              <a
                href={webUrlHref(selectedArticle.url) || '#'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(event) => {
                  handleExternalClick(event, selectedArticle.url);
                  // Only a record of when it was opened: reading the rest happens in another
                  // app, which this one cannot see, so it must not claim the article was finished.
                  setReadingStats(prev => ({
                    ...prev,
                    [selectedArticle.id]: {
                      ...prev[selectedArticle.id],
                      lastRead: Date.now()
                    }
                  }));
                  setReadArticleIds(prev => (prev.includes(selectedArticle.id) ? prev : [...prev, selectedArticle.id]));
                  showToast('Opening original');
                }}
                className="reader-original inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors"
                title={`Read original on ${selectedArticle.source} (opens external browser or app)`}
                aria-label={`Read original on ${selectedArticle.source}`}
              >
                <span>Read original</span>
                <ExternalLink className="w-4 h-4" />
              </a>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 border-t border-[var(--reader-line)] pt-3">
                <FeedbackActions
                  tone="reader"
                  isMore={signals.moreIds?.includes(selectedArticle.id) || false}
                  isLess={signals.lessIds?.includes(selectedArticle.id) || false}
                  onMore={() => handleMore(selectedArticle)}
                  onLess={() => handleLess(selectedArticle)}
                />
                {signals.lessIds?.includes(selectedArticle.id) && (
                  <button
                    type="button"
                    onClick={() => undoHandleLess(selectedArticle.id)}
                    className="reader-link inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors"
                    title="Undo — put this one story back in your digest"
                    aria-label="Undo — put this one story back in your digest"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Undo</span>
                  </button>
                )}
              </div>

              {savedIds.includes(selectedArticle.id) && (
                <p className="reader-dim mt-3 inline-flex items-center gap-1.5 text-xs">
                  <Bookmark className="w-3 h-3 fill-current" />
                  Saved to your queue
                </p>
              )}

              {/* The page ends with somewhere to go: the next story in the list it came from, and
                  the way back to that list. Reaching the bottom used to be a dead end. */}
              <div className="mt-6 flex w-full flex-wrap items-center justify-center gap-2">
                {nextInReaderQueue && (
                  <button
                    type="button"
                    onClick={() => openArticle(nextInReaderQueue)}
                    className="reader-button inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition"
                    title={`Next: ${nextInReaderQueue.title}`}
                  >
                    <span className="truncate">Next: {nextInReaderQueue.title}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeArticle}
                  className="reader-dim-button inline-flex min-h-11 items-center rounded-full border border-transparent px-4 text-xs font-medium transition"
                >
                  {readerBackLabel}
                </button>
              </div>
            </footer>
          </main>

          {/* The listening controls float over the page, so they are always one tap away
              without standing between the reader and the last paragraph. */}
          {speechPanelOpen && (
            <div className="reader-listen font-sans" role="region" aria-label="Read aloud">
              <div className="reader-listen-card mx-auto w-full max-w-md">
                <div
                  className="reader-track h-[3px] overflow-hidden"
                  role="progressbar"
                  aria-valuenow={speechPreparing ? undefined : speechBarPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-busy={speechPreparing}
                  aria-label={speechDownloading ? 'Kokoro voice loading progress' : speechPreparing ? 'Getting the voice ready' : 'Read aloud progress'}
                >
                  {/* A download has a number to show; writing the first sentence does not, so
                      the line pulses rather than sitting empty as if nothing were happening */}
                  <div
                    className={`reader-fill h-full transition-all duration-500 ${speechPreparing && !speechDownloading ? 'animate-pulse' : ''}`}
                    style={{ width: `${speechPreparing && !speechDownloading ? 100 : speechBarPercent}%` }}
                  />
                </div>

                <div className="flex items-center gap-2 p-2 pl-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (readAloudActive) handleToggleReadAloud(selectedArticle);
                      else startSpeech(selectedArticle);
                    }}
                    className="reader-play flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition disabled:opacity-40"
                    disabled={speechPreparing}
                    title={speechDownloading ? 'Loading the voice' : speechPreparing ? 'Getting the first sentence ready' : readAloudActive && !speechPaused ? 'Pause' : 'Play'}
                    aria-label={speechDownloading ? 'Loading the Kokoro voice' : speechPreparing ? 'Getting the first sentence ready' : readAloudActive && !speechPaused ? 'Pause reading aloud' : readAloudActive ? 'Resume reading aloud' : 'Start reading aloud'}
                  >
                    {readAloudActive && !speechPaused
                      ? <Pause className="w-3.5 h-3.5 fill-current" />
                      : <Play className="ml-0.5 w-3.5 h-3.5 fill-current" />}
                  </button>

                  <div className="min-w-0 flex-1 pl-1">
                    <p className="reader-ink truncate text-[0.8rem] font-semibold">
                      {speechPreparing
                        ? (speechDownloading ? 'Loading Kokoro' : 'Getting ready')
                        : readAloudActive ? (speechPaused ? 'Paused' : 'Listening') : 'Ready to listen'}
                    </p>
                    <p className="reader-dim truncate text-[0.68rem] tabular-nums">
                      {speechPreparing
                        ? (speechDownloading ? `${speechBarPercent}% · downloading the voice` : 'preparing the first sentence')
                        : readAloudActive
                          ? `${speechPercent}% · ${Math.min(speechProgress.index + 1, speechProgress.total || 1)} of ${speechProgress.total || 1} sentences`
                          : `${speechVoiceLabel} at ${speechRate.toFixed(2)}×`}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={stopSpeech}
                    className="reader-icon shrink-0"
                    title="Stop reading aloud"
                    aria-label="Stop reading aloud"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={() => { stopSpeech(); setSpeechPanelOpen(false); }}
                    className="reader-icon shrink-0"
                    title="Close the listening bar"
                    aria-label="Close the listening bar"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Today opens like a printed front page: the nameplate takes the page to itself, then
          a double rule, then a folio that dates the edition and holds the two things you can
          do to it as one pair of stamps. Only the folio stays on screen — the wordmark
          scrolls away like a masthead, and the dateline pins itself once it has gone. */}
      {activeTab === 'today' ? (
        <>
          <header ref={todayHeaderRef} inert={backgroundInert} className="w-full">
            <div className="mx-auto w-full max-w-3xl px-4 pb-1 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-6 sm:pt-[max(0.75rem,env(safe-area-inset-top))]">
              <h1 className="flex items-baseline justify-center gap-[0.12em] whitespace-nowrap font-serif text-[clamp(1.55rem,7vw,2.25rem)] leading-none">
                <span className="text-[0.42em] font-semibold uppercase tracking-[0.24em] text-[#8a5a24]">The</span>
                <span className="font-semibold uppercase tracking-[0.015em] text-[#1c1a17]">Curator</span>
              </h1>

              {/* The paired rules keep the newspaper feel without adding another header row. */}
              <div aria-hidden="true" className="mt-1.5 flex flex-col gap-[3px]">
                <span className="h-[2px] w-full bg-[#1c1a17]/50" />
                <span className="h-px w-full bg-[#1c1a17]/20" />
              </div>
            </div>
          </header>

          {/* The folio is the one part of the masthead that pins, so the edition can be
              rebuilt and Settings opened from anywhere in the page rather than only at its
              top. While pinned it carries the wordmark's paired rules instead of a plain
              border, so a scrolled front page still reads as one sheet of paper. */}
          <div
            inert={backgroundInert}
            className={`sticky top-0 z-30 w-full transition-colors ${
              folioPinned ? 'bg-[#f6f1e7]' : 'bg-transparent'
            }`}
          >
            <div
              className={`mx-auto w-full max-w-3xl px-4 sm:px-6 ${
                folioPinned ? 'pb-1 pt-[max(0.25rem,env(safe-area-inset-top))]' : 'pb-2 pt-1.5'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                {loadingDigest ? (
                  // A build in progress says which one it is instead of leaving the stamp to
                  // spin on its own: only a refresh re-reads every feed.
                  <p role="status" className="min-w-0 truncate text-[9px] font-semibold uppercase leading-none tracking-[0.12em] text-[#1c1a17]">
                    {editionBuildLabel}
                  </p>
                ) : (
                  <div className="flex min-w-0 items-baseline gap-2">
                    <p className="min-w-0 truncate text-[9px] font-medium uppercase leading-none tracking-[0.12em] text-[#6f675c]">
                      {digestCuratedAt > 0 ? mastheadDateline : editionStatusLabel}
                    </p>
                    {/* The count is where the edition's size is described, so it is also where
                        it is changed: tapping it opens the edition sheet, the one editor for
                        dose and serendipity. The padding is cancelled by its margin, so the
                        tap area grows past the small print without moving the dateline. */}
                    <button
                      type="button"
                      onClick={() => setShowDigestSettings(true)}
                      aria-haspopup="dialog"
                      aria-expanded={showDigestSettings}
                      title="Change the edition's size"
                      className="-mx-1 -my-3 inline-flex shrink-0 items-baseline whitespace-nowrap px-1 py-3 text-[10px] leading-none tabular-nums text-[#6f675c] transition hover:text-[#1c1a17]"
                    >
                      {editionCountLabel}
                      {/* A 320px phone gives the date its room back before the two stamps
                          are squeezed: the minutes are the first thing to go. */}
                      {editionMinutes > 0 && (
                        <span className="max-[359px]:hidden">{` · ${editionMinutes} min`}</span>
                      )}
                      <ChevronDown aria-hidden="true" className="ml-0.5 h-3 w-3 shrink-0" />
                    </button>
                  </div>
                )}

                <div role="group" aria-label="Edition controls" className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => generateDigest({ fresh: true })}
                    disabled={loadingDigest}
                    aria-label={loadingDigest ? 'Refreshing the edition' : 'Refresh the edition'}
                    title={loadingDigest ? 'Refreshing the edition' : 'Refresh the edition'}
                    className="masthead-control"
                  >
                    <span className="masthead-stamp">
                      <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loadingDigest ? 'animate-spin' : ''}`} />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    aria-label="Settings"
                    title="Settings"
                    className="masthead-control"
                  >
                    <span className="masthead-stamp">
                      <Sliders aria-hidden="true" className="h-4 w-4" />
                    </span>
                  </button>
                </div>
              </div>

              {/* Pinned, the strip closes with the wordmark's paired rules — the same two
                  lines, at the same inset — so the front page reads as one sheet whether the
                  nameplate is on screen or has scrolled away. Unpinned it draws nothing. */}
              {folioPinned && (
                <div aria-hidden="true" className="mt-1.5 flex flex-col gap-[3px]">
                  <span className="h-[2px] w-full bg-[#1c1a17]/50" />
                  <span className="h-px w-full bg-[#1c1a17]/20" />
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        <header inert={backgroundInert} className="sticky top-0 z-40 w-full safe-header bg-[#f6f1e7]/95 backdrop-blur-md px-4 sm:px-6 pb-2 shrink-0">
          <div className="mx-auto w-full max-w-3xl">
            <h1 className="flex items-baseline justify-center gap-[0.12em] whitespace-nowrap font-serif text-[clamp(1.55rem,7vw,2.25rem)] leading-none">
              <span className="text-[0.42em] font-semibold uppercase tracking-[0.24em] text-[#8a5a24]">The</span>
              <span className="font-semibold uppercase tracking-[0.015em] text-[#1c1a17]">Curator</span>
            </h1>

            <div aria-hidden="true" className="mt-1.5 flex flex-col gap-[3px]">
              <span className="h-[2px] w-full bg-[#1c1a17]/50" />
              <span className="h-px w-full bg-[#1c1a17]/20" />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                aria-pressed={activeTab === 'settings'}
                aria-label="Settings"
                title="Settings"
                className="masthead-control"
              >
                <span className="masthead-stamp">
                  <Sliders aria-hidden="true" className="h-4 w-4" />
                </span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Content Area */}
      <main inert={backgroundInert} className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-32 safe-main overflow-x-clip">
        {/* A write the browser refused: say so plainly, and offer a copy while it is still here */}
        {storageFailure && (
          <div
            role="status"
            className="mb-4 flex flex-wrap items-start gap-3 rounded-2xl border border-[#c9bc9f] bg-[#ece4d1] px-3.5 py-3 text-xs text-[#1c1a17]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="min-w-0 flex-1 leading-relaxed">
              {storageFailure === 'quota'
                ? 'This browser is out of space for Curator, so new saves may not survive a reload.'
                : 'This browser is blocking local storage, so nothing new can be kept after a reload.'}
              {' '}Export a copy to keep your library.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleExportBackup()}
                className="inline-flex min-h-11 items-center rounded-lg border border-[#1c1a17] px-3 font-semibold transition hover:bg-[#1c1a17]/5"
              >
                Export
              </button>
              <button
                type="button"
                onClick={() => setStorageFailure(null)}
                aria-label="Dismiss the storage warning"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#6f675c] transition hover:text-[#1c1a17]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: TODAY */}
        {activeTab === 'today' && (
          <div className="space-y-6 animate-fade-in w-full max-w-full">
            {feedReport && feedReport.failed.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('sources')}
                className="w-full flex items-center gap-2 text-left text-xs text-[#3f3a33] bg-[#ece4d1] border border-[#c9bc9f] rounded-xl px-3 py-2 hover:border-[#1c1a17] transition"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {feedReport.failedCount ?? feedReport.failed.length} of {feedReport.attempted} feeds returned nothing today
                  {' '}({feedReport.failed.slice(0, 3).map(f => f.title).join(', ')}
                  {feedReport.failed.length > 3 ? ', …' : ''}). Tap to review sources.
                </span>
              </button>
            )}

            {digestOffline && todayDigest.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#c9bc9f] bg-[#ece4d1] px-3 py-2 text-xs text-[#1c1a17]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="min-w-0 flex-1">
                  Can’t reach the server, so this is your last edition{digestCuratedAt > 0 ? ` from ${formatCuratedAt(digestCuratedAt)}` : ''}.
                </span>
                <button
                  type="button"
                  onClick={() => generateDigest({ fresh: true })}
                  className="min-h-9 rounded-lg border border-[#1c1a17] px-2.5 font-semibold transition hover:bg-[#1c1a17]/5"
                >
                  Retry
                </button>
              </div>
            )}

            {/* One feed is a real digest, but a thin one. Say so instead of waiting for the
                reader to notice the carousel has a single circle. */}
            {sources.length === 1 && (
              <div className="paper-rule pt-4">
                <div className="flex items-start gap-3">
                  <Rss className="w-5 h-5 text-[#1c1a17] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#1c1a17]">One feed makes a thin edition</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#6f675c]">
                      You are following <span className="text-[#3f3a33]">{sources[0]?.title || 'a single feed'}</span>.
                      Add a few more, or import the feeds you already follow, and the next edition you build is wider.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('sources')}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#1c1a17] px-4 text-xs font-semibold text-[#f6f1e7] transition hover:bg-[#3a352d]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add sources</span>
                      </button>
                      <button
                        type="button"
                        onClick={openImportModal}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#d3c7ae] px-4 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Import OPML</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {loadingDigest && todayDigest.length === 0 ? (
              <div className="py-20 text-center text-[#6f675c] space-y-3">
                <LoaderCircle className="w-6 h-6 animate-spin mx-auto text-[#6f675c]" />
                <p className="text-sm">Synthesizing your reading list...</p>
                {digestSlow && (
                  <div className="mx-auto max-w-xs space-y-2 pt-2">
                    <p className="text-xs leading-relaxed text-[#6f675c]">
                      Still working — the server may be waking up from idle. A cold start can take
                      up to a minute.
                    </p>
                    <button
                      type="button"
                      onClick={() => generateDigest({ fresh: true })}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#d3c7ae] px-4 text-xs font-semibold text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
                    >
                      <span>Start over</span>
                    </button>
                  </div>
                )}
              </div>
            ) : digestError && todayDigest.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <AlertCircle className="w-6 h-6 mx-auto text-[#1c1a17]" />
                <p className="text-sm font-medium text-[#3f3a33]">Couldn’t build today’s edition</p>
                <p className="mx-auto max-w-sm text-xs leading-relaxed text-[#6f675c]">{digestError}</p>
                <button
                  type="button"
                  onClick={() => generateDigest({ fresh: true })}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#1c1a17] px-4 text-sm font-semibold text-[#f6f1e7] transition hover:bg-[#3a352d]"
                >
                  <span>Try again</span>
                </button>
              </div>
            ) : allDigestItemsMuted ? (
              <DigestEmptyState
                mode="muted"
                mutedCount={mutedDigestItems.length}
                onRestoreMuted={restoreAllMutedCards}
                onManageSources={() => setActiveTab('sources')}
              />
            ) : todayDigest.length === 0 ? (
              <DigestEmptyState
                mode="quiet"
                mutedCount={0}
                onRestoreMuted={restoreAllMutedCards}
                onManageSources={() => setActiveTab('sources')}
                onBrowseFeeds={() => setActiveTab('feeds')}
              />
            ) : (
              <div className="space-y-12">
                {/* The lead is set as prose, not as a card: an image bleeding to the column's
                    edge, the largest headline on the page, the standfirst, and then the piece's
                    own opening paragraph. Only one story in an edition gets this size. */}
                {leadStory && (
                  <article className="animate-fade-in">
                    {leadStory.bannerImage && (
                      <div className="-mx-4 mb-6 overflow-hidden bg-[#ece4d1] sm:-mx-6">
                        <img
                          src={leadStory.bannerImage}
                          alt=""
                          className="aspect-[16/9] w-full object-cover"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[10px] font-semibold uppercase">
                      <span className={`tracking-[0.22em] ${leadStory.isOutOfBubble ? 'text-[#8a5a24]' : 'text-[#6f675c]'}`}>
                        {leadStory.isOutOfBubble ? 'Outside your bubble' : displayFolder(leadStory.folder)}
                      </span>
                      <span aria-hidden="true" className="text-[#b9ad97]">·</span>
                      <span className="publication-title tracking-[0.16em]">{leadStory.source}</span>
                    </div>

                    <h2 className="mt-3 font-serif text-[clamp(2rem,7.4vw,2.75rem)] font-semibold leading-[1.02] text-[#1c1a17]">
                      <button
                        type="button"
                        onClick={() => openArticle(leadStory)}
                        className="text-left transition-colors hover:underline hover:underline-offset-4"
                      >
                        {headline(leadStory)}
                      </button>
                    </h2>

                    <p className="mt-3 max-w-[44rem] text-[1.0625rem] leading-[1.55] text-[#3f3a33]">
                      {standfirst(leadStory)}
                    </p>

                    {leadOpening && (
                      <p className="mt-4 max-w-[42rem] text-[0.95rem] leading-[1.75] text-[#6f675c]">
                        {stripMarkdownSyntax(stripMarkdownBlocks(leadOpening))}
                      </p>
                    )}

                    <p className="mt-4 text-[11px] uppercase tracking-[0.14em] text-[#6f675c]">
                      {leadByline.lead}
                      {leadByline.readTime && <span className="hidden sm:inline"> · {leadByline.readTime}</span>}
                      {leadStatus ? `\u00A0· ${leadStatus}` : ''}
                    </p>

                    <div className="mt-3 flex flex-nowrap items-center gap-x-2 border-t border-[#ddd2bc] pt-2 sm:gap-x-4">
                      <button
                        type="button"
                        onClick={() => openArticle(leadStory)}
                        className="inline-flex min-h-11 shrink-0 items-center gap-1 text-xs font-semibold text-[#1c1a17] transition hover:underline hover:underline-offset-4 sm:gap-1.5 sm:text-sm"
                      >
                        Read in Curator <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </button>
                      <a
                        href={webUrlHref(leadStory.url) || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          handleExternalClick(e, leadStory.url);
                          setReadArticleIds(prev => (prev.includes(leadStory.id) ? prev : [...prev, leadStory.id]));
                          showToast('Opening original');
                        }}
                        className="inline-flex min-h-11 shrink-0 items-center gap-1 text-xs font-medium text-[#6f675c] transition hover:text-[#1c1a17] sm:gap-1.5"
                        aria-label={`Read original on ${leadStory.source}`}
                      >
                        Original <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleSave(leadStory)}
                        aria-pressed={leadSaved}
                        className={`inline-flex min-h-11 shrink-0 items-center gap-1 text-xs font-medium transition hover:text-[#1c1a17] sm:gap-1.5 ${
                          leadSaved ? 'text-[#1c1a17]' : 'text-[#6f675c]'
                        }`}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${leadSaved ? 'fill-[#1c1a17]' : ''}`} />
                        {leadSaved ? 'Saved' : 'Save'}
                      </button>
                      <div className="ml-auto flex shrink-0 items-center border-l border-[#ddd2bc] pl-1">
                        <FeedbackActions
                          isMore={leadActions.isVotedMore}
                          isLess={leadActions.isVotedLess}
                          onMore={() => handleMore(leadStory)}
                          onLess={() => handleLess(leadStory)}
                        />
                      </div>
                    </div>
                  </article>
                )}

                {/* The middle: two stories one size down, headed by their publication and set
                    with a standfirst and a byline. Nothing here is boxed either. */}
                {secondReads.length > 0 && (
                  <section aria-label="Second reads" className="space-y-6">
                    {secondReads.map((item) => {
                      const actions = getCardActions(item.id);
                      const isSaved = savedIds.includes(item.id);
                      const byline = bylineLineFor(item);
                      const status = actions.isReadThrough ? 'Read through' : actions.isClicked ? actions.openedLabel : '';
                      return (
                        <article key={item.id} className="border-t border-[#ddd2bc] pt-5">
                          <div className="flex items-baseline justify-between gap-3 text-[10px] font-semibold uppercase">
                            <span className={`tracking-[0.22em] ${item.isOutOfBubble ? 'text-[#8a5a24]' : 'text-[#6f675c]'}`}>
                              {item.isOutOfBubble ? 'Outside your bubble' : displayFolder(item.folder)}
                            </span>
                            <span className="shrink-0 tracking-[0.14em] text-[#6f675c]">
                              {decodeEntities(publishDateLabel(item))}
                            </span>
                          </div>

                          <h3 className="mt-2 font-serif text-[1.4rem] font-semibold leading-[1.15] text-[#1c1a17] sm:text-[1.55rem]">
                            <button
                              type="button"
                              onClick={() => openArticle(item)}
                              className="text-left transition-colors hover:underline hover:underline-offset-4"
                            >
                              {headline(item)}
                            </button>
                          </h3>

                          <p className="mt-1.5 line-clamp-2 max-w-[40rem] text-[0.95rem] leading-[1.55] text-[#6f675c]">
                            {standfirst(item)}
                          </p>

                          <p className="mt-2 text-[11px] uppercase tracking-[0.14em] text-[#6f675c]">
                            {byline.lead}{byline.lead && item.source ? '\u00A0· ' : ''}
                            {item.source && <span className="publication-title">{item.source}</span>}
                            {byline.readTime && <span className="hidden sm:inline"> · {byline.readTime}</span>}
                            {status ? `\u00A0· ${status}` : ''}
                          </p>

                          <div className="mt-1 flex flex-nowrap items-center gap-x-2 sm:gap-x-4">
                            <button
                              type="button"
                              onClick={() => openArticle(item)}
                              className="inline-flex min-h-11 shrink-0 items-center gap-1 text-xs font-semibold text-[#1c1a17] transition hover:underline hover:underline-offset-4"
                            >
                              Read in Curator <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                            <a
                              href={webUrlHref(item.url) || '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => {
                                handleExternalClick(e, item.url);
                                setReadArticleIds(prev => (prev.includes(item.id) ? prev : [...prev, item.id]));
                                showToast('Opening original');
                              }}
                              className="inline-flex min-h-11 shrink-0 items-center gap-1 text-xs text-[#6f675c] transition hover:text-[#1c1a17]"
                              aria-label={`Read original on ${item.source}`}
                            >
                              Original <ExternalLink className="h-3 w-3" />
                            </a>
                            <button
                              type="button"
                              onClick={() => handleSave(item)}
                              aria-pressed={isSaved}
                              className={`inline-flex min-h-11 shrink-0 items-center gap-1 text-xs transition hover:text-[#1c1a17] ${
                                isSaved ? 'text-[#1c1a17]' : 'text-[#6f675c]'
                              }`}
                            >
                              <Bookmark className={`h-3 w-3 ${isSaved ? 'fill-[#1c1a17]' : ''}`} />
                              {isSaved ? 'Saved' : 'Save'}
                            </button>
                            <div className="ml-auto flex shrink-0 items-center border-l border-[#ddd2bc] pl-1">
                              <FeedbackActions
                                isMore={actions.isVotedMore}
                                isLess={actions.isVotedLess}
                                onMore={() => handleMore(item)}
                                onLess={() => handleLess(item)}
                              />
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </section>
                )}

                {/* The one deliberate interruption: every out-of-bubble pick gathered into a
                    single inset panel, narrower than the column and tinted a shade off the paper,
                    held between two hairlines. It is set where the editor placed it — at the
                    turn from the front page's run into its index — never appended after the
                    edition. One label, in the edition's serif small caps, says once what the
                    amber flag used to repeat on every row. */}
                {(stretchAsideStories.length > 0 || setAsideStretchStories.length > 0) && (
                  <aside
                    aria-labelledby="deliberate-stretch"
                    className="animate-fade-in ml-3 max-w-[30rem] border-y border-[#c9bc9f] bg-[#ede4d2] px-5 py-5 sm:ml-12 sm:px-6"
                  >
                    <h3
                      id="deliberate-stretch"
                      className="font-serif text-[11px] font-semibold uppercase leading-none tracking-[0.28em] text-[#8a5a24]"
                    >
                      Deliberate stretch
                    </h3>
                    <p className="mt-2 font-serif text-[0.85rem] italic leading-snug text-[#6f675c]">
                      Chosen from outside your usual reading.
                    </p>

                    <ul className="mt-4 space-y-4">
                      {stretchAsideStories.map((item) => {
                        const actions = getCardActions(item.id);
                        const isSaved = savedIds.includes(item.id);
                        return (
                          <li key={item.id}>
                            <h4 className="font-serif text-[1.1rem] font-semibold leading-snug text-[#1c1a17]">
                              <button
                                type="button"
                                onClick={() => openArticle(item)}
                                className="text-left transition-colors hover:underline hover:underline-offset-4"
                              >
                                {headline(item)}
                              </button>
                            </h4>

                            <p className="mt-1 line-clamp-1 text-[0.875rem] leading-[1.55] text-[#6f675c]">
                              <span className="publication-title">{item.source}</span>
                              {' · '}
                              {standfirst(item)}
                            </p>

                            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                              <button
                                type="button"
                                onClick={() => openArticle(item)}
                                className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-[#1c1a17] transition hover:underline hover:underline-offset-4"
                              >
                                Read <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSave(item)}
                                aria-pressed={isSaved}
                                className={`inline-flex min-h-11 items-center gap-1 text-xs transition ${
                                  isSaved ? 'text-[#1c1a17]' : 'text-[#6f675c] hover:text-[#1c1a17]'
                                }`}
                              >
                                <Bookmark className={`h-3 w-3 ${isSaved ? 'fill-[#1c1a17]' : ''}`} />
                                {isSaved ? 'Saved' : 'Save'}
                              </button>
                              <div className="ml-auto">
                                <FeedbackActions
                                  isMore={actions.isVotedMore}
                                  isLess={actions.isVotedLess}
                                  onMore={() => handleMore(item)}
                                  onLess={() => handleLess(item)}
                                />
                              </div>
                            </div>
                          </li>
                        );
                      })}

                      {setAsideStretchStories.map((item) => (
                        <li key={item.id} className="flex items-center justify-between gap-3 border-t border-[#d8cdb4] pt-3">
                          <span className="min-w-0 truncate text-xs text-[#6f675c]">
                            Set aside · {item.title}
                          </span>
                          <span className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => undoHandleLess(item.id)}
                              className="inline-flex min-h-9 items-center gap-1 px-1 text-[11px] font-semibold text-[#1c1a17] transition hover:underline hover:underline-offset-4"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Undo
                            </button>
                            <button
                              type="button"
                              onClick={() => permanentlyDismissMuted(item.id)}
                              aria-label="Remove this story from today"
                              className="inline-flex min-h-9 min-w-9 items-center justify-center text-[#6f675c] transition hover:text-[#3f3a33]"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </aside>
                )}

                {/* The tail: everything else as a ruled index — headline, one line of summary,
                    publication and time. No images, no boxes, no second column of buttons. */}
                {(indexStories.length > 0 || setAsideStories.length > 0) && (
                  <section aria-labelledby="also-in-edition">
                    <div aria-hidden="true" className="flex flex-col gap-[3px]">
                      <span className="h-[2px] w-full bg-[#1c1a17]/50" />
                      <span className="h-px w-full bg-[#1c1a17]/20" />
                    </div>
                    <h3 id="also-in-edition" className="mt-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-[#6f675c]">
                      Also in this edition
                    </h3>

                    <ul className="mt-2 border-t border-[#ddd2bc]">
                      {indexStories.map((item) => (
                        <li key={item.id} className="flex items-start gap-2 border-b border-[#ddd2bc] py-3">
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => openArticle(item)}
                              className="block w-full text-left font-serif text-[0.95rem] font-medium leading-snug text-[#1c1a17] transition-colors hover:underline hover:underline-offset-4 sm:text-base"
                            >
                              {headline(item)}
                            </button>
                            <p className="mt-1 truncate text-xs leading-relaxed text-[#6f675c]">{standfirst(item)}</p>
                            <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6f675c]">
                              <span className="publication-title">{item.source}</span>
                              {[decodeEntities(publishDateLabel(item)), decodeEntities(item.readTime || '')].filter(Boolean).length > 0 && (
                                <span>· {[decodeEntities(publishDateLabel(item)), decodeEntities(item.readTime || '')].filter(Boolean).join(' · ')}</span>
                              )}
                              {item.isOutOfBubble && (
                                <span className="whitespace-nowrap font-bold text-[#8a5a24]">Outside your bubble</span>
                              )}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSave(item)}
                            aria-pressed={savedIds.includes(item.id)}
                            aria-label={savedIds.includes(item.id) ? `Remove "${item.title}" from saved` : `Save "${item.title}" for later`}
                            className={`inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center transition ${
                              savedIds.includes(item.id) ? 'text-[#1c1a17]' : 'text-[#8a8175] hover:text-[#1c1a17]'
                            }`}
                          >
                            <Bookmark className={`h-3.5 w-3.5 ${savedIds.includes(item.id) ? 'fill-[#1c1a17]' : ''}`} />
                          </button>
                        </li>
                      ))}

                      {/* A set-aside story keeps a row so Undo stays where the story was. */}
                      {setAsideStories.map((item) => (
                        <li key={item.id} className="flex items-center justify-between gap-3 border-b border-[#ddd2bc] py-2">
                          <span className="min-w-0 truncate text-xs text-[#6f675c]">
                            Set aside · {item.title}
                          </span>
                          <span className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => undoHandleLess(item.id)}
                              className="inline-flex min-h-9 items-center gap-1 px-1 text-[11px] font-semibold text-[#1c1a17] transition hover:underline hover:underline-offset-4"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Undo
                            </button>
                            <button
                              type="button"
                              onClick={() => permanentlyDismissMuted(item.id)}
                              aria-label="Remove this story from today"
                              className="inline-flex min-h-9 min-w-9 items-center justify-center text-[#6f675c] transition hover:text-[#3f3a33]"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {/* The full stop. A printed edition ends with a rule and a sentence, not a
                    card: what you just read, when the next one comes, and — beneath it — the
                    mornings this browser kept, set as dated rows. Nothing is scheduled, so the
                    copy must not imply a 7am delivery. */}
                <footer>
                  <div aria-hidden="true" className="relative h-[3px] w-full">
                    <span className="absolute inset-x-0 top-0 h-px bg-[#1c1a17]/25" />
                    <span className="absolute left-0 top-0 h-[3px] w-12 bg-[#1c1a17]" />
                  </div>

                  <p role="status" className="mt-5 text-sm leading-relaxed text-[#3f3a33]">
                    {allDigestItemsActioned
                      ? `You have opened, saved or set aside every one of the ${editionItems.length} stories in this edition.`
                      : `${editionItems.length} ${editionItems.length === 1 ? 'story' : 'stories'}${editionMinutes > 0 ? `, ${editionMinutes} minutes` : ''} — that is the edition.`}
                  </p>
                  {thinDayNote && (
                    <p className="mt-1.5 text-xs leading-relaxed text-[#6f675c]">{thinDayNote}</p>
                  )}
                  <p className="mt-1.5 text-xs leading-relaxed text-[#6f675c]">
                    There is no delivery time: the next edition is built the next time you open Curator.
                  </p>

                  {/* The one action a finished edition needs, in the place a reader reaches after
                      the last story — the masthead's Refresh is far above by then. It offers the
                      same thing whether or not every card has been dealt with. */}
                  <button
                    type="button"
                    onClick={searchAnotherRound}
                    disabled={startingFreshRound}
                    className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-[#1c1a17] transition hover:underline hover:underline-offset-4 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${startingFreshRound ? 'animate-spin' : ''}`} />
                    <span>{startingFreshRound ? 'Searching…' : 'Build a new edition'}</span>
                  </button>

                  {earlierEditions.length > 0 && (
                    <section aria-labelledby="earlier-editions" className="mt-8">
                      <h3
                        id="earlier-editions"
                        className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[#6f675c]"
                      >
                        Earlier editions
                      </h3>
                      <ul className="mt-1.5 border-t border-[#ddd2bc]">
                        {earlierEditions.map(edition => {
                          const open = openEditionAt === edition.curatedAt;
                          const minutes = editionMinutesFor(edition.items);
                          return (
                            <li key={edition.curatedAt} className="border-b border-[#ddd2bc]">
                              <button
                                type="button"
                                onClick={() => setOpenEditionAt(open ? null : edition.curatedAt)}
                                aria-expanded={open}
                                className="flex min-h-11 w-full items-baseline justify-between gap-3 py-2 text-left text-sm text-[#3f3a33] transition hover:text-[#1c1a17]"
                              >
                                <span className="min-w-0 truncate">{editionDayLabel(edition.curatedAt)}</span>
                                <span className="flex shrink-0 items-baseline gap-2 text-[11px] tabular-nums text-[#6f675c]">
                                  {edition.items.length} {edition.items.length === 1 ? 'story' : 'stories'}
                                  {minutes > 0 ? ` · ${minutes} min` : ''}
                                  <ChevronDown className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} />
                                </span>
                              </button>
                              {open && (
                                <ul className="space-y-1 pb-3">
                                  {edition.items.map(item => (
                                    <li key={`${edition.curatedAt}-${item.id}`}>
                                      <button
                                        type="button"
                                        onClick={() => openArticle({
                                          ...item,
                                          folder: item.folder || 'General',
                                          readTime: item.readTime || '',
                                          why: '',
                                          summary: item.summary || '',
                                          url: item.url || '',
                                          fullText: '',
                                          isOutOfBubble: Boolean(item.isOutOfBubble),
                                        })}
                                        className="flex min-h-9 w-full items-baseline gap-2 rounded-lg px-1 text-left text-xs text-[#3f3a33] transition hover:text-[#1c1a17]"
                                      >
                                        <span className="min-w-0 flex-1 truncate">{item.title}</span>
                                        <span className="publication-title shrink-0">{item.source}</span>
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  )}
                </footer>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SAVED */}
        {activeTab === 'saved' && (
          <div className="-mt-6 sm:-mt-8 space-y-6 animate-fade-in">
            <div className="paper-rule-bottom pb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#6f675c]">Re-reading queue</p>
                <h2 className="mt-1 font-serif text-[1.6rem] font-semibold leading-tight text-[#1c1a17]">Saved</h2>
                <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-[#6f675c]">{savedDigestItems.length} {savedDigestItems.length === 1 ? 'story' : 'stories'} kept</p>
              </div>
              {/* A piece saved before the cleaner kept links reads without its citations until it
                  is refetched. This does that in one pass, for the pieces you never reopen, and
                  the button becomes the way to stop it while it runs. */}
              {linkRefreshProgress ? (
                <button
                  type="button"
                  onClick={stopSavedQueueLinks}
                  aria-label="Stop refreshing saved pieces"
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-[#ddd2bc] px-3 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              ) : staleSavedCount > 0 ? (
                <button
                  type="button"
                  onClick={refreshSavedQueueLinks}
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-[#ddd2bc] px-3 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
                  title="Read these saved pieces again so their links, pictures and headings come back"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh full text ({staleSavedCount})</span>
                </button>
              ) : null}
            </div>

            {savedDigestItems.length > 0 && (
              <div className="relative">
                <Search className="w-4 h-4 text-[#6f675c] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={savedQuery}
                  onChange={e => setSavedQuery(e.target.value)}
                  placeholder="Search your saved reading"
                  aria-label="Search saved stories by title, writer, publication, folder or summary"
                  className="w-full rounded-xl bg-[#f6f1e7] border border-[#ddd2bc] pl-10 pr-3 py-3 text-sm text-[#1c1a17] placeholder:text-[#837b6d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus:border-[#8a5a24]"
                />
              </div>
            )}

            {linkRefreshProgress && (
              <div>
                <div className="flex items-center justify-between text-xs text-[#6f675c]">
                  <span aria-live="polite">
                    Refreshing full text · {linkRefreshProgress.done} of {linkRefreshProgress.total}
                  </span>
                  <span className="tabular-nums text-[#6f675c]">{linkRefreshPercent}%</span>
                </div>
                <div
                  className="mt-2 h-1 overflow-hidden rounded-full bg-[#d8cdb4]"
                  role="progressbar"
                  aria-label="Refreshing full text for saved pieces"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={linkRefreshPercent}
                >
                  <div
                    className="h-full rounded-full bg-[#1c1a17] transition-all duration-300"
                    style={{ width: `${linkRefreshPercent}%` }}
                  />
                </div>
              </div>
            )}

            {savedDigestItems.length === 0 ? (
              <div className="space-y-2 paper-rule py-16 text-center">
                <Bookmark className="w-8 h-8 mx-auto text-[#b9ad97] mb-2" />
                <p className="font-serif text-lg font-semibold text-[#1c1a17]">No saved stories yet</p>
                <p className="text-xs leading-relaxed text-[#6f675c]">Tap the bookmark icon on any digest item to save it here.</p>
              </div>
            ) : savedVisibleItems.length === 0 ? (
              <div className="space-y-2 paper-rule py-14 text-center">
                <Search className="w-7 h-7 mx-auto text-[#b9ad97] mb-1" />
                <p className="font-serif text-lg font-semibold text-[#1c1a17]">No saved stories match “{savedQuery.trim()}”.</p>
                <button
                  type="button"
                  onClick={() => setSavedQuery('')}
                  className="text-xs font-semibold text-[#1c1a17] underline"
                >
                  Clear the search
                </button>
              </div>
            ) : (
              <div className="space-y-8 paper-stream">
                {savedVisibleItems.map((item) => renderStoryEntry(item, true))}
                {savedVisibleItems.length > 0 && (
                  <footer className="pt-2">
                    <div aria-hidden="true" className="h-px w-full bg-[#1c1a17]/15" />
                    <p className="pt-3 text-center text-[10px] font-semibold uppercase tracking-[0.24em] text-[#6f675c]">
                      End of your saved queue · {savedVisibleItems.length} {savedVisibleItems.length === 1 ? 'story' : 'stories'}
                    </p>
                  </footer>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: SOURCES */}
        {/* The setup wizard and the Add Source / OPML overlays are portalled at the top level,
            so opening one of them never mounts this page underneath. */}
        {activeTab === 'sources' && (
          <div className="-mt-6 sm:-mt-8 space-y-8 animate-fade-in">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#6f675c]">Subscriptions</p>
                <h2 className="mt-1 font-serif text-[1.6rem] font-semibold leading-tight text-[#1c1a17]">Sources</h2>
                <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-[#6f675c]">
                  {sources.length} {sources.length === 1 ? 'source' : 'sources'} · {Object.keys(sourcesByFolder).length} {Object.keys(sourcesByFolder).length === 1 ? 'folder' : 'folders'}
                </p>
              </div>
              {/* The rule closes the heading, and the actions follow it: Saved and Settings
                  rule off their heading alone, so all four pages break at the same height
                  rather than the pair falling below a row of buttons on two of them. */}
              <div aria-hidden="true" className="paper-rule w-full" />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={openAddSourceModal}
                  className="px-3 py-1.5 text-xs rounded-xl bg-[#1c1a17] text-[#f6f1e7] font-semibold hover:bg-[#3a352d] transition flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Source</span>
                </button>
                <button
                  onClick={openImportModal}
                  title="Add many sources at once from an OPML export file"
                  className="px-3 py-1.5 text-xs font-medium rounded-xl bg-[#ece4d1] border border-[#ddd2bc] text-[#6f675c] hover:text-[#3f3a33] transition flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import OPML</span>
                </button>
              </div>
            </div>

            {/* Failures get their own list: a feed that stopped answering is not a source to
                browse, and its error would otherwise sit buried inside a folder of working ones. */}
            {failedSources.length > 0 && (
              <section className="w-full max-w-full space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#1c1a17] flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-[#1c1a17] shrink-0" />
                      <span>Failed feeds ({failedSources.length})</span>
                    </h3>
                    <p className="text-xs text-[#6f675c] mt-0.5">
                      Left out of your digest until they answer again.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {deadFailedSources.length > 0 && !pendingDeadDelete && !sourceSearch.trim() && (
                      <button
                        type="button"
                        onClick={() => setPendingDeadDelete(true)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#c9bc9f] bg-[#ece4d1] px-3 text-xs font-semibold text-[#1c1a17] transition hover:bg-[#1c1a17]/10"
                        title="Remove every feed that looks closed or inactive"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete {deadFailedSources.length} dead {deadFailedSources.length === 1 ? 'feed' : 'feeds'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRefreshAllFeeds()}
                      disabled={refreshingAllFeeds}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#c9bc9f] bg-[#ece4d1] px-3 text-xs font-semibold text-[#1c1a17] transition hover:bg-[#1c1a17]/10 disabled:opacity-50"
                      title="Re-read every feed, and clear the ones that answer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${refreshingAllFeeds ? 'animate-spin' : ''}`} />
                      <span>{refreshingAllFeeds ? 'Refreshing…' : 'Refresh all'}</span>
                    </button>
                  </div>
                </div>

                {pendingDeadDelete && deadFailedSources.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#c9bc9f] bg-[#ece4d1] p-2.5">
                    <span className="text-xs text-[#1c1a17]">
                      Remove {deadFailedSources.length} {deadFailedSources.length === 1 ? 'feed that looks' : 'feeds that look'} closed or inactive?
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={deleteDeadSources}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-[#1c1a17] px-2.5 text-xs font-semibold text-[#f6f1e7] transition hover:bg-[#3a352d]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove {deadFailedSources.length}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeadDelete(false)}
                        className="inline-flex min-h-8 items-center rounded-lg border border-[#d3c7ae] px-2.5 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <ul className="space-y-2">
                  {failedSources.map(src => {
                    const failure = explainFeedFailure(src.failingReason);
                    const avatarUrl = getSourceAvatar(src.feedUrl);
                    const confirming = pendingDeleteId === src.id;
                    const trying = refreshingSourceId === src.id;
                    return (
                      <li key={src.id} className="space-y-2 border-t border-[#ddd2bc] pt-3">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <SourceFeedLink
                              onOpen={() => handleOpenFeedStream(src.title, src.id, 'sources')}
                              title={src.title}
                              feedUrl={src.feedUrl}
                              address={formatFeedUrlForDisplay(src.feedUrl)}
                              avatarUrl={avatarUrl}
                              onAvatarLoad={markTinyIcon}
                            />
                            <span className="block text-xs text-[#6f675c] mt-1">
                              {src.lastSyncedAt
                                ? `Last delivered stories ${formatLastDelivery(src.lastSyncedAt)}`
                                : 'Has not delivered any stories yet'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleRefreshSource(src)}
                              disabled={trying}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#ddd2bc] px-2.5 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17] disabled:opacity-50"
                              title="Try this feed again"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${trying ? 'animate-spin text-[#1c1a17]' : ''}`} />
                              <span>{trying ? 'Trying…' : 'Try again'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSource(src.id)}
                              className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition ${
                                confirming
                                  ? 'border-[#1c1a17] bg-[#ece4d1] text-[#1c1a17]'
                                  : 'border-[#c9bc9f] text-[#1c1a17] hover:bg-[#1c1a17]/10'
                              }`}
                              aria-label={confirming ? `Tap again to delete ${src.title} permanently` : `Delete ${src.title} permanently`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{confirming ? 'Tap again to delete' : failure.likelyDead ? 'Delete permanently' : 'Remove feed'}</span>
                            </button>
                          </div>
                        </div>
                        <p className="text-xs leading-relaxed text-[#3f3a33]">{failure.summary}</p>
                        <p className={`text-[11px] leading-relaxed ${failure.likelyDead ? 'text-[#1c1a17]' : 'text-[#6f675c]'}`}>
                          {failure.likelyDead ? `This looks closed or inactive. ${failure.suggestion}` : failure.suggestion}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {/* Google Search & RSS Investigation Tool */}
            {/* The heading above already carries the pair, so the first block under it takes
                no rule of its own; this section takes the pair only when the failed list
                separates it from that heading. Directly under the heading it is pulled up
                instead, so the search sits close to the rule it belongs to. */}
            <section className={`space-y-4 pt-5 ${failedSources.length > 0 ? 'paper-rule' : '-mt-6'}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#3f3a33] flex items-center gap-2">
                    <Search className="w-4 h-4 text-[#1c1a17]" />
                    <span>Discover new sources</span>
                  </h3>
                  <p className="text-xs text-[#6f675c] mt-0.5">
Search for writers, publications, or topics. Curator checks whether each result has a feed you can follow.
                  </p>
                </div>
                {hasSearchedSources && (
                  <button
                    type="button"
                    onClick={clearDiscoverSearch}
                    className="inline-flex min-h-11 shrink-0 items-center px-2 -mr-2 text-xs text-[#6f675c] hover:text-[#3f3a33]"
                  >
                    Clear
                  </button>
                )}
              </div>

              <form onSubmit={handleDiscoverSources} className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#6f675c] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={discoverQuery}
                    onChange={e => setDiscoverQuery(e.target.value)}
                    placeholder="Search writers, publications, or topics"
                    aria-label="Search writers, publications, or topics"
                    className="w-full rounded-xl bg-[#f6f1e7] border border-[#ddd2bc] pl-10 pr-10 py-2.5 text-xs text-[#1c1a17] placeholder:text-[#a39a8c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7] focus:border-[#8a5a24]"
                  />
                  {discoverQuery && (
                    <button
                      type="button"
                      onClick={() => setDiscoverQuery('')}
                      aria-label="Clear source search terms"
                      className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex min-h-8 min-w-8 items-center justify-center rounded-lg text-[#6f675c] hover:text-[#1c1a17]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  type={isDiscovering ? 'button' : 'submit'}
                  onClick={isDiscovering ? stopDiscoverSources : undefined}
                  disabled={!isDiscovering && !discoverQuery.trim()}
                  aria-label={isDiscovering ? 'Stop source discovery search' : undefined}
                  className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-[#1c1a17] text-[#f6f1e7] hover:bg-[#3a352d] transition disabled:opacity-50 whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5"
                >
                  {isDiscovering ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Stop search</span>
                    </>
                  ) : (
                    <>
                      <Globe className="w-3.5 h-3.5" />
                      <span>Find sources</span>
                    </>
                  )}
                </button>
              </form>

              {discoverError && (
                <div className="p-3 rounded-xl bg-[#ece4d1] border border-[#c9bc9f] text-[#1c1a17] text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#1c1a17]" />
                  <span>{discoverError}</span>
                </div>
              )}

              {hasSearchedSources && !isDiscovering && !discoverError && discoverResults.length === 0 && (
                <p className="text-xs text-[#6f675c] py-2">
                  {discoverAllInLibrary
                    ? 'Everything Curator matched for those terms is already in your library. Try a different subject.'
                    : discoverAiAssisted === false
                      ? 'Nothing in Curator’s built-in directory matches those terms. Add a Gemini API key in Settings, or an Apify token on the server, to search the wider web.'
                      : 'No matching publications found for those search terms. Try broader keywords.'}
                </p>
              )}

              {discoverAiAssisted === false && discoverResults.length > 0 && (
                <p className="text-xs text-[#6f675c] pb-1">
                  Matched from Curator’s built-in directory. Add a Gemini API key in Settings, or an Apify token on the server, to search the wider web.
                </p>
              )}

              {discoverResults.length > 0 && (
                <div className="space-y-3 pt-1">
                  {discoverResults.map((item, idx) => {
                    const isAdded =
                      !!item.feedUrl &&
                      sources.some(s => s.feedUrl.trim().toLowerCase() === item.feedUrl!.trim().toLowerCase());

                    return (
                      <div
                        key={`${item.siteUrl}-${idx}`}
                        className="space-y-2.5 border-b border-[#ddd2bc] pb-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-[#1c1a17]">{headline(item)}</span>
                              <span className="text-xs text-[#6f675c]">· {item.folder}</span>
                            </div>
                            <a
                              href={webUrlHref(item.siteUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={event => handleExternalClick(event, item.siteUrl)}
                              className="text-xs text-[#6f675c] hover:text-[#1c1a17] transition inline-flex items-center gap-1 mt-0.5 break-all"
                            >
                              <span>{item.siteUrl}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          </div>

                          {item.feedUrl && (item.rssStatus === 'native' || item.rssStatus === 'generatable') ? (
                            <button
                              type="button"
                              disabled={isAdded}
                              onClick={() => handleAddDiscoveredSource(item)}
                              className={`px-3 py-1.5 text-xs font-medium rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                                isAdded
                                  ? 'bg-transparent border border-[#1c1a17] text-[#1c1a17] font-semibold'
                                  : item.rssStatus === 'generatable'
                                    ? 'bg-transparent border border-[#1c1a17] text-[#1c1a17] hover:bg-[#1c1a17]/5'
                                    : 'bg-[#1c1a17] text-[#f6f1e7] font-semibold hover:bg-[#3a352d]'
                              }`}
                            >
                              {isAdded ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Added</span>
                                </>
                              ) : item.rssStatus === 'generatable' ? (
                                <>
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Generate &amp; Add RSS</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add Feed</span>
                                </>
                              )}
                            </button>
                          ) : (
                            <span className="text-xs text-[#1c1a17] font-medium shrink-0">
                              RSS unavailable
                            </span>
                          )}
                        </div>

                        {item.summary && (
                          <p className="text-xs text-[#3f3a33]">{standfirst(item)}</p>
                        )}

                        <div className="text-xs pt-1 border-t border-[#ddd2bc] space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-medium ${
                                item.rssStatus === 'native'
                                  ? 'text-[#1c1a17]'
                                  : item.rssStatus === 'generatable'
                                    ? 'text-[#1c1a17]'
                                    : 'text-[#1c1a17]'
                              }`}
                            >
                              {item.feedFormat ? item.feedFormat : 'No feed'}
                            </span>
                            <span aria-hidden="true" className="text-[#6f675c]">·</span>
                            <span className="text-[#6f675c]">{item.investigationNote}</span>
                          </div>

                          {item.feedUrl && (
                            <div className="text-xs text-[#6f675c] font-mono truncate">
                              Feed:{' '}
                              <a
                                href={webUrlHref(item.feedUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={event => handleExternalClick(event, item.feedUrl ?? undefined)}
                                title={`${item.feedUrl} (opens in a new window)`}
                                className="text-[#6f675c] underline-offset-2 transition hover:text-[#1c1a17] hover:underline"
                              >
                                {item.feedUrl}
                              </a>
                            </div>
                          )}

                          {item.sampleTitles && item.sampleTitles.length > 0 && (
                            <div className="text-xs text-[#6f675c] pt-1">
                              Recent items: {item.sampleTitles.join(' · ')}
                              </div>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {discoverGroundingLinks.length > 0 && (
                    <div className="pt-2 border-t border-[#ddd2bc] text-xs text-[#6f675c] space-y-1">
                      <span className="block font-medium text-[#3f3a33]">Google Search sources</span>
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        {discoverGroundingLinks.map((link, idx) => (
                          <a
                            key={`${link.uri}-${idx}`}
                            href={webUrlHref(link.uri)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={event => handleExternalClick(event, link.uri)}
                            className="text-[#6f675c] hover:text-[#1c1a17] underline truncate max-w-[240px]"
                          >
                            {link.title || link.uri}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            <div className="relative">
              <Search className="w-4 h-4 text-[#6f675c] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={sourceSearch}
                onChange={e => setSourceSearch(e.target.value)}
                placeholder="Search your sources"
                aria-label="Search sources by name, feed URL, folder, or category"
                className="w-full rounded-xl bg-[#f6f1e7] border border-[#ddd2bc] pl-10 pr-3 py-3 text-sm text-[#1c1a17] placeholder:text-[#a39a8c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7] focus:border-[#8a5a24]"
              />
            </div>

            <div className="space-y-6">
              {(() => {
                // One page of rows at a time: a 85-source library built every row at once and made
                // a 14,000-point document. The folder heading still counts the whole folder.
                const sortedFolders = Object.entries(filteredSourcesByFolder).sort(([a], [b]) => a.localeCompare(b));
                const folderTotals: Record<string, number> = {};
                sortedFolders.forEach(([folder, rows]) => { folderTotals[folder] = rows.length; });
                let remaining = sourceVisibleCount;
                const shown: Array<[string, SourceItem[]]> = [];
                for (const [folder, folderSources] of sortedFolders) {
                  if (remaining <= 0) break;
                  const take = folderSources.slice(0, remaining);
                  remaining -= take.length;
                  if (take.length > 0) shown.push([folder, take]);
                }
                const total = sortedFolders.reduce((n, [, rows]) => n + rows.length, 0);
                const shownCount = shown.reduce((n, [, rows]) => n + rows.length, 0);
                return (
                  <>
                    {shown.map(([folder, folderSources]) => (
                <div key={folder} className="space-y-3">
                  <h3 className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#6f675c] border-b border-[#ddd2bc] pb-2">
                    {folder} ({folderTotals[folder] ?? folderSources.length})
                  </h3>
                  {folderSources.map((src) => {
                    const avatarUrl = getSourceAvatar(src.feedUrl);
                    const isRefreshing = refreshingSourceId === src.id;
                    const descriptionOpen = expandedSourceDescriptionIds.includes(src.id);
                    const categoryLabels = normalizeCategoryLabels(src.categories, src.folder);
                    return (
                      <div key={src.id} className="border-b border-[#ddd2bc] py-3">
                        <div className="flex items-start justify-between gap-2 sm:gap-3">
                          <SourceFeedLink
                            onOpen={() => handleOpenFeedStream(src.title, src.id, 'sources')}
                            title={src.title}
                            feedUrl={src.feedUrl}
                            address={formatFeedUrlForDisplay(src.feedUrl)}
                            avatarUrl={avatarUrl}
                            onAvatarLoad={markTinyIcon}
                            className="flex-1"
                          />

                        <div className="flex items-center gap-1 shrink-0">
                          {src.paused && (
                            <button
                              type="button"
                              onClick={() => handleResumeSource(src.id)}
                              className="inline-flex min-h-10 items-center rounded-lg border border-[#c9bc9f] px-2.5 text-xs font-medium text-[#1c1a17] transition hover:bg-[#1c1a17]/10"
                              title={src.pausedReason || 'This feed was paused after repeated failures'}
                            >
                              Resume
                            </button>
                          )}
                          <button 
                            type="button"
                            onClick={() => handleRefreshSource(src)}
                            disabled={isRefreshing}
                            className="p-2 min-w-10 min-h-10 flex items-center justify-center text-[#6f675c] hover:text-[#1c1a17] transition"
                            title="Force refresh this feed"
                            aria-label="Force refresh this feed"
                          >
                            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[#1c1a17]' : ''}`} />
                          </button>
                          {pendingDeleteId === src.id && (
                            <span className="self-center pl-1 text-xs font-medium text-[#1c1a17]">Tap again to remove</span>
                          )}
                          <button 
                            type="button"
                            onClick={() => handleDeleteSource(src.id)}
                            className={`p-2 min-w-10 min-h-10 flex items-center justify-center rounded-xl border transition ${
                              pendingDeleteId === src.id
                                ? 'bg-[#ece4d1] border-[#1c1a17] text-[#1c1a17]'
                                : 'border-transparent text-[#6f675c] hover:text-[#1c1a17]'
                            }`}
                            title={pendingDeleteId === src.id ? 'Tap again to confirm removal' : 'Remove source'}
                            aria-label={pendingDeleteId === src.id ? 'Tap again to confirm removal' : 'Remove source'}
                          >
                            {pendingDeleteId === src.id ? <TriangleAlert className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
                          </button>
                        </div>
                        </div>

                        <div className="mt-1.5 pl-[46px]">
                          {src.description?.trim() ? (
                            <SourceDescription
                              description={src.description}
                              sourceTitle={src.title}
                              expanded={descriptionOpen}
                              onToggle={() => setExpandedSourceDescriptionIds(prev =>
                                prev.includes(src.id) ? prev.filter(id => id !== src.id) : [...prev, src.id]
                              )}
                            />
                          ) : (
                            <p className="text-xs text-[#8a8175]">
                              {src.descriptionFetchFailed ? (
                                <>
                                  <span className="text-[#1c1a17]">Could not load this site description.</span>{' '}
                                  <button
                                    type="button"
                                    onClick={() => retrySourceDescription(src.id)}
                                    className="font-medium text-[#1c1a17] underline underline-offset-2 transition hover:text-[#1c1a17]"
                                  >
                                    Try again
                                  </button>
                                </>
                              ) : src.descriptionCheckedAt
                                ? 'This site has not provided a description.'
                                : 'Loading site description…'}
                            </p>
                          )}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 pl-[46px] text-[11px] text-[#6f675c]">
                          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${src.lastSyncedAt ? 'bg-[#1c1a17]' : 'bg-[#a39a8c]'}`} />
                          <span>
                            {src.lastSyncedAt ? formatSyncTime(src.lastSyncedAt) : 'Not synced yet'}
                          </span>
                          {categoryLabels.map(category => (
                            <span key={category} className="flex items-center gap-x-1.5">
                              <span className="text-[#b9ad97]">·</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setCategoryDraft('');
                                  setCategoryEditorSourceId(src.id);
                                }}
                                title={`Edit categories for ${src.title}`}
                                className="text-[#6f675c] hover:text-[#1c1a17] transition"
                              >
                                {category}
                              </button>
                            </span>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              setCategoryDraft('');
                              setCategoryEditorSourceId(categoryEditorSourceId === src.id ? null : src.id);
                            }}
                            aria-expanded={categoryEditorSourceId === src.id}
                            aria-label={`Edit categories for ${src.title}`}
                            title="Edit categories"
                            className={`inline-flex items-center gap-1 transition ${
                              categoryEditorSourceId === src.id ? 'text-[#1c1a17]' : 'text-[#8a8175] hover:text-[#1c1a17]'
                            }`}
                          >
                            <Sliders className="h-3 w-3 shrink-0" />
                            {categoryLabels.length === 0 && <span>Categories</span>}
                          </button>
                        </div>
                        {categoryEditorSourceId === src.id && (
                          <div className="space-y-3 border-t border-[#ddd2bc] pt-3 pl-[46px] pb-1">
                              <div className="space-y-0.5">
                                <p className="text-xs font-medium text-[#3f3a33]">Categories</p>
                                <p className="text-xs text-[#6f675c] leading-relaxed">{TAXONOMY_NOTE}</p>
                              </div>
                              <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto overscroll-contain py-0.5">
                                {sourceCategories.map(category => {
                                  const isSelected = normalizeCategoryLabels(src.categories, src.folder)
                                    .some(value => value.toLowerCase() === category.toLowerCase());
                                  return (
                                    <button
                                      key={category}
                                      type="button"
                                      onClick={() => toggleSourceCategory(src.id, category)}
                                      aria-pressed={isSelected}
                                      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-2 text-xs leading-tight text-left transition ${
                                        isSelected
                                          ? 'border-[#1c1a17] bg-[#1c1a17]/10 text-[#1c1a17] font-semibold'
                                          : 'border-[#ddd2bc] bg-[#ece4d1] text-[#3f3a33] hover:border-[#d3c7ae]'
                                      }`}
                                    >
                                      {isSelected && <Check className="w-3 h-3 shrink-0" />}
                                      <span className="min-w-0 break-words">{category}</span>
                                    </button>
                                  );
                                })}
                              </div>
                              <form
                                className="flex gap-2"
                                onSubmit={e => {
                                  e.preventDefault();
                                  addSourceCategory(src);
                                }}
                              >
                                <input
                                  type="text"
                                  maxLength={40}
                                  value={categoryDraft}
                                  onChange={e => setCategoryDraft(e.target.value)}
                                  placeholder="New category"
                                  aria-label={`Create a category for ${src.title}`}
                                  className="min-w-0 flex-1 rounded-xl bg-[#ece4d1] border border-[#ddd2bc] px-3 py-2 text-xs text-[#1c1a17] placeholder:text-[#a39a8c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7] focus:border-[#8a5a24]"
                                />
                                <button
                                  type="submit"
                                  disabled={!categoryDraft.trim()}
                                  className="shrink-0 rounded-xl bg-[#1c1a17]/10 border border-[#c9bc9f] px-3 py-2 text-xs font-medium text-[#1c1a17] disabled:opacity-40"
                                >
                                  Add
                                </button>
                              </form>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
                    {total > shownCount && (
                      <button
                        type="button"
                        onClick={() => setSourceVisibleCount(count => count + LIST_PAGE_SIZE)}
                        className="w-full min-h-11 rounded-xl border border-[#ddd2bc] px-3 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
                      >
                        Show {Math.min(LIST_PAGE_SIZE, total - shownCount)} more sources
                        <span className="text-[#6f675c]"> · {total - shownCount} left</span>
                      </button>
                    )}
                  </>
                );
              })()}
              {sourceSearch.trim() && Object.keys(filteredSourcesByFolder).length === 0 && (
                <p className="rounded-xl border border-[#ddd2bc] bg-[#ece4d1] px-4 py-5 text-center text-sm text-[#6f675c]">
                  No sources match “{sourceSearch.trim()}”. Try another name, folder, category, or feed URL.
                </p>
              )}
            </div>

            {/* Secondary: taking the subscription list somewhere else, not a primary action */}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleExportOPML}
                title="Download every watched source as an OPML file, to import into another reader"
                className="inline-flex items-center gap-1.5 text-xs text-[#6f675c] hover:text-[#3f3a33] transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export subscriptions (OPML)</span>
              </button>
            </div>

          </div>
        )}

        {/* TAB 4: SETTINGS */}
        {activeTab === 'settings' && (
          <div className="-mt-6 sm:-mt-8 no-sideways paper-panels flex flex-col gap-4 animate-fade-in">
            <div className="flex items-start justify-between gap-3 paper-rule-bottom pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#6f675c]">Your reading space</p>
                <h2 className="mt-1 font-serif text-[1.6rem] font-semibold leading-tight text-[#1c1a17]">Settings</h2>
                <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-[#6f675c]">Preferences &amp; library</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab(lastTabBeforeSettingsRef.current)}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#3f3a33] transition hover:text-[#1c1a17]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to {TAB_LABELS[lastTabBeforeSettingsRef.current]}</span>
              </button>
            </div>


            <SettingsSection
              icon={<Sliders className="w-4 h-4" />}
              title="Today’s edition"
              meta={`${currentDose.label} · ${itemCount} stories`}
            >
              <p className="text-xs leading-relaxed text-[#6f675c]">
                Choose the size and focus of the edition Curator builds for you.
              </p>
              <button
                type="button"
                onClick={() => setShowDigestSettings(true)}
                aria-haspopup="dialog"
                aria-expanded={showDigestSettings}
                className="inline-flex min-h-11 items-center rounded-xl border border-[#c9bc9f] px-3.5 text-xs font-semibold text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
              >
                Edit edition preferences
              </button>
            </SettingsSection>

            {/* Weekly Reading Activity Summary in Settings */}
            <SettingsSection
              icon={<BarChart3 className="w-4 h-4" />}
              title="Weekly retrospective"
              meta={`${totalWeeklyMinutes}m · ${weeklyRecent.length} ${weeklyRecent.length === 1 ? 'article' : 'articles'}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#6f675c]">Past 7 days</span>
                <button
                  type="button"
                  onClick={() => setShowWeeklyReviewModal(true)}
                  className="px-3.5 py-1.5 rounded-xl bg-[#1c1a17]/10 border border-[#c9bc9f] text-[#1c1a17] hover:bg-[#1c1a17]/10 transition text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Open full review</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-[#e9e1cf] border border-[#ddd2bc] text-center">
                  <span className="text-xs text-[#6f675c] block mb-0.5">Time spent</span>
                  <span className="text-base font-bold text-[#1c1a17]">{totalWeeklyMinutes}m</span>
                </div>
                <div className="p-3 rounded-xl bg-[#e9e1cf] border border-[#ddd2bc] text-center">
                  <span className="text-xs text-[#6f675c] block mb-0.5">Finished</span>
                  <span className="text-base font-bold text-[#1c1a17]">{weeklyRecent.length}</span>
                </div>
                <div className="p-3 rounded-xl bg-[#e9e1cf] border border-[#ddd2bc] text-center truncate">
                  <span className="text-xs text-[#6f675c] block mb-0.5">Focus</span>
                  <span className="text-xs font-bold text-[#1c1a17] block leading-tight whitespace-normal">{topWeeklyTopic}</span>
                </div>
              </div>
            </SettingsSection>

            {/* Server-side request tally: plumbing, and only shown with the debug flag on */}
            {showDiagnostics && (
            <details className="group space-y-4 border border-[#d3c7ae] bg-[#efe8d6] p-5 open:border-[#b9ad97]">
              <summary className="flex items-start justify-between gap-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                <div>
                  <h3 className="text-sm font-semibold text-[#3f3a33] flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#1c1a17]" />
                    <span>Server activity</span>
                    <ChevronDown className="w-3.5 h-3.5 text-[#6f675c] transition-transform group-open:rotate-180" />
                  </h3>
                  <p className="text-xs text-[#6f675c] mt-0.5">
                    Every request Curator has made, counted on the server. Kept for {usageStats?.retentionDays ?? 120} days. Open for the tally and cost estimate.
                  </p>
                </div>
              </summary>

              <div className="space-y-2">
                {([
                  ['Today', usageStats?.today],
                  ['Last 7 days', usageStats?.week],
                  ['Last 30 days', usageStats?.month],
                ] as Array<[string, any]>).map(([label, bucket]) => (
                  <div key={label} className="p-3 rounded-xl bg-[#e9e1cf] border border-[#ddd2bc] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#3f3a33]">{label}</div>
                      <div className="text-xs text-[#6f675c] mt-0.5 break-words">
                        {bucket
                          ? `${bucket.outboundRequests} outbound · ${bucket.aiCalls} AI · ${bucket.apiCalls} app calls${bucket.feedFetches ? ` · ${bucket.feedFetches} feed fetches` : ''}`
                          : 'No tally yet'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-semibold text-[#1c1a17]">
                        {bucket ? `£${formatGbp(bucket.gbp)}` : '—'}
                      </div>
                      <div className="text-xs text-[#6f675c]">
                        {bucket ? `$${bucket.usd.toFixed(4)}` : ''}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {usageStats?.month && (usageStats.month.inputTokens > 0 || usageStats.month.outputTokens > 0) && (
                <p className="text-xs text-[#6f675c]">
                  Tokens this month: {formatTokens(usageStats.month.inputTokens)} in
                  {usageStats.month.cachedInputTokens > 0 ? ` (${formatTokens(usageStats.month.cachedInputTokens)} cached)` : ''}
                  {' '}· {formatTokens(usageStats.month.outputTokens)} out
                </p>
              )}

              <p className="text-xs text-[#6f675c] leading-relaxed">
                Estimate at ${usageStats?.rates?.inputMiss ?? 0.15}/1M input, ${usageStats?.rates?.inputHit ?? 0.003}/1M cached input
                and ${usageStats?.rates?.output ?? 0.6}/1M output, converted at £1 = ${usageStats?.usdPerGbp ?? 1.32}.
                {usageStats?.peakNow ? ' Peak hours now — these calls bill at 2×.' : ' Peak hours (Mon–Fri, 01:00–04:00 and 06:00–10:00 UTC) double these rates.'}
              </p>

              <p className="text-xs text-[#6f675c]">
                Counted inside the server container, so it survives app restarts but starts fresh on a redeploy.
              </p>
            </details>
            )}

            <details id="advanced-configuration" className="order-10 group border border-[#d3c7ae] bg-[#efe8d6] open:border-[#b9ad97]">
              <summary className="flex cursor-pointer list-none items-start gap-2.5 px-5 py-4 [&::-webkit-details-marker]:hidden">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#1c1a17]" />
                <span className="min-w-0 flex-1">
                  <span className="block font-serif text-[1.05rem] font-semibold leading-tight text-[#1c1a17] [overflow-wrap:break-word]">Advanced configuration</span>
                  <span className="mt-1 block text-xs leading-snug text-[#6f675c] [overflow-wrap:break-word]">AI, models, embeddings &amp; reading aloud</span>
                </span>
                <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-[#6f675c] transition-transform group-open:rotate-180" />
              </summary>
              <div className="space-y-4 px-5 pb-5">
            <ReadAloudSettings
              engine={speechEngine}
              onEngineChange={setSpeechEngine}
              rate={speechRate}
              onRateChange={setSpeechRate}
              deviceVoiceUri={speechVoiceUri}
              onDeviceVoiceChange={setSpeechVoiceUri}
              deviceVoices={speechVoiceOptions}
              automaticVoice={automaticSpeechVoice}
              jamieVoice={jamiePremiumSpeechVoice}
              piperVoiceId={piperVoiceId}
              onPiperVoiceChange={setPiperVoiceId}
              piperState={piperDownloadState}
              onPiperDownload={handleDownloadPiperVoice}
              onPiperRemove={handleRemovePiperVoice}
              kokoroVoiceId={kokoroVoiceId}
              onKokoroVoiceChange={setKokoroVoiceId}
              kokoroState={kokoroState}
              kokoroDevice={kokoroDevice}
              onKokoroPrepare={handlePrepareKokoro}
              onKokoroRemove={handleRemoveKokoro}
              onPreview={handlePreviewSpeech}
            />

            {/* Provider-configurable AI services */}
            <SettingsSection
              id="provider-settings"
              icon={<Sparkles className="w-4 h-4" />}
              title="Connect an AI service"
              meta="Optional"
            >
              <div
                role={startupApiStatus === 'issue' ? 'alert' : 'status'}
                aria-live={startupApiStatus === 'issue' ? 'assertive' : 'polite'}
                className={`rounded-xl border px-3 py-2 text-xs leading-relaxed space-y-1 ${
                  startupApiStatus === 'issue'
                    ? 'border-[#c9bc9f] bg-[#ece4d1] text-[#1c1a17]'
                    : startupApiStatus === 'healthy'
                      ? 'border-[#1c1a17] bg-[#ece4d1] text-[#1c1a17]'
                      : 'border-[#ddd2bc] bg-[#e9e1cf] text-[#6f675c]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${
                      startupApiStatus === 'issue' ? 'bg-[#1c1a17]' : startupApiStatus === 'healthy' ? 'bg-[#1c1a17]' : 'bg-[#a39a8c] animate-pulse'
                    }`} />
                    {startupApiStatus === 'checking' ? 'Checking server and APIs' : startupApiStatus === 'healthy' ? 'Server and API check passed' : 'Server or API needs attention'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void checkStartupServices()}
                    disabled={startupApiStatus === 'checking'}
                    className="shrink-0 underline underline-offset-2 disabled:opacity-50"
                  >
                    {startupApiStatus === 'checking' ? 'Checking…' : 'Check again'}
                  </button>
                </div>
                <p>{startupApiMessage}</p>
                <p className="text-xs opacity-75">A check sends one small request to your provider and may incur a charge.</p>
              </div>

              {/* Digest writing: the provider that writes the digest copy */}
              <div className="space-y-3 rounded-2xl border border-[#d3c7ae] bg-[#e9e1cf] p-4">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-[#6f675c]">Digest writing</h4>

                {(() => {
                  const chatKey = customApiKey.trim();
                  const usesServerGemini = aiProvider === 'gemini' && serverGeminiAvailable;
                  const hasChatKey = Boolean(chatKey) || usesServerGemini;
                  const providerConfigured = aiProvider !== 'openai-compatible' || Boolean(aiBaseUrl.trim() && aiModel.trim());
                  const masked = chatKey ? `••••${chatKey.slice(-4)}` : '';

                  let heading = 'API key not active';
                  let detail = 'No key saved — digests use the built-in engine.';
                  let tone = 'border-[#c9bc9f] bg-[#ece4d1] text-[#1c1a17]';

                  if (aiProvider === 'deterministic') {
                    heading = 'Built-in engine';
                    detail = 'No API key in use. Nothing is sent to an external service.';
                    tone = 'border-[#ddd2bc] bg-[#e9e1cf] text-[#6f675c]';
                  } else if (!hasChatKey) {
                    heading = 'API key not active';
                    detail = 'No key saved yet — the built-in engine keeps writing your digest.';
                  } else if (!providerConfigured) {
                    heading = 'API key saved, provider incomplete';
                    detail = `The key (${masked || 'server'}) is stored, but the provider URL and model are missing.`;
                  } else {
                    heading = 'API key active';
                    detail = usesServerGemini
                      ? 'Using the server’s GEMINI_API_KEY for digests.'
                      : `Key saved in this browser (${masked}), sent only with your requests.`;
                    tone = 'border-[#1c1a17] bg-[#ece4d1] text-[#1c1a17]';
                  }

                  return (
                    <div className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${tone}`}>
                      <span className="font-semibold">{heading}.</span> {detail}
                    </div>
                  );
                })()}

                <div>
                  <label className="block text-xs font-medium text-[#3f3a33] mb-1.5">Service</label>
                  <select
                    value={aiProvider}
                    onChange={e => setAiProvider(e.target.value)}
                    className="w-full bg-[#f6f1e7] border border-[#ddd2bc] rounded-xl px-3 py-2 text-xs text-[#3f3a33] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7] focus:border-[#8a5a24] cursor-pointer"
                  >
                    <option value="deterministic">Built-in (no external AI)</option>
                    <option value="openai-compatible">OpenAI or compatible service</option>
                    <option value="anthropic">Anthropic</option>
                    <option value="gemini">Google Gemini</option>
                  </select>
                </div>

                {aiProvider === 'openai-compatible' && (
                  <div>
                    <label className="block text-xs font-medium text-[#3f3a33] mb-1.5">Provider URL</label>
                    <input
                      type="url"
                      value={aiBaseUrl}
                      onChange={e => setAiBaseUrl(e.target.value)}
                      placeholder="https://api.openai.com/v1"
                      className="w-full bg-[#f6f1e7] border border-[#ddd2bc] rounded-xl px-3 py-2 text-xs text-[#3f3a33] font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7] focus:border-[#8a5a24]"
                    />
                    <p className="text-xs text-[#6f675c] mt-1">Pick a provider below, or paste your own HTTPS API URL.</p>
                    <div className="mt-2">
                      <PresetChips
                        presets={CHAT_PROVIDER_PRESETS}
                        value={aiBaseUrl}
                        label="Popular digest writing providers"
                        onPick={preset => {
                          setAiBaseUrl(preset.url);
                          setAiModel(current => (
                            !current.trim() || PRESET_DEFAULT_MODELS.has(current.trim()) ? preset.model : current
                          ));
                        }}
                      />
                    </div>
                  </div>
                )}

                {aiProvider !== 'deterministic' && (
                  <>
                    <ModelField
                      label="Model name"
                      value={aiModel}
                      onChange={setAiModel}
                      placeholder={aiProvider === 'openai-compatible' ? 'e.g. gpt-4o-mini or provider model ID' : aiProvider === 'anthropic' ? 'e.g. claude-3-5-sonnet-20241022' : 'e.g. gemini-2.5-flash'}
                      provider={aiProvider}
                      apiKey={customApiKey}
                      baseUrl={aiBaseUrl}
                      kind="chat"
                    />
                    <div>
                      <label className="block text-xs font-medium text-[#3f3a33] mb-1.5">Provider API key</label>
                      <input
                        type="password"
                        value={customApiKey}
                        onChange={e => setCustomApiKey(e.target.value)}
                        placeholder="Your provider API key"
                        className="w-full bg-[#f6f1e7] border border-[#ddd2bc] rounded-xl px-3 py-2 text-xs text-[#3f3a33] font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7] focus:border-[#8a5a24]"
                      />
                      <p className="text-xs text-[#6f675c] mt-1">Stored in this browser, then forwarded only to your provider.</p>
                    </div>

                    <ProviderTestButton
                      kind="chat"
                      provider={aiProvider}
                      apiKey={customApiKey}
                      baseUrl={aiBaseUrl}
                      model={aiModel}
                      disabled={loadingDigest}
                    />
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    generateDigest({ fresh: true });
                    showToast('Writing service applied — refreshing your digest');
                  }}
                  disabled={loadingDigest}
                  className="w-full px-4 py-2 text-xs font-semibold rounded-xl bg-[#1c1a17]/10 border border-[#c9bc9f] text-[#1c1a17] hover:bg-[#1c1a17]/10 transition disabled:opacity-50"
                >
                  Save &amp; rebuild today’s edition
                </button>
              </div>

              {/* Deeper matching: optional embeddings that sharpen ranking, configured apart */}
              <div className="space-y-3 rounded-2xl border border-[#d3c7ae] bg-[#e9e1cf] p-4">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-[#6f675c]">Deeper matching</h4>

                <div>
                  <label htmlFor="topic-matching-service" className="block text-xs font-medium text-[#3f3a33] mb-1.5">Service</label>
                  <select
                    id="topic-matching-service"
                    value={embeddingProvider}
                    onChange={e => {
                      const nextProvider = e.target.value;
                      setEmbeddingProvider(nextProvider);
                      setEmbeddingModel(current => {
                        if (current === 'text-embedding-3-small' || current === 'gemini-embedding-001') {
                          return nextProvider === 'gemini' ? 'gemini-embedding-001' : 'text-embedding-3-small';
                        }
                        return current;
                      });
                    }}
                    className="w-full bg-[#f6f1e7] border border-[#ddd2bc] rounded-xl px-3 py-2 text-xs text-[#3f3a33] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7] focus:border-[#8a5a24] cursor-pointer"
                  >
                    <option value="openai-compatible">
                      {`OpenAI or compatible service${(embeddingApiKey.trim() || (embeddingKeyMatchesChatProvider && customApiKey.trim())) ? '' : ' (needs a key)'}`}
                    </option>
                    <option value="gemini">
                      {`Google Gemini${(embeddingApiKey.trim() || (embeddingKeyMatchesChatProvider && customApiKey.trim()) || serverGeminiAvailable) ? '' : ' (needs a key)'}`}
                    </option>
                    <option value="none">Off — use built-in matching</option>
                  </select>
                  <p className="text-xs text-[#6f675c] mt-1">Matches by meaning, not just shared words.</p>
                  {(() => {
                    const hasEmbeddingKey = Boolean(embeddingApiKey.trim() || (embeddingKeyMatchesChatProvider && customApiKey.trim()));
                    const hasEmbeddingBase = Boolean(embeddingBaseUrl.trim() || (embeddingKeyMatchesChatProvider && aiBaseUrl.trim()));
                    const embeddingActive =
                      embeddingProvider === 'gemini'
                        ? Boolean(hasEmbeddingKey || serverGeminiAvailable)
                        : embeddingProvider === 'openai-compatible'
                          ? Boolean(hasEmbeddingKey && hasEmbeddingBase)
                          : false;
                    const serviceName = embeddingProvider === 'gemini' ? 'Google Gemini' : 'OpenAI-compatible service';
                    return (
                      <p className={`text-xs mt-1 font-medium ${embeddingActive ? 'text-[#1c1a17]' : 'text-[#1c1a17]'}`}>
                        {embeddingProvider === 'none'
                          ? 'Currently matching with: Built-in engine (no key needed).'
                          : embeddingActive
                            ? `Currently matching with: ${serviceName}.`
                            : `Currently matching with: Built-in engine — ${serviceName} has no working key yet.`}
                      </p>
                    );
                  })()}
                </div>

                {embeddingProvider === 'openai-compatible' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-[#3f3a33] mb-1.5">Provider URL</label>
                      <input
                        type="url"
                        value={embeddingBaseUrl}
                        onChange={e => setEmbeddingBaseUrl(e.target.value)}
                        placeholder="https://api.openai.com/v1"
                        className="w-full bg-[#f6f1e7] border border-[#ddd2bc] rounded-xl px-3 py-2 text-xs text-[#3f3a33] font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7] focus:border-[#8a5a24]"
                      />
                      <p className="text-xs text-[#6f675c] mt-1">Pick a provider below, or paste your own HTTPS API URL.</p>
                      <div className="mt-2">
                        <PresetChips
                          presets={MATCHING_PROVIDER_PRESETS}
                          value={embeddingBaseUrl}
                          label="Popular matching providers"
                          onPick={preset => {
                            setEmbeddingBaseUrl(preset.url);
                            setEmbeddingModel(current => (
                              !current.trim() || PRESET_DEFAULT_MODELS.has(current.trim()) ? preset.model : current
                            ));
                          }}
                        />
                      </div>
                    </div>
                    <ModelField
                      label="Matching model name"
                      value={embeddingModel}
                      onChange={setEmbeddingModel}
                      placeholder="text-embedding-3-small"
                      provider={embeddingProvider}
                      apiKey={embeddingApiKey || (embeddingKeyMatchesChatProvider ? customApiKey : '')}
                      baseUrl={embeddingBaseUrl || (embeddingKeyMatchesChatProvider ? aiBaseUrl : '')}
                      kind="embedding"
                    />
                  </>
                )}

                {embeddingProvider === 'gemini' && (
                  <div>
                    <label className="block text-xs font-medium text-[#3f3a33] mb-1.5">Matching model name</label>
                    <input
                      type="text"
                      value={embeddingModel}
                      onChange={e => setEmbeddingModel(e.target.value)}
                      placeholder="gemini-embedding-001"
                      className="w-full bg-[#f6f1e7] border border-[#ddd2bc] rounded-xl px-3 py-2 text-xs text-[#3f3a33] font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7] focus:border-[#8a5a24]"
                    />
                  </div>
                )}

                {embeddingProvider !== 'none' && (
                  <div>
                    <label className="block text-xs font-medium text-[#3f3a33] mb-1.5">Provider API key (optional)</label>
                    <input
                      type="password"
                      value={embeddingApiKey}
                      onChange={e => setEmbeddingApiKey(e.target.value)}
                      placeholder="Optional — blank reuses the chat key"
                      className="w-full bg-[#f6f1e7] border border-[#ddd2bc] rounded-xl px-3 py-2 text-xs text-[#3f3a33] font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7] focus:border-[#8a5a24]"
                    />
                    <p className="text-xs text-[#6f675c] mt-1">Stored in this browser. HTTPS only.</p>
                  </div>
                )}

                {embeddingProvider !== 'none' && (
                  <ProviderTestButton
                    kind="embedding"
                    provider={embeddingProvider}
                    apiKey={embeddingApiKey || (embeddingKeyMatchesChatProvider ? customApiKey : '')}
                    baseUrl={embeddingBaseUrl || (embeddingKeyMatchesChatProvider ? aiBaseUrl : '')}
                    model={embeddingModel}
                    disabled={loadingDigest}
                  />
                )}

                {embeddingProvider !== 'none' && (
                  <button
                    type="button"
                    onClick={() => {
                      generateDigest({ fresh: true });
                      showToast('Matching service applied — re-ranking your digest');
                    }}
                    disabled={loadingDigest}
                    className="w-full px-4 py-2 text-xs font-semibold rounded-xl bg-[#1c1a17]/10 border border-[#c9bc9f] text-[#1c1a17] hover:bg-[#1c1a17]/10 transition disabled:opacity-50"
                  >
                    Save &amp; re-rank today’s stories
                  </button>
                )}
              </div>
            </SettingsSection>
              </div>
            </details>

            <p className="px-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#6f675c]">Everyday reading</p>
            {/* Browser-local semantic reading profile */}
            <SettingsSection
              icon={<Sliders className="w-4 h-4" />}
              title="Your reading preferences"
              meta={`${semanticFeedback.length}/40 votes`}
            >
              {/* How each edition is built: the same two controls that sit behind the pill on
                  Today, gathered here where a reader looks for a preference rather than a view. */}
              <div className="space-y-4 rounded-2xl border border-[#d3c7ae] bg-[#e9e1cf] p-4">
                <div>
                  <span className="block text-xs font-medium text-[#3f3a33] mb-2">Stories per edition</span>
                  {renderDoseRow('Stories per edition in settings')}
                </div>
                <div>
                  <label htmlFor="serendipity-slider-settings" className="flex items-baseline justify-between text-xs font-medium text-[#3f3a33]">
                    <span>Serendipity</span>
                    <span className="font-semibold text-[#1c1a17] tabular-nums">{serendipityDial}%</span>
                  </label>
                  <input
                    id="serendipity-slider-settings"
                    type="range"
                    min="0"
                    max="100"
                    value={serendipityDial}
                    onChange={event => setSerendipityDial(Number(event.target.value))}
                    aria-valuetext={`${serendipityDial}% outside your usual interests`}
                    className="mt-2 w-full accent-[#8a5a24] cursor-pointer"
                  />
                  <p className="mt-1 text-xs leading-relaxed text-[#6f675c]">{loadingDigest ? 'Rebuilding your edition…' : 'of the edition comes from outside your usual interests'}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#6f675c]">
                  {semanticFeedback.filter(item => item.vote === 'like').length} liked · {semanticFeedback.filter(item => item.vote === 'dislike').length} disliked
                </p>
                {(semanticFeedback.length > 0 || signals.moreIds.length > 0 || signals.lessIds.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!pendingReset) {
                        setPendingReset(true);
                        showToast('Tap Reset again to confirm — this clears your votes and signals');
                        return;
                      }
                      setPendingReset(false);
                      setSemanticFeedback([]);
                      setSignals({ moreTopics: [], lessTopics: [], moreIds: [], lessIds: [], more: [], less: [] });
                      // Rebuild after the cleared state has landed, so the request carries the
                      // emptied profile rather than the votes it just removed.
                      setRebuildTick(tick => tick + 1);
                      showToast('Reading preferences reset');
                    }}
                    className={`text-xs transition shrink-0 ${
                      pendingReset
                        ? 'text-[#1c1a17] font-semibold'
                        : 'text-[#6f675c] hover:text-[#1c1a17]'
                    }`}
                  >
                    {pendingReset ? 'Tap again to confirm reset' : 'Reset profile'}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={openSetupWizard}
                className="w-full px-3 py-2 rounded-xl bg-[#e9e1cf] border border-[#ddd2bc] text-xs font-medium text-[#1c1a17] hover:border-[#1c1a17] hover:text-[#1c1a17] transition flex items-center justify-center gap-1.5"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>{semanticFeedback.length > 0 ? 'Teach Curator with more articles' : 'Teach Curator with articles'}</span>
              </button>

              <div className="p-3 rounded-xl bg-[#e9e1cf] border border-[#ddd2bc] text-xs text-[#3f3a33]">
                <div className="flex items-center gap-2 font-medium">
                  <span className={`w-2 h-2 rounded-full ${embeddingProvider === 'none' || semanticServiceReady ? 'bg-[#1c1a17]' : 'bg-[#1c1a17]'}`} />
                  {embeddingProvider === 'none'
                    ? 'Built-in topic matching is active'
                    : semanticServiceReady
                      ? `Built-in matching + ${embeddingProvider === 'gemini' ? 'Google Gemini' : 'external'} topic matching`
                      : 'Built-in matching · add a service key for richer matching'}
                </div>
                {semanticSummary && (
                  <p className="text-xs text-[#6f675c] mt-2">
                    Last digest · {semanticSummary.feedbackExamples} vote example{semanticSummary.feedbackExamples === 1 ? '' : 's'} ·{' '}
                    {semanticSummary.providerVectors > 0
                      ? `${semanticSummary.providerVectors} AI-matched stories`
                      : 'built-in matching only'} ·{' '}
                    {semanticSummary.deprioritized} down-ranked
                  </p>
                )}
                <details className="mt-2 text-xs text-[#6f675c]">
                  <summary className="cursor-pointer font-medium text-[#3f3a33]">What happens to my data?</summary>
                  <p className="mt-2 leading-relaxed">
                    Votes and excerpts stay in this browser and are sent to Curator's server for ranking. External
                    matching also sends them to your provider; nothing is stored in a database.
                  </p>
                </details>
              </div>
            </SettingsSection>

            {/* Declared interests: nudges for the ranking, never a filter */}
            <SettingsSection
              icon={<Tags className="w-4 h-4" />}
              title="Interests"
              meta={interests.more.length || interests.less.length
                ? `${interests.more.length} more · ${interests.less.length} less`
                : 'None yet'}
            >
              <InterestsEditor
                value={interests}
                suggestions={interestSuggestions}
                onChange={setInterests}
              />
            </SettingsSection>

            <details className="order-last group border border-[#d3c7ae] bg-[#efe8d6] open:border-[#b9ad97]">
              <summary className="flex cursor-pointer list-none items-start gap-2.5 px-5 py-4 [&::-webkit-details-marker]:hidden">
                <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-[#1c1a17]" />
                <span className="min-w-0 flex-1">
                  <span className="block font-serif text-[1.05rem] font-semibold leading-tight text-[#1c1a17] [overflow-wrap:break-word]">Library &amp; app controls</span>
                  <span className="mt-1 block text-xs leading-snug text-[#6f675c] [overflow-wrap:break-word]">Backups, storage &amp; reset</span>
                </span>
                <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-[#6f675c] transition-transform group-open:rotate-180" />
              </summary>
              <div className="space-y-4 px-5 pb-5">
            {/* The library, in and out, and what the browser holds of it. Storage used to be a second
                section beside this one, both reading the same size, so the two were indistinguishable.
                Export sits beside the way back in: a copy nobody can restore is not a backup. */}
            <SettingsSection
              icon={<HardDrive className="w-4 h-4" />}
              title="Your library"
              meta={storageReport ? formatBytes(storageReport.totalBytes) : 'In this browser'}
            >
              <p className="text-xs leading-relaxed text-[#6f675c]">
                Everything Curator knows about your reading lives in this browser: the votes that shape
                the ranking, your saved pieces and your reading history. Keep a copy, and you can bring
                it back on another device or after clearing this one. In Chrome or Edge, the first export
                asks where to keep backups and later exports open in that folder.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleExportBackup()}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#d3c7ae] px-3.5 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
                >
                  Export a copy
                </button>
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#d3c7ae] px-3.5 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
                >
                  Restore from a backup
                </button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={event => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) void handleRestoreBackup(file);
                  }}
                />
              </div>
              {restoreError && (
                <p role="alert" className="mt-2 text-xs leading-relaxed text-[#1c1a17]">{restoreError}</p>
              )}

              {/* A copy the reader does not have to remember to make: one file they choose,
                  rewritten in place whenever settings or the library change. */}
              <div className="mt-5 space-y-2 paper-rule pt-4">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-[#6f675c]">Automatic backup</h4>
                {!autoBackup.state.supported ? (
                  <p className="text-xs leading-relaxed text-[#6f675c]">
                    This browser cannot choose a backup folder, so Export a copy saves it the usual way.
                    To keep a file on this computer up to date by itself, open Curator in Chrome or Edge.
                  </p>
                ) : !autoBackup.state.fileName ? (
                  <>
                    <p className="text-xs leading-relaxed text-[#6f675c]">
                      Choose a file on this computer — your Documents folder, or wherever you keep
                      backups — and Curator rewrites it as your settings and library change. It holds
                      everything Export a copy would, including any API keys you entered, so keep it
                      somewhere private.
                    </p>
                    <button
                      type="button"
                      onClick={() => void autoBackup.chooseFile()}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#d3c7ae] px-3.5 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
                    >
                      Back up to a file…
                    </button>
                  </>
                ) : (
                  <>
                    <p role="status" className="text-xs leading-relaxed text-[#6f675c]">
                      Curator keeps{' '}
                      <span className="font-medium text-[#3f3a33] [overflow-wrap:break-word]">{autoBackup.state.fileName}</span>{' '}
                      up to date.
                      {autoBackup.state.saving
                        ? ' Writing…'
                        : autoBackup.state.lastSavedAt
                          ? ` Last written ${new Date(autoBackup.state.lastSavedAt).toLocaleString()}.`
                          : ' Nothing written yet.'}
                    </p>
                    {autoBackup.state.needsPermission && (
                      <p className="text-xs leading-relaxed text-[#6f675c]">
                        This browser asks for access again when Curator is reopened. Reconnect to carry
                        on updating the file.
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {autoBackup.state.needsPermission ? (
                        <button
                          type="button"
                          onClick={() => void autoBackup.reconnect()}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#d3c7ae] px-3.5 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
                        >
                          Reconnect backup file
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void autoBackup.saveNow()}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#d3c7ae] px-3.5 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
                        >
                          Back up now
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void autoBackup.stop()}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#d3c7ae] px-3.5 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
                      >
                        Stop backing up
                      </button>
                    </div>
                  </>
                )}
                {autoBackup.state.error && (
                  <p role="alert" className="text-xs leading-relaxed text-[#1c1a17]">{autoBackup.state.error}</p>
                )}
              </div>

              {/* What the browser is holding, and the largest part of it that can be dropped. */}
              <div className="mt-5 space-y-3 paper-rule pt-4">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-[#6f675c]">Storage</h4>
                {storageReport && storageReport.entries.length > 0 ? (
                  <ul className="space-y-1">
                    {storageReport.entries.slice(0, 5).map(entry => (
                      <li key={entry.key} className="flex items-baseline justify-between gap-3 text-xs">
                        <span className="min-w-0 flex-1 truncate text-[#3f3a33]">{entry.label}</span>
                        <span className="shrink-0 tabular-nums text-[#6f675c]">{formatBytes(entry.bytes)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#6f675c]">Nothing stored yet.</p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="max-w-sm text-[11px] leading-relaxed text-[#6f675c]">
                    Saved article text is the largest item, and the only part that can be fetched again.
                  </p>
                  <button
                    type="button"
                    onClick={freeStorageSpace}
                    className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-[#d3c7ae] px-3.5 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
                  >
                    Free up space
                  </button>
                </div>
              </div>
            </SettingsSection>

            <SettingsSection
              icon={<TriangleAlert className="w-4 h-4" />}
              title="Danger"
              meta="Destructive actions"
            >
              <div className="space-y-4">
                <div className="flex flex-col gap-3 rounded-2xl border border-[#c9bc9f] bg-[#ece4d1] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1c1a17]">Reset all sources</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#6f675c]">
                      Delete all {sources.length} subscription{sources.length === 1 ? '' : 's'} and their unread markers. Saved articles and preferences stay.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetAllSources}
                    disabled={sources.length === 0}
                    className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-[#c9bc9f] px-3.5 text-xs font-semibold text-[#1c1a17] transition hover:bg-[#1c1a17]/10 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Delete {sources.length} subscription{sources.length === 1 ? '' : 's'}
                  </button>
                </div>
                <div className="flex flex-col gap-3 rounded-2xl border border-[#c9bc9f] bg-[#ece4d1] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1c1a17]">Reset reading preferences</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#6f675c]">
                      Clear every vote that teaches the ranking, the signals built from them and the interests you declared. Feeds, saved stories and reading history stay.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetReadingPreferences}
                    disabled={!hasReadingProfile}
                    className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-[#c9bc9f] px-3.5 text-xs font-semibold text-[#1c1a17] transition hover:bg-[#1c1a17]/10 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Clear votes and interests
                  </button>
                </div>
                <div className="flex flex-col gap-3 rounded-2xl border border-[#c9bc9f] bg-[#ece4d1] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1c1a17]">Factory reset</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#6f675c]">
                      Permanently erase every Curator setting, subscription, saved story, API key and reading record in this browser. Starter feeds return on restart.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={factoryReset}
                    className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-[#ece4d1] px-3.5 text-xs font-semibold text-[#1c1a17] transition hover:bg-[#1c1a17]/10"
                  >
                    Erase everything in this browser
                  </button>
                </div>
              </div>
            </SettingsSection>

            {/* The embedded build identity and a manual comparison path to GitHub main. */}
            <BuildIdentity onExternalClick={handleExternalClick} />
              </div>
            </details>

          </div>
        )}

        {/* TAB 5: FEEDS (Traditional Reading Stream) */}
        {activeTab === 'feeds' && (
          <div className="-mt-6 sm:-mt-8 space-y-6 animate-fade-in w-full max-w-full">
            {/* Top Circular Source Stories Carousel */}
            <div className="overflow-x-auto no-scrollbar py-2 -mx-4 px-4 sm:-mx-6 sm:px-6">
              <div className="flex items-center gap-4 min-w-max">
                {/* "All" feeds circle */}
                <button
                  type="button"
                  onClick={() => handleOpenFeedStream('all')}
                  className="flex flex-col items-center gap-2 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7]"
                >
                  <div className={`relative w-16 h-16 rounded-full p-0.5 transition-transform group-hover:scale-105 ${
                    !selectedFeedSource || selectedFeedSource === 'all'
                      ? 'bg-[#1c1a17] ring-2 ring-[#1c1a17]/30'
                      : 'bg-[#d8cdb4]'
                  }`}>
                    <div className="w-full h-full rounded-full bg-[#ece4d1] flex items-center justify-center overflow-hidden border-2 border-[#f6f1e7]">
                      <span className="text-xs font-bold text-[#3f3a33]">ALL</span>
                    </div>
                  </div>
                  <span className={`text-xs font-medium max-w-[72px] truncate text-center ${
                    !selectedFeedSource || selectedFeedSource === 'all' ? 'text-[#1c1a17] font-semibold' : 'text-[#6f675c]'
                  }`}>
                    All Feeds
                  </span>
                </button>

                {sources.map((src) => {
                  const isSelected = selectedFeedSource === src.title;
                  const isUnread = !readSourceIds.includes(src.id);
                  const avatarUrl = getSourceAvatar(src.feedUrl);
                  return (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => handleOpenFeedStream(src.title, src.id)}
                      className="flex flex-col items-center gap-2 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7]"
                      title={isUnread ? `${src.title} (Unread)` : `${src.title} (Read)`}
                    >
                      <div className={`relative w-16 h-16 rounded-full p-0.5 transition-transform group-hover:scale-105 ${
                        isSelected
                          ? 'bg-[#1c1a17] ring-2 ring-[#1c1a17]/30'
                          : isUnread
                          ? 'bg-[#1c1a17]'
                          : 'bg-[#d8cdb4]'
                      }`}>
                        <div className="w-full h-full rounded-full bg-[#ece4d1] flex items-center justify-center overflow-hidden border-2 border-[#f6f1e7] relative">
                          {avatarUrl ? (
                            <img 
                              src={avatarUrl} 
                              alt={src.title} loading="lazy" 
                              className="w-full h-full object-cover rounded-full"
                              onLoad={markTinyIcon}
                              onError={(e) => {
                                (e.currentTarget as HTMLElement).style.display = 'none';
                                const fallback = e.currentTarget.parentElement?.querySelector('.feed-circle-initials');
                                if (fallback) fallback.classList.remove('hidden');
                              }}
                            />
                          ) : null}
                          <span className={`feed-circle-initials text-xs font-bold ${avatarUrl ? 'hidden' : ''} ${isUnread ? 'text-[#1c1a17]' : 'text-[#6f675c]'}`}>
                            {src.title.slice(0, 2).toUpperCase()}
                          </span>
                        </div>
                        {isUnread && !isSelected && (
                          <div 
                            className="absolute top-0 right-0 w-3.5 h-3.5 rounded-full bg-[#1c1a17] border-2 border-[#f6f1e7] shadow-sm z-10"
                            title="Unread entries"
                          />
                        )}
                      </div>
                      <span className={`text-xs font-medium max-w-[76px] truncate text-center group-hover:text-[#1c1a17] transition-colors ${
                        isSelected ? 'text-[#1c1a17] font-semibold' : isUnread ? 'text-[#3f3a33] font-semibold' : 'text-[#6f675c]'
                      }`}>
                        {getShortSourceTitle(src.title)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Stream Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#6f675c]">
                  {selectedFeedSource && selectedFeedSource !== 'all' ? 'Feed stream' : 'Chronological stream'}
                </p>
                <h2 className="mt-1 min-w-0 break-words font-serif text-[1.6rem] font-semibold leading-tight text-[#1c1a17]">
                  {selectedFeedSource && selectedFeedSource !== 'all' ? selectedFeedSource : 'All feeds'}
                </h2>
                <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-[#6f675c]">
                  {loadingFeedStream
                    ? 'Loading stream…'
                    : feedTodayOnly
                      ? 'Only what was published today · newest first'
                      : `${feedStreamArticles.length} ${feedStreamArticles.length === 1 ? 'entry' : 'entries'} · every story, including ones older than today's edition`}
                </p>
              </div>

              {/* The rule closes the heading, and the actions follow it, as on the three
                  other pages: the pair no longer falls below the button row here. */}
              <div aria-hidden="true" className="paper-rule w-full" />
              <div className="flex flex-wrap items-center gap-2">
                {feedArticleReturn ? (
                  <button
                    type="button"
                    onClick={returnToArticleFromFeed}
                    className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-[#1c1a17] text-[#f6f1e7] hover:bg-[#3a352d] transition"
                  >
                    Back to article
                  </button>
                ) : feedReturnToSources ? (
                  <button
                    type="button"
                    onClick={() => {
                      setFeedReturnToSources(false);
                      setActiveTab('sources');
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-xl bg-[#ece4d1] border border-[#ddd2bc] text-[#3f3a33] hover:text-[#1c1a17] transition"
                  >
                    Back to Sources
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => handleRefreshAllFeeds()}
                  disabled={refreshingAllFeeds}
                  className="px-3 py-1.5 text-xs font-medium rounded-xl bg-[#ece4d1] border border-[#ddd2bc] text-[#3f3a33] hover:text-[#1c1a17] hover:border-[#1c1a17] transition flex items-center gap-1.5 disabled:opacity-50"
                  title="Re-read every feed in your library"
                  aria-label="Refresh all feeds"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingAllFeeds ? 'animate-spin' : ''}`} />
                  <span>{refreshingAllFeeds ? 'Refreshing…' : 'Refresh all'}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleTodayOnly}
                  aria-pressed={feedTodayOnly}
                  className={`px-3 py-1.5 text-xs font-medium rounded-xl border transition flex items-center gap-1.5 ${
                    feedTodayOnly
                      ? 'bg-[#1c1a17] border-[#1c1a17] text-[#f6f1e7]'
                      : 'bg-[#ece4d1] border-[#ddd2bc] text-[#3f3a33] hover:text-[#1c1a17] hover:border-[#1c1a17]'
                  }`}
                  title={feedTodayOnly ? 'Show every entry' : 'Show only what was published today'}
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>Today</span>
                </button>
                {sources.some(s => !readSourceIds.includes(s.id)) ? (
                  <button
                    type="button"
                    onClick={markAllSourcesAsRead}
                    className="px-3 py-1.5 text-xs font-medium rounded-xl bg-[#ece4d1] border border-[#ddd2bc] text-[#3f3a33] hover:text-[#1c1a17] hover:border-[#1c1a17] transition flex items-center gap-1.5"
                    title="Dismiss all unread marks"
                  >
                    <CheckCheck className="w-3.5 h-3.5 text-[#1c1a17]" />
                    <span>Mark all read</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={markAllSourcesAsUnread}
                    className="px-3 py-1.5 text-xs font-medium rounded-xl bg-[#ece4d1] border border-[#ddd2bc] text-[#6f675c] hover:text-[#3f3a33] transition"
                    title="Reset unread dots"
                  >
                    Reset unread dots
                  </button>
                )}

                {selectedFeedSource && selectedFeedSource !== 'all' && (
                  <button
                    type="button"
                    onClick={() => handleOpenFeedStream('all')}
                    className="px-3 py-1.5 text-xs font-medium rounded-xl bg-[#ece4d1] border border-[#ddd2bc] text-[#3f3a33] hover:text-[#1c1a17] transition"
                  >
                    View all feeds
                  </button>
                )}
              </div>
            </div>

            {/* Article Stream */}
            {loadingFeedStream ? (
              <div className="py-20 text-center text-[#6f675c] space-y-3">
                <LoaderCircle className="w-6 h-6 animate-spin mx-auto text-[#6f675c]" />
                <span className="sr-only">Loading feed stream</span>
              </div>
            ) : feedStreamArticles.length === 0 ? (
              <div className="py-20 text-center text-[#6f675c] space-y-2">
                <p className="text-sm">
                  {sources.length === 0 ? 'No subscriptions yet. Add or import sources to see stories here.' : 'No entries found for this feed.'}
                </p>
                <button
                  type="button"
                  onClick={() => sources.length === 0 ? setActiveTab('sources') : handleOpenFeedStream('all')}
                  className="text-xs text-[#1c1a17] underline"
                >
                  {sources.length === 0 ? 'Manage sources' : 'Return to all feeds stream'}
                </button>
              </div>
            ) : feedTodayOnly && visibleFeedStreamArticles.length === 0 ? (
              <div className="py-20 text-center text-[#6f675c] space-y-2">
                <p className="text-sm">No entries dated today.</p>
                <button
                  type="button"
                  onClick={toggleTodayOnly}
                  className="text-xs text-[#1c1a17] underline"
                >
                  Show every entry
                </button>
              </div>
            ) : (
              <div key={`stream-${feedStreamRenderKey}`} className="-mt-4 space-y-8 paper-stream">
                {visibleFeedStreamArticles.slice(0, feedVisibleCount).map((item) => renderStoryEntry(item, false))}
                {visibleFeedStreamArticles.length > feedVisibleCount && (
                  <button
                    type="button"
                    onClick={() => setFeedVisibleCount(count => count + LIST_PAGE_SIZE)}
                    className="w-full min-h-11 rounded-xl border border-[#ddd2bc] px-3 text-xs font-medium text-[#3f3a33] transition hover:border-[#1c1a17] hover:text-[#1c1a17]"
                  >
                    Show {Math.min(LIST_PAGE_SIZE, visibleFeedStreamArticles.length - feedVisibleCount)} more entries
                    <span className="text-[#6f675c]"> · {visibleFeedStreamArticles.length - feedVisibleCount} left</span>
                  </button>
                )}
                {visibleFeedStreamArticles.length > 0 && visibleFeedStreamArticles.length <= feedVisibleCount && (
                  <footer className="pt-2">
                    <div aria-hidden="true" className="h-px w-full bg-[#1c1a17]/15" />
                    <p className="pt-3 text-center text-[10px] font-semibold uppercase tracking-[0.24em] text-[#6f675c]">
                      {feedTodayOnly
                        ? "End of today's stream"
                        : `End of the stream · ${visibleFeedStreamArticles.length} ${visibleFeedStreamArticles.length === 1 ? 'entry' : 'entries'}`}
                    </p>
                  </footer>
                )}
              </div>
            )}
          </div>
        )}
      </main>


      {/* Bottom Dock Navigation */}
      <nav inert={backgroundInert} className="fixed safe-dock left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-lg bg-[#f6f1e7]/95 backdrop-blur-xl border border-[#c9bc9f] rounded-2xl py-2.5 px-3 shadow-2xl">
        <div className="flex items-center justify-around">
          <button 
            type="button"
            onClick={() => setActiveTab('today')}
            aria-current={activeTab === 'today' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-1 min-h-11 min-w-11 relative transition ${activeTab === 'today' ? 'text-[#1c1a17] font-bold' : 'text-[#6f675c] hover:text-[#1c1a17]'}`}
          >
            <Home className="w-5 h-5" />
            <span className="text-xs tracking-tight">Today</span>
          </button>

          <button 
            type="button"
            onClick={() => setActiveTab('feeds')}
            aria-current={activeTab === 'feeds' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-1 min-h-11 min-w-11 relative transition ${activeTab === 'feeds' ? 'text-[#1c1a17] font-bold' : 'text-[#6f675c] hover:text-[#1c1a17]'}`}
          >
            <Rss className="w-5 h-5" />
            <span className="text-xs tracking-tight">Feeds</span>
          </button>

          <button 
            type="button"
            onClick={() => setActiveTab('saved')}
            aria-label={savedDigestItems.length > 0 ? `Saved, ${savedDigestItems.length} saved` : 'Saved'}
            aria-current={activeTab === 'saved' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-1 min-h-11 min-w-11 relative transition ${activeTab === 'saved' ? 'text-[#1c1a17] font-bold' : 'text-[#6f675c] hover:text-[#1c1a17]'}`}
          >
            <div className="relative">
              <Bookmark className="w-5 h-5" />
              {savedDigestItems.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 inline-flex h-[1.15rem] min-w-[1.15rem] items-center justify-center rounded-full bg-[#1c1a17] px-1 text-[10px] font-bold leading-none text-[#f6f1e7]">
                  {savedDigestItems.length > 99 ? '99+' : savedDigestItems.length}
                </span>
              )}
            </div>
            <span className="text-xs tracking-tight">Saved</span>
          </button>

          <button 
            type="button"
            onClick={() => setActiveTab('sources')}
            aria-current={activeTab === 'sources' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-1 min-h-11 min-w-11 relative transition ${activeTab === 'sources' ? 'text-[#1c1a17] font-bold' : 'text-[#6f675c] hover:text-[#1c1a17]'}`}
          >
            <Library className="w-5 h-5" />
            <span className="text-xs tracking-tight">Sources</span>
          </button>

        </div>
      </nav>

      {showStartupApiPrompt && createPortal(
        <div className="no-sideways fixed inset-0 z-[110] bg-[#1c1a17]/45 backdrop-blur-md flex items-center justify-center p-4 safe-modal">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="startup-api-alert-title"
            aria-describedby="startup-api-alert-message"
            className="w-full max-w-md rounded-3xl bg-[#ece4d1] border border-[#c9bc9f] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#1c1a17] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h2 id="startup-api-alert-title" className="text-base font-semibold text-[#1c1a17]">Service check needs attention</h2>
                <p id="startup-api-alert-message" className="text-sm text-[#1c1a17] mt-1 leading-relaxed">{startupApiMessage}</p>
              </div>
            </div>
            <p className="text-xs text-[#6f675c] leading-relaxed">
              Settings are open. If a provider failed, update its URL, model, or key. If Curator’s server is unreachable, retry when your connection is back. You can also ignore this warning for now.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowStartupApiPrompt(false);
                  setActiveTab('settings');
                  setShowSetupWizard(false);
                  window.setTimeout(() => {
                    const advanced = document.getElementById('advanced-configuration') as HTMLDetailsElement | null;
                    const provider = document.getElementById('provider-settings') as HTMLDetailsElement | null;
                    if (advanced) advanced.open = true;
                    if (provider) {
                      provider.open = true;
                      provider.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                  }, 150);
                }}
                className="flex-1 px-4 py-2.5 rounded-xl bg-[#1c1a17] text-[#f6f1e7] text-xs font-semibold hover:bg-[#3a352d] transition"
              >
                Update settings
              </button>
              <button
                type="button"
                onClick={() => setShowStartupApiPrompt(false)}
                className="px-4 py-2.5 rounded-xl bg-[#f6f1e7] border border-[#d3c7ae] text-xs font-medium text-[#3f3a33] hover:text-[#1c1a17] transition"
              >
                Ignore
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Add Source Modal — portalled as well, so it paints above the setup wizard */}
      {showAddSourceModal && createPortal(
        <div className="no-sideways fixed inset-0 z-[85] bg-[#1c1a17]/45 backdrop-blur-md flex items-start justify-center p-4 safe-modal overflow-y-auto overscroll-contain">
          <div
            ref={addSourceOverlayRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-source-title"
            className="w-full max-w-md my-auto rounded-3xl bg-[#ece4d1] border border-[#ddd2bc] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="add-source-title" className="text-lg font-semibold text-[#1c1a17]">Add New Source</h3>
              <button type="button" onClick={closeAddSourceModal} title="Close" aria-label="Close the Add Source form" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#6f675c] hover:text-[#1c1a17] transition">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddSource} noValidate className="space-y-4">
              <div>
                <label htmlFor="new-source-title" className="block text-xs font-medium text-[#6f675c] mb-1">Source Title</label>
                <input
                  id="new-source-title"
                  type="text"
                  required
                  placeholder="e.g. Marginal Revolution"
                  value={newSourceTitle}
                  onChange={e => { setNewSourceTitle(e.target.value); setNewSourceTitleError(null); }}
                  aria-invalid={newSourceTitleError ? true : undefined}
                  className={`w-full rounded-xl bg-[#f6f1e7] border px-3 py-2 text-sm text-[#1c1a17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7] focus:border-[#8a5a24] ${newSourceTitleError ? 'border-[#1c1a17]' : 'border-[#ddd2bc]'}`}
                />
                {newSourceTitleError && (
                  <p role="alert" className="text-xs text-[#1c1a17] mt-1">{newSourceTitleError}</p>
                )}
              </div>
              <div>
                <label htmlFor="new-source-url" className="block text-xs font-medium text-[#6f675c] mb-1">Website or feed URL</label>
                <input
                  id="new-source-url"
                  type="url"
                  required
                  placeholder="https://example.com or https://example.com/feed.xml"
                  value={newSourceUrl}
                  onChange={e => { setNewSourceUrl(e.target.value); setNewSourceUrlError(null); }}
                  aria-invalid={newSourceUrlError ? true : undefined}
                  className={`w-full rounded-xl bg-[#f6f1e7] border px-3 py-2 text-sm text-[#1c1a17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7] focus:border-[#8a5a24] ${newSourceUrlError ? 'border-[#1c1a17]' : 'border-[#ddd2bc]'}`}
                />
                {newSourceUrlError && (
                  <p role="alert" className="text-xs text-[#1c1a17] mt-1">{newSourceUrlError}</p>
                )}
                {!newSourceUrlError && (
                  <p className="text-xs text-[#6f675c] mt-1">Paste a site address and Curator will find its feed.</p>
                )}
                {newSourceSuggesting && !newSourceSuggestion && (
                  <p className="text-xs text-[#6f675c] mt-1" role="status">Suggesting a folder…</p>
                )}
                {newSourceSuggestion && newSourceSuggestion.toLowerCase() !== newSourceFolder.trim().toLowerCase() && (
                  <div role="status" className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-[#e9e1cf] border border-[#ddd2bc] px-3 py-2">
                    <span className="text-xs text-[#3f3a33]">
                      Suggested folder: <span className="font-semibold text-[#1c1a17]">{newSourceSuggestion}</span>
                      {newSourceSuggestionReason && (
                        <span className="text-[#6f675c]"> · {newSourceSuggestionReason}</span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const match = sourceFolders.find(folder => folder.toLowerCase() === newSourceSuggestion.toLowerCase());
                        if (match) {
                          setNewSourceFolderCustom(false);
                          setNewSourceFolder(match);
                        } else {
                          setNewSourceFolderCustom(true);
                          setNewSourceFolder(newSourceSuggestion);
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-[#1c1a17] text-[#f6f1e7] hover:bg-[#3a352d] transition"
                    >
                      Use {newSourceSuggestion}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setNewSourceSuggestion(null); setNewSourceSuggestionReason(null); }}
                      aria-label="Dismiss folder suggestion"
                      className="text-xs text-[#6f675c] hover:text-[#1c1a17] transition"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
              <div>
                <label htmlFor="new-source-folder" className="block text-xs font-medium text-[#6f675c] mb-1">Folder</label>
                <select
                  id="new-source-folder"
                  value={newSourceFolderCustom ? '__new__' : newSourceFolder}
                  onChange={e => {
                    if (e.target.value === '__new__') {
                      setNewSourceFolderCustom(true);
                      setNewSourceFolder('');
                    } else {
                      setNewSourceFolderCustom(false);
                      setNewSourceFolder(e.target.value);
                    }
                  }}
                  className="w-full rounded-xl bg-[#f6f1e7] border border-[#ddd2bc] px-3 py-2 text-sm text-[#1c1a17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7] focus:border-[#8a5a24]"
                >
                  {sourceFolders.map(folder => <option key={folder} value={folder}>{folder}</option>)}
                  <option value="__new__">Create a new folder…</option>
                </select>
                <p className="mt-1 text-xs leading-relaxed text-[#6f675c]">{TAXONOMY_NOTE}</p>
                {newSourceFolderCustom && (
                  <input
                    type="text"
                    required
                    autoFocus
                    aria-label="New folder name"
                    placeholder="New folder name"
                    value={newSourceFolder}
                    onChange={e => setNewSourceFolder(e.target.value)}
                    className="mt-2 w-full rounded-xl bg-[#f6f1e7] border border-[#ddd2bc] px-3 py-2 text-sm text-[#1c1a17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7] focus:border-[#8a5a24]"
                  />
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button 
                  type="button" 
                  onClick={closeAddSourceModal}
                  className="px-4 py-2 text-xs font-medium text-[#6f675c] hover:text-[#3f3a33]"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  disabled={newSourceValidating}
                  className="px-4 py-2 text-xs font-medium rounded-xl bg-[#1c1a17] text-[#f6f1e7] font-semibold hover:bg-[#3a352d] transition disabled:opacity-50"
                >
                  {newSourceValidating ? 'Finding feed…' : 'Add Source'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* First-run semantic setup — portalled to <body> so the overlay always covers
          the whole screen (header and dock included), whichever tab opened it */}
      {showSetupWizard && createPortal(
        <div className="no-sideways fixed inset-0 z-[80] bg-[#1c1a17]/55 backdrop-blur-md flex items-start justify-center p-4 safe-modal overflow-y-auto overscroll-contain">
          <div
            ref={wizardOverlayRef}
            role="dialog"
            aria-modal="true"
            aria-label="Set up Curator"
            className="w-full max-w-lg my-auto rounded-3xl bg-[#ece4d1] border border-[#ddd2bc] p-6 space-y-5 animate-fade-in"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wider text-[#1c1a17] font-semibold">
                  Setup · step {setupStep} of 3
                </p>
                <h3 className="text-lg font-semibold text-[#1c1a17] mt-1">
                  {setupStep === 1
                    ? 'Set up your semantic curator'
                    : setupStep === 2
                      ? 'Teach it in ten taps'
                      : 'Your engine is ready'}
                </h3>
              </div>
              <button
                type="button"
                onClick={dismissSetupWizard}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#6f675c] transition hover:text-[#3f3a33]"
                title="Skip setup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {[1, 2, 3].map(step => (
                <span
                  key={step}
                  className={`h-1 flex-1 rounded-full transition-colors ${step <= setupStep ? 'bg-[#1c1a17]' : 'bg-[#d8cdb4]'}`}
                />
              ))}
            </div>

            {setupStep === 1 && (
              <div className="space-y-4">
                <p className="text-xs text-[#6f675c] leading-relaxed">
                  Curator ranks your feeds by similarity to what you vote on. That profile comes from a few quick
                  verdicts below and stays in this browser — no account, no key, no third-party calls.
                </p>

                <div className="p-3 rounded-xl bg-[#e9e1cf] border border-[#ddd2bc] text-xs text-[#3f3a33] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[#6f675c]">Feeds in your library</span>
                    <span className="font-semibold text-[#1c1a17]">{sources.length}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#6f675c]">Votes already in your profile</span>
                    <span className="font-semibold text-[#1c1a17]">{semanticFeedback.length}</span>
                  </div>
                </div>

                {setupError && (
                  <p className="text-xs text-[#1c1a17] leading-relaxed">{setupError}</p>
                )}

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={loadCalibration}
                    disabled={loadingCalibration}
                    className="w-full px-4 py-2.5 rounded-xl bg-[#1c1a17] text-[#f6f1e7] text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#3a352d] transition disabled:opacity-60"
                  >
                    {loadingCalibration ? (
                      <><LoaderCircle className="w-3.5 h-3.5 animate-spin" /> Scanning your feeds…</>
                    ) : (
                      <><ScanLine className="w-3.5 h-3.5" /> Scan my feeds and calibrate</>
                    )}
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={openImportModal}
                      className="flex-1 px-3 py-2 rounded-xl bg-[#ece4d1] border border-[#ddd2bc] text-xs font-medium text-[#3f3a33] hover:text-[#1c1a17] transition"
                    >
                      Import OPML
                    </button>
                    <button
                      type="button"
                      onClick={finishSetup}
                      className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-[#ddd2bc] bg-[#ece4d1] px-3 text-xs font-medium text-[#6f675c] transition hover:text-[#3f3a33]"
                    >
                      Skip for now
                    </button>
                  </div>
                </div>

                <p className="text-xs text-[#6f675c] leading-relaxed">
                  No provider keys needed. Deeper matching through an OpenAI-compatible or Gemini service is an optional upgrade in Settings.
                </p>
              </div>
            )}

            {setupStep === 2 && (
              <div className="space-y-4">
                <p className="text-xs text-[#6f675c] leading-relaxed">
                  Say what you would read and what you would not. Titles and excerpts only — the built-in engine
                  scores them on this app's server.
                </p>

                {currentCalibrationItem ? (
                  <div className="p-4 rounded-2xl bg-[#e9e1cf] border border-[#ddd2bc] space-y-2">
                    <div className="text-xs text-[#6f675c]">
                      <span className="publication-title">{currentCalibrationItem.source}</span> · {currentCalibrationItem.folder}
                    </div>
                    <h4 className="text-sm font-semibold text-[#1c1a17] leading-snug">
                      {headline(currentCalibrationItem)}
                    </h4>
                    <p className="text-xs text-[#6f675c] leading-relaxed line-clamp-3">
                      {standfirst(currentCalibrationItem)}
                    </p>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => answerCalibration(currentCalibrationItem, 'like')}
                        className="flex-1 min-h-11 px-3 py-2 rounded-xl bg-[#ece4d1] border border-[#c9bc9f] text-[#1c1a17] flex items-center justify-center hover:bg-[#1c1a17]/10 transition"
                        title="More like this"
                        aria-label="More like this"
                      >
                        <ThumbsUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => answerCalibration(currentCalibrationItem, 'dislike')}
                        className="flex-1 min-h-11 px-3 py-2 rounded-xl bg-[#ece4d1] border border-[#c9bc9f] text-[#1c1a17] flex items-center justify-center hover:bg-[#1c1a17]/10 transition"
                        title="Not for me"
                        aria-label="Not for me"
                      >
                        <ThumbsDown className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex items-center justify-center gap-4 text-xs font-medium text-[#6f675c]">
                      <span className="flex items-center gap-1">
                        <ThumbsUp className="w-3 h-3 text-[#1c1a17]" /> read it
                      </span>
                      <span className="flex items-center gap-1">
                        <ThumbsDown className="w-3 h-3 text-[#1c1a17]" /> skip it
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-[#e9e1cf] border border-[#ddd2bc] text-center text-xs text-[#3f3a33]">
                    <CircleCheck className="w-5 h-5 text-[#1c1a17] mx-auto mb-2" />
                    {calibrationVotes} verdict{calibrationVotes === 1 ? '' : 's'} recorded. That is enough to
                    rank today's digest.
                  </div>
                )}

                <div className="flex items-center justify-between text-xs text-[#6f675c]">
                  <span>
                    {Math.min(calibrationIndex, calibrationCandidates.length)} of {calibrationCandidates.length} reviewed
                  </span>
                  <button
                    type="button"
                    onClick={() => setSetupStep(3)}
                    className="inline-flex min-h-11 items-center px-2 -mr-2 font-medium text-[#1c1a17] underline underline-offset-4 transition"
                  >
                    Continue
                  </button>
                </div>
              </div>
            )}

            {setupStep === 3 && (
              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-[#e9e1cf] border border-[#ddd2bc] text-xs text-[#3f3a33] space-y-1.5">
                  <div className="flex items-center gap-2 font-medium">
                    <span className="w-2 h-2 rounded-full bg-[#1c1a17]" />
                    Built-in semantic engine: on
                  </div>
                  <p className="text-xs text-[#6f675c] leading-relaxed">
                    {calibrationVotes > 0
                      ? `Ranking from ${calibrationVotes} calibration verdict${calibrationVotes === 1 ? '' : 's'} plus any earlier votes.`
                      : 'Ranking from the votes you cast on digest cards.'}
                    {' '}No key and no third-party calls. Refreshing the digest rotates in pieces you have not seen.
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={finishSetup}
                    className="w-full px-4 py-2.5 rounded-xl bg-[#1c1a17] text-[#f6f1e7] text-xs font-semibold hover:bg-[#3a352d] transition"
                  >
                    Build my digest
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      finishSetup();
                      setActiveTab('settings');
                    }}
                    className="w-full px-4 py-2 rounded-xl bg-[#ece4d1] border border-[#ddd2bc] text-xs font-medium text-[#3f3a33] hover:text-[#1c1a17] transition"
                  >
                    Connect an AI service for deeper matching (optional)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSetupStep(2)}
                    className="text-xs text-[#6f675c] hover:text-[#3f3a33] transition"
                  >
                    Back to calibration
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* OPML Import Modal */}
      {showImportModal && createPortal(
        <div className="no-sideways fixed inset-0 z-[85] bg-[#1c1a17]/45 backdrop-blur-md flex items-start justify-center p-4 safe-modal overflow-y-auto overscroll-contain">
          <div
            ref={importOverlayRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="opml-import-title"
            className="w-full max-w-lg my-auto rounded-3xl bg-[#ece4d1] border border-[#ddd2bc] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="opml-import-title" className="text-lg font-semibold text-[#1c1a17]">Import Subscription List (OPML)</h3>
              <button type="button" onClick={() => setShowImportModal(false)} title="Close" aria-label="Close the OPML import form" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#6f675c] hover:text-[#1c1a17] transition">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#6f675c]">
              Upload your reader’s <span className="text-[#3f3a33] font-medium">.opml</span> or <span className="text-[#3f3a33] font-medium">.xml</span> export file in one step, or paste its contents below. Folders are preserved, and anything you already follow is skipped — importing never replaces your list.
            </p>

            {/* File Upload Dropzone */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".opml,.xml,text/xml,application/xml,text/x-opml"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  handleOpmlFileSelected(file);
                }
                e.target.value = '';
              }}
            />
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingOpml(true);
              }}
              onDragLeave={() => setIsDraggingOpml(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingOpml(false);
                const file = e.dataTransfer.files?.[0];
                if (file) {
                  handleOpmlFileSelected(file);
                }
              }}
              className={`rounded-2xl border-2 border-dashed p-5 text-center cursor-pointer transition ${
                isDraggingOpml
                  ? 'border-[#1c1a17] bg-[#ece4d1]'
                  : 'border-[#d3c7ae] bg-[#e9e1cf] hover:border-[#1c1a17] hover:bg-[#f6f1e7]'
              }`}
            >
              <Upload className="w-6 h-6 text-[#1c1a17] mx-auto mb-2" />
              <div className="text-xs font-medium text-[#3f3a33]">
                {importFileName ? `Selected: ${importFileName}` : 'Choose an OPML / XML file or drop it here'}
              </div>
              <div className="text-xs text-[#6f675c] mt-1">
                Supports standard exports from Feedly, NetNewsWire, Reeder, Substack, and Inoreader
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="opml-text" className="block text-xs font-medium text-[#6f675c]">
                Or paste OPML XML directly
              </label>
              <textarea 
                id="opml-text"
                rows={5}
                placeholder="<?xml version='1.0' encoding='UTF-8'?><opml>...</opml>"
                value={importText}
                onChange={e => setImportText(e.target.value)}
                className="w-full rounded-xl bg-[#f6f1e7] border border-[#ddd2bc] p-3 text-xs text-[#3f3a33] font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a5a24]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f1e7] focus:border-[#8a5a24]"
              />
            </div>

            {pendingImportText && (
              <div className="p-3.5 rounded-xl bg-[#ece4d1] border border-[#c9bc9f] text-[#1c1a17] text-xs space-y-2.5">
                <p className="leading-relaxed">
                  You already follow {sources.length} {sources.length === 1 ? 'source' : 'sources'}. This adds only
                  the feeds in the file that are not in your list yet; nothing already here is removed.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const text = pendingImportText;
                      setPendingImportText(null);
                      void processOpmlText(text, { skipConfirm: true });
                    }}
                    className="min-h-11 rounded-xl bg-[#1c1a17] px-3 font-semibold text-[#f6f1e7] transition hover:bg-[#3a352d]"
                  >
                    Add the new feeds
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingImportText(null)}
                    className="min-h-11 rounded-xl border border-[#c9bc9f] px-3 font-medium text-[#1c1a17] transition hover:bg-[#1c1a17]/10"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {importError && (
              <div className="p-3 rounded-xl bg-[#ece4d1] border border-[#c9bc9f] text-[#1c1a17] text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#1c1a17]" />
                <span>{importError}</span>
              </div>
            )}

            {importResult && (
              <div className="p-3.5 rounded-xl bg-[#ece4d1] border border-[#c9bc9f] text-[#1c1a17] text-xs space-y-2">
                <div className="font-medium">
                  Added {importResult.totalImported} {importResult.totalImported === 1 ? 'feed' : 'feeds'}
                  {importResult.duplicates ? ` · ${importResult.duplicates} already in your list` : ''}
                  {importResult.unread && importResult.unread.length > 0 ? ` · ${importResult.unread.length} could not be read` : ''}.
                </div>
                {importResult.unread && importResult.unread.length > 0 && (
                  <div className="space-y-1 border-t border-[#c9bc9f] pt-2">
                    <div className="font-medium">Not added — Curator could not read these feeds</div>
                    <ul className="space-y-1 text-xs text-[#1c1a17]">
                      {importResult.unread.map((f, idx) => (
                        <li key={idx}>
                          {f.title}: {explainFeedFailure(f.reason).summary}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {importResult.failures && importResult.failures.length > 0 && (
                  <ul className="space-y-1 text-xs text-[#1c1a17] border-t border-[#c9bc9f] pt-2">
                    {importResult.failures.map((f, idx) => (
                      <li key={idx}>
                        {f.title}: {f.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button 
                type="button" 
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 text-xs font-medium text-[#6f675c] hover:text-[#3f3a33]"
              >
                Close
              </button>
              <button 
                type="button"
                disabled={isImportingOpml || !importText.trim()}
                onClick={handleImportOPML}
                className="px-4 py-2 text-xs font-medium rounded-xl bg-[#1c1a17] text-[#f6f1e7] font-semibold hover:bg-[#3a352d] transition disabled:opacity-50"
              >
                {isImportingOpml ? 'Importing...' : 'Process Import'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Edition settings: count, density and serendipity, out of the reading path */}
      {showDigestSettings && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="digest-settings-title"
          className="fixed inset-0 z-[90] bg-[#1c1a17]/45 backdrop-blur-md flex items-end sm:items-center justify-center"
          onClick={() => setShowDigestSettings(false)}
        >
          <div
            className="no-sideways w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#ddd2bc] bg-[#ece4d1] p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-5 shadow-2xl"
            onClick={event => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="digest-settings-title" className="text-base font-semibold text-[#1c1a17]">{editionSheetTitle}</h3>
                <p className="text-xs text-[#6f675c] mt-0.5">How long it is, and how far it wanders.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowDigestSettings(false)}
                aria-label="Close edition settings"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#6f675c] hover:text-[#1c1a17] transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#3f3a33] mb-2">Stories per edition</span>
              {renderDoseRow('Stories per edition')}
            </div>

            <div>
              <label htmlFor="serendipity-slider" className="flex items-baseline justify-between text-xs font-medium text-[#3f3a33]">
                <span>Serendipity</span>
                <span className="font-semibold text-[#1c1a17] tabular-nums">{serendipityDial}%</span>
              </label>
              <input
                id="serendipity-slider"
                type="range"
                min="0"
                max="100"
                value={serendipityDial}
                onChange={event => setSerendipityDial(Number(event.target.value))}
                aria-valuetext={`${serendipityDial}% outside your usual interests`}
                className="mt-2 w-full accent-[#8a5a24] cursor-pointer"
              />
              <p className="mt-1 text-xs leading-relaxed text-[#6f675c]">{loadingDigest ? 'Rebuilding your edition…' : 'of the edition comes from outside your usual interests'}</p>
            </div>

            <button
              type="button"
              onClick={() => setShowDigestSettings(false)}
              className="w-full min-h-11 rounded-xl bg-[#1c1a17] text-sm font-semibold text-[#f6f1e7] transition hover:bg-[#3a352d]"
            >
              Done
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* Weekly Reading Review Modal */}
      <WeeklyReviewModal
        isOpen={showWeeklyReviewModal}
        onClose={() => setShowWeeklyReviewModal(false)}
        readingItems={weeklyHistory}
        onOpenArticle={(id) => {
          const item = digest.find(d => d.id === id) || savedArticles.find(s => s.id === id) || feedStreamArticles.find(f => f.id === id);
          if (item) pendingWeeklyArticleRef.current = item;
        }}
        onOpenSettings={() => {
          setActiveTab('settings');
        }}
        showToast={showToast}
      />

    </div>
  );
}
