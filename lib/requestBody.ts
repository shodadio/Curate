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
}

export function parseFeedStreamBody(value: unknown): FeedStreamBody {
  const body = readBody(value);
  return {
    sourceTitle: readString(body.sourceTitle, 300),
    sourceId: readString(body.sourceId, 300),
    sources: readFeedSources(body.sources),
    refreshAll: readBoolean(body.refreshAll),
    force: readBoolean(body.force),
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
