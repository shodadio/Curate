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

export interface ImportReadRetry {
  // Every try, the first one included: two is the first read plus the one after a hiccup.
  attempts: number;
  delayMs: number;
}

export const IMPORT_READ_BATCH_SIZE = 20;

// A host restarts, or a proxy in front of it answers for one request; either costs a moment, not
// the import. The retry is deliberate rather than eager: a feed that is genuinely down is refused
// by the read itself (an ordinary answer), so only a batch that never answered reaches this.
export const IMPORT_READ_RETRY: ImportReadRetry = { attempts: 2, delayMs: 800 };

const BATCH_FAILED_REASON = 'The reader could not read this batch of feeds';

const pause = (ms: number) => (ms > 0 ? new Promise(resolve => setTimeout(resolve, ms)) : Promise.resolve());

// A host that restarts answers with its own page rather than ours, so there is no sentence to
// repeat and the status alone would be meaningless to the reader: say what happened instead.
export function importReadFailureReason(status: number, serverError?: unknown): string {
  const said = typeof serverError === 'string' ? serverError.trim() : '';
  if (said) return said;
  if (status === 502 || status === 503 || status === 504) {
    return 'The reader restarted while reading this batch, so these feeds were not checked. Import the file again to add them.';
  }
  return `The reader could not read this batch (HTTP ${status}), so these feeds were not checked.`;
}

export async function readFeedsInBatches(
  feeds: ImportFeedRef[],
  readBatch: (feedUrls: string[]) => Promise<ImportReadResult[]>,
  onProgress: (progress: ImportReadProgress) => void = () => {},
  batchSize = IMPORT_READ_BATCH_SIZE,
  retry: ImportReadRetry = IMPORT_READ_RETRY,
): Promise<ImportReadOutcome> {
  const readable: string[] = [];
  const unread: ImportReadOutcome['unread'] = [];
  const total = feeds.length;
  const attempts = Math.max(1, retry.attempts);
  onProgress({ done: 0, total });

  for (let start = 0; start < total; start += batchSize) {
    const batch = feeds.slice(start, start + batchSize);
    const feedUrls = batch.map(feed => feed.feedUrl);
    const done = Math.min(start + batch.length, total);

    let results: ImportReadResult[] | null = null;
    let failure: unknown = null;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        results = await readBatch(feedUrls);
        break;
      } catch (error) {
        failure = error;
        if (attempt < attempts) await pause(retry.delayMs);
      }
    }

    // A batch that never answered costs its own feeds and nothing else: the batches already read
    // stay, and the rest are still worth reading. Naming this batch's feeds is how the reader
    // finds out which ones to try again.
    if (!results) {
      const reason =
        (failure instanceof Error && failure.message.trim()) || BATCH_FAILED_REASON;
      for (const feed of batch) unread.push({ feedUrl: feed.feedUrl, reason });
      onProgress({ done, total });
      continue;
    }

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
    onProgress({ done, total });
  }

  return { readable, unread };
}
