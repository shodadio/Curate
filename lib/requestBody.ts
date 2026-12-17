// Request bodies arrive as whatever the caller sent. These readers turn that into values a
// route can use, and each route's parser says exactly which fields it accepts, so nothing
// downstream has to trust the body's shape.

export type RequestBody = Record<string, unknown>;

export function readBody(value: unknown): RequestBody {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RequestBody : {};
}

export function readString(value: unknown, maxLength = 2000): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

export function readBoolean(value: unknown): boolean {
  return value === true;
}

export function readArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

// Numbers reach a route as JSON numbers or as the strings a form field sends. Anything that is
// not a finite number falls back, and the result stays inside the range the screen offers.
export function readNumber(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

// A list of labels or ids from the client: strings only, each shortened, the whole list capped.
export function readStringList(value: unknown, maxItems = 40, maxLength = 120): string[] {
  return readArray(value)
    .filter(entry => typeof entry === 'string')
    .slice(0, maxItems)
    .map(entry => String(entry).trim().slice(0, maxLength))
    .filter(Boolean);
}

export function readSeed(value: unknown, now: number = Date.now()): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : String(now);
}

// What one entry of the client's library has to look like to be read. The feed itself is
// checked where it is fetched; this only guarantees the row is a row of strings.
export interface FeedSourceCandidate {
  id?: string;
  title: string;
  feedUrl: string;
  folder: string;
  categories?: unknown;
  status?: string;
}

export function readFeedSources(value: unknown): FeedSourceCandidate[] {
  return readArray(value).flatMap(entry => {
    const source = readBody(entry);
    const title = readString(source.title, 300);
    const feedUrl = readString(source.feedUrl, 2000);
    if (!title && !feedUrl) return [];
    const status = readString(source.status, 40);
    return [{
      id: readString(source.id, 300) || undefined,
      title,
      feedUrl,
      folder: readString(source.folder, 200),
      categories: source.categories,
      status: status || undefined,
    }];
  });
}

export interface FeedStreamBody {
  sourceTitle: string;
  sourceId: string;
  sources: FeedSourceCandidate[];
  refreshAll: boolean;
  force: boolean;
  // The ordinary stream reads the library in slices; absent means start at the beginning and
  // use the route's normal ceiling, preserving the refresh-all behaviour.
  feedOffset: number;
  feedLimit: number;
}

export function parseFeedStreamBody(value: unknown): FeedStreamBody {
  const body = readBody(value);
  return {
    sourceTitle: readString(body.sourceTitle, 300),
    sourceId: readString(body.sourceId, 300),
    sources: readFeedSources(body.sources),
    refreshAll: readBoolean(body.refreshAll),
    force: readBoolean(body.force),
    feedOffset: readNumber(body.feedOffset, 0, 0, 10000),
    feedLimit: readNumber(body.feedLimit, 60, 1, 60),
  };
}

export interface SuggestFolderBody {
  title: string;
  feedUrl: string;
}

export function parseSuggestFolderBody(value: unknown): SuggestFolderBody {
  const body = readBody(value);
  return { title: readString(body.title, 200), feedUrl: readString(body.feedUrl, 2000) };
}

export interface ResolveFeedBody {
  url: string;
}

export function parseResolveFeedBody(value: unknown): ResolveFeedBody {
  return { url: readString(readBody(value).url, 2000) };
}

export interface DiscoverSourcesBody {
  query: string;
  apiKey: string;
  // Which provider the key belongs to, and where it points: an OpenAI-compatible key can search the
  // web (DeepSeek) instead of being spent on a Google call that would reject it.
  provider: string;
  baseUrl: string;
  // The reader's library addresses, sent only so a search never offers what is already followed.
  existing: string[];
}

export function parseDiscoverSourcesBody(value: unknown): DiscoverSourcesBody {
  const body = readBody(value);
  return {
    query: readString(body.query, 300),
    apiKey: readString(body.apiKey, 4000),
    provider: readString(body.provider, 40),
    baseUrl: readString(body.baseUrl, 2048),
    existing: readStringList(body.existing, 500, 2048),
  };
}

export interface SourceDescriptionRequest {
  id: string;
  feedUrl: string;
}

export interface SourceDescriptionsBody {
  sources: SourceDescriptionRequest[];
}

