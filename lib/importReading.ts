// Reading the feeds in an import a batch at a time. One request per batch keeps every answer
// inside a host's request timeout, and each batch that lands is progress the reader can see.

export interface ImportFeedRef {
  feedUrl: string;
}

export interface ImportReadResult {
  feedUrl: string;
  ok: boolean;
  reason?: string;
}

export interface ImportReadProgress {
  done: number;
  total: number;
}

export interface ImportReadOutcome {
  readable: string[];
  unread: Array<{ feedUrl: string; reason: string }>;
}

export const IMPORT_READ_BATCH_SIZE = 20;

export async function readFeedsInBatches(
  feeds: ImportFeedRef[],
  readBatch: (feedUrls: string[]) => Promise<ImportReadResult[]>,
  onProgress: (progress: ImportReadProgress) => void = () => {},
  batchSize = IMPORT_READ_BATCH_SIZE,
): Promise<ImportReadOutcome> {
  const readable: string[] = [];
  const unread: ImportReadOutcome['unread'] = [];
  const total = feeds.length;
  onProgress({ done: 0, total });

  for (let start = 0; start < total; start += batchSize) {
    const batch = feeds.slice(start, start + batchSize);
    const results = await readBatch(batch.map(feed => feed.feedUrl));
    const byUrl = new Map(results.map(result => [result.feedUrl, result]));
    for (const feed of batch) {
      const result = byUrl.get(feed.feedUrl);
      if (result?.ok) {
        readable.push(feed.feedUrl);
        continue;
      }
      unread.push({
        feedUrl: feed.feedUrl,
        reason: (result?.reason || 'Curator could not read that address').trim(),
      });
    }
    onProgress({ done: Math.min(start + batch.length, total), total });
  }

  return { readable, unread };
}
