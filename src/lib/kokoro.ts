// The page's side of the Kokoro worker. The weights arrive from the model host on first load and
// the browser caches them afterwards; the model itself then stays warm for the session, so a
// later sentence costs synthesis and nothing else.
import type { KokoroDevice } from '../../lib/kokoroVoices';
import { createVoiceWorker } from './voiceWorker';

const worker = createVoiceWorker(
  () => new Worker(new URL('../workers/kokoro.worker.ts', import.meta.url), { type: 'module' }),
);

// Loads the model, reporting how far the download has come, and says which backend it settled
// on: the graphics card keeps up with a reading, the processor may not.
export async function prepareKokoro(onProgress?: (fraction: number) => void): Promise<KokoroDevice> {
  const reply = await worker.ask<{ device?: string }>({ type: 'prepare' }, onProgress);
  return reply.device === 'webgpu' ? 'webgpu' : 'wasm';
}

// Frees the model and drops the cached weights, so "remove" means what it says
export async function removeKokoro(): Promise<void> {
  await worker.ask({ type: 'remove' });
}

export async function synthesizeKokoro(voiceId: string, text: string): Promise<Blob> {
  const reply = await worker.ask<{ blob?: Blob }>({ type: 'synth', voiceId, text });
  if (!reply.blob) throw new Error('The Kokoro voice returned no audio.');
  return reply.blob;
}