// The Sources screen sends its rows in one batch — at most 24 pages are read for it. A body
// without a source list is refused rather than treated as an empty one, because the screen
// would then save nothing and never know why.
export function parseSourceDescriptionsBody(value: unknown): SourceDescriptionsBody | null {
  const sources = readBody(value).sources;
  if (!Array.isArray(sources)) return null;
  return {
    sources: sources.slice(0, 24).map(entry => {
      const source = readBody(entry);
      return {
        id: readString(source.id, 200),
        feedUrl: readString(source.feedUrl, 2048),
      };
    }),
  };
}

export interface ArticleRef {
  id: string;
  url: string;
}

export interface ArticleAuthorsRef extends ArticleRef {
  source: string;
}

export interface ArticleTextsBody {
  items: ArticleRef[];
}

export interface ArticleAuthorsBody {
  items: ArticleAuthorsRef[];
}

// A batch only ever reads rows that name both the story and its address; the rest are not
// stories this app can fetch.
export function parseArticleTextsBody(value: unknown): ArticleTextsBody {
  const items: ArticleRef[] = [];
  for (const entry of readArray(readBody(value).items)) {
    const item = readBody(entry);
    const id = readString(item.id, 200);
    const url = readString(item.url, 2000);
    if (id && url) items.push({ id, url });
    if (items.length >= 16) break;
  }
  return { items };
}

export function parseArticleAuthorsBody(value: unknown): ArticleAuthorsBody {
  const items: ArticleAuthorsRef[] = [];
  for (const entry of readArray(readBody(value).items)) {
    const item = readBody(entry);
    const id = readString(item.id, 200);
    const url = readString(item.url, 2000);
    if (id && url) items.push({ id, url, source: readString(item.source, 200) });
    if (items.length >= 16) break;
  }
  return { items };
}

export interface CheckFeedBody {
  feedUrl: string;
}

export function parseCheckFeedBody(value: unknown): CheckFeedBody {
  return { feedUrl: readString(readBody(value).feedUrl, 2000) };
}

export interface ArticleTextBody {
  url: string;
}

export function parseArticleTextBody(value: unknown): ArticleTextBody {
  return { url: readString(readBody(value).url, 2000) };
}

// The reader's signals and finished-reading marks are the client's own tallies; only the shapes
// the ranking engine reads are kept, so nothing arbitrary reaches it.
export interface CurateSignals {
  moreTopics: string[];
  lessTopics: string[];
  moreIds: string[];
  lessIds: string[];
}

export function readCurateSignals(value: unknown): CurateSignals {
  const signals = readBody(value);
  return {
    moreTopics: readStringList(Array.isArray(signals.moreTopics) ? signals.moreTopics : signals.more),
    lessTopics: readStringList(Array.isArray(signals.lessTopics) ? signals.lessTopics : signals.less),
    moreIds: readStringList(signals.moreIds, 200, 200),
    lessIds: readStringList(signals.lessIds, 200, 200),
  };
}

export interface ReadingStatEntry {
  finished?: boolean;
  lastRead?: number;
}

// The reader's tally of what they have read. A row survives only if it says something: a finished
// flag, or when it was last read. The timestamp is what lets an old favourite fade, so it is kept
// here rather than left for the route to recover from the raw body.
export function readReadingStats(value: unknown): Record<string, ReadingStatEntry> {
  const stats: Record<string, ReadingStatEntry> = {};
  Object.entries(readBody(value)).slice(0, 500).forEach(([key, entry]) => {
    const row = readBody(entry);
    const kept: ReadingStatEntry = {};
    if (typeof row.finished === 'boolean') kept.finished = row.finished;
    const lastRead = Number(row.lastRead);
    if (Number.isFinite(lastRead) && lastRead >= 0) kept.lastRead = lastRead;
    if (kept.finished === undefined && kept.lastRead === undefined) return;
    stats[key.slice(0, 200)] = kept;
  });
  return stats;
}

export interface CurateShownEntry {
  id: string;
  shownAt: number;
}

// What the browser last put in front of the reader, newest last. A row without a name or a time
// cannot say anything about exposure, so it is dropped rather than repaired, and only the most
// recent page matters to a ranking pass.
export function readShownEntries(value: unknown): CurateShownEntry[] {
  return readArray(value).flatMap(entry => {
    const row = readBody(entry);
    const id = readString(row.id, 200);
    const shownAt = Number(row.shownAt);
    if (!id || !Number.isFinite(shownAt)) return [];
    return [{ id, shownAt }];
  }).slice(-200);
}

