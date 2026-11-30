// Both neural voices run in a worker of their own, one for the whole session, so the model stays
// warm between sentences and the page stays responsive. This is the page's side of that
// conversation, shared by the Piper and Kokoro workers: a numbered request out, one reply per
// request, progress in between.

interface PendingRequest {
  resolve: (value: any) => void;
  reject: (reason: Error) => void;
  onProgress?: (fraction: number) => void;
}

export interface VoiceWorker {
  ask<T>(message: Record<string, unknown>, onProgress?: (fraction: number) => void): Promise<T>;
}

// `start` is called at most once, on the first request, so the worker's own script is fetched
// only when a neural voice is actually used. It has to be a `new Worker(new URL(…))` expression
// at the call site: the bundler finds workers by reading that expression, not by following args.
export function createVoiceWorker(start: () => Worker): VoiceWorker {
  let worker: Worker | null = null;
  let nextRequestId = 1;
  const pending = new Map<number, PendingRequest>();

  function getWorker(): Worker {
    if (worker) return worker;

    const started = start();

    started.addEventListener('message', (event: MessageEvent<any>) => {
      const data = event.data || {};
      const entry = pending.get(data.id);
      if (!entry) return;

      if (data.type === 'progress') {
        const total = Number(data.total) || 0;
        entry.onProgress?.(total > 0 ? Math.min(1, Number(data.loaded) / total) : 0);
        return;
      }

      pending.delete(data.id);
      if (data.type === 'error') {
        entry.reject(new Error(data.message || 'The downloaded voice failed.'));
        return;
      }
      entry.resolve(data);
    });

    started.addEventListener('error', () => {
      // A worker that dies takes every queued sentence with it: fail them rather than hang.
      const waiting = [...pending.values()];
      pending.clear();
      started.terminate();
      worker = null;
      for (const entry of waiting) entry.reject(new Error('The downloaded voice stopped responding.'));
    });

    worker = started;
    return started;
  }

  function ask<T>(message: Record<string, unknown>, onProgress?: (fraction: number) => void): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const id = nextRequestId;
      nextRequestId += 1;
      pending.set(id, { resolve, reject, onProgress });
      getWorker().postMessage({ ...message, id });
    });
  }

  return { ask };
}
