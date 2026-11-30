// The page's side of the Piper worker: a voice downloaded once, kept on this origin, and spoken
// from a worker so the reading never blocks the page.
import { createVoiceWorker } from './voiceWorker';

const worker = createVoiceWorker(
  () => new Worker(new URL('../workers/piper.worker.ts', import.meta.url), { type: 'module' }),
);

// A downloaded voice needs a worker and this origin's private file system. Browsers without
// either keep the device voice rather than offering a download that cannot be kept.
export function piperSupported(): boolean {
  return typeof Worker !== 'undefined'
    && typeof navigator !== 'undefined'
    && typeof (navigator as any).storage?.getDirectory === 'function';
}

export async function storedPiperVoices(): Promise<string[]> {
  if (!piperSupported()) return [];
  const reply = await worker.ask<{ voices?: string[] }>({ type: 'stored' });
  return reply.voices || [];
}

export async function downloadPiperVoice(voiceId: string, onProgress?: (fraction: number) => void): Promise<void> {
  await worker.ask({ type: 'download', voiceId }, onProgress);
}

export async function removePiperVoice(voiceId: string): Promise<void> {
  await worker.ask({ type: 'remove', voiceId });
}

export async function synthesizePiper(voiceId: string, text: string): Promise<Blob> {
  const reply = await worker.ask<{ blob?: Blob }>({ type: 'synth', voiceId, text });
  if (!reply.blob) throw new Error('The downloaded voice returned no audio.');
  return reply.blob;
}