export interface CurateFeedbackEntry {
  id: string;
  vote: 'like' | 'dislike';
  title: string;
  text: string;
  timestamp: number;
  source?: string;
  folder?: string;
}

// A vote is only usable when it names what was voted on and when it was cast.
export function readCurateFeedback(value: unknown): CurateFeedbackEntry[] {
  return readArray(value).flatMap(entry => {
    const row = readBody(entry);
    const vote: CurateFeedbackEntry['vote'] | null =
      row.vote === 'like' ? 'like' : row.vote === 'dislike' ? 'dislike' : null;
    if (!vote) return [];
    const id = readString(row.id, 200);
    const title = readString(row.title, 300);
    const text = readString(row.text, 3000);
    if (!id || !title || !text || !Number.isFinite(row.timestamp)) return [];
    return [{
      id,
      vote,
      title,
      text,
      timestamp: Number(row.timestamp),
      source: readString(row.source, 120) || undefined,
      folder: readString(row.folder, 120) || undefined,
    }];
  }).slice(-40);
}

export interface CurateBody {
  sources: FeedSourceCandidate[];
  signals: CurateSignals;
  readingStats: Record<string, ReadingStatEntry>;
  // What the browser knows about the page it is showing: what it has already shown, what the
  // last edition held, and what the reader has already dealt with. A refresh must not hand any
  // of it back, so it is read at the door like every other list.
  recentlyShown: CurateShownEntry[];
  previousDigestIds: string[];
  actionedIds: string[];
  legacyIds: string[];
  serendipityDial: number;
  itemCount: number;
  provider: string;
  apiKey: string;
  baseUrl: string;
  model: string;
  embeddingProvider: 'none' | 'gemini' | 'openai-compatible';
  embeddingApiKey: string;
  embeddingBaseUrl: string;
  embeddingModel: string;
  feedback: CurateFeedbackEntry[];
  fresh: boolean;
  seed: string;
}

export function parseCurateBody(value: unknown, now: number = Date.now()): CurateBody {
  const body = readBody(value);
  const embeddingProvider = body.embeddingProvider === 'gemini' || body.embeddingProvider === 'openai-compatible'
    ? body.embeddingProvider
    : 'none';
  return {
    sources: readFeedSources(body.sources),
    signals: readCurateSignals(body.signals),
    readingStats: readReadingStats(body.readingStats),
    recentlyShown: readShownEntries(body.recentlyShown),
    previousDigestIds: readStringList(body.previousDigestIds, 2000, 200),
    actionedIds: readStringList(body.actionedIds, 600, 200),
    legacyIds: readStringList(body.legacyIds, 200, 200),
    // The controls offer 30% serendipity and six stories; anything else is out of range.
    serendipityDial: readNumber(body.serendipityDial, 30, 0, 100),
    itemCount: readNumber(body.itemCount, 6, 1, 20),
    provider: readString(body.provider, 60) || 'deterministic',
    apiKey: readString(body.apiKey, 4000),
    baseUrl: readString(body.baseUrl, 2000),
    model: readString(body.model, 200),
    embeddingProvider,
    embeddingApiKey: readString(body.embeddingApiKey, 4000),
    embeddingBaseUrl: readString(body.embeddingBaseUrl, 2000),
    embeddingModel: readString(body.embeddingModel, 200),
    feedback: readCurateFeedback(body.feedback),
    fresh: readBoolean(body.fresh),
    seed: readSeed(body.seed, now),
  };
}

export interface ProviderTestBody {
  kind: 'chat' | 'embedding';
  provider: string;
  apiKey: string;
  baseUrl: string;
  model: string;
}

export function parseProviderTestBody(value: unknown): ProviderTestBody {
  const body = readBody(value);
  return {
    kind: body.kind === 'embedding' ? 'embedding' : 'chat',
    provider: readString(body.provider, 100),
    // Keys and URLs are long but never unbounded: a body is not a place to hide a megabyte.
    apiKey: readString(body.apiKey, 4000),
    baseUrl: readString(body.baseUrl, 2000),
    model: readString(body.model, 200),
  };
}
