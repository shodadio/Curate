// Kokoro runs here for the same reason Piper does: a sentence is hundreds of milliseconds of
// solid compute, and on a device without a graphics card it is seconds. Doing that on the page
// would stall scrolling and taps mid-article.
import { KokoroTTS } from 'kokoro-js';
import { pcm16ToWavBytes } from '../../lib/wav';

const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';

interface KokoroRequest {
  id: number;
  type: 'prepare' | 'remove' | 'synth';
  voiceId?: string;
  text?: string;
}

const context = self as unknown as {
  addEventListener: (type: 'message', listener: (event: MessageEvent<KokoroRequest>) => void) => void;
  postMessage: (message: unknown) => void;
};

const reply = (message: Record<string, unknown>) => context.postMessage(message);

let model: KokoroTTS | null = null;
let loading: Promise<KokoroTTS> | null = null;
let device: 'webgpu' | 'wasm' = 'wasm';

// The graphics card is where Kokoro is quick enough to keep up with a reading. Without one the
// quantised model runs on the processor: a quarter of the download, several times slower.
async function chooseBackend(): Promise<{ device: 'webgpu' | 'wasm'; dtype: 'fp32' | 'q8' }> {
  const gpu = (navigator as unknown as { gpu?: { requestAdapter: (options?: unknown) => Promise<unknown> } }).gpu;
  if (gpu) {
    try {
      const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (adapter) return { device: 'webgpu', dtype: 'fp32' };
    } catch {
      // A refused adapter is a reason to use the processor, not to fail the reading
    }
  }
  return { device: 'wasm', dtype: 'q8' };
}

// Kokoro hands back floating point samples. The rest of the app — the player, the silence
// trimmer, the WAV writer — speaks 16-bit PCM, so the clip is converted here once rather than
// special-cased in three places above.
function toWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const pcm = new Int16Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index]));
    pcm[index] = Math.round(sample < 0 ? sample * 0x8000 : sample * 0x7fff);
  }
  return pcm16ToWavBytes(new Uint8Array(pcm.buffer), Math.round(sampleRate) || 24000, 1);
}

async function load(id: number): Promise<KokoroTTS> {
  const backend = await chooseBackend();
  device = backend.device;

  return KokoroTTS.from_pretrained(MODEL_ID, {
    device: backend.device,
    dtype: backend.dtype,
    progress_callback: (event: { status?: string; loaded?: number; total?: number }) => {
      if (event?.status === 'progress' && event.total) {
        reply({ id, type: 'progress', loaded: event.loaded || 0, total: event.total });
      }
    },
  });
}

// One load for the whole worker. A reading asks for the first sentence and the two ahead of it at
// once, and Listen asks for the voice and the first sentence together; without this each of those
// would fetch and build its own copy of the model.
function ensureModel(id: number): Promise<KokoroTTS> {
  if (model) return Promise.resolve(model);
  if (!loading) {
    loading = load(id).then(
      loaded => {
        model = loaded;
        loading = null;
        return loaded;
      },
      error => {
        loading = null;
        throw error;
      },
    );
  }
  return loading;
}

context.addEventListener('message', async event => {
  const request = event.data;
  if (!request || typeof request.id !== 'number') return;

  try {
    if (request.type === 'prepare') {
      await ensureModel(request.id);
      reply({ id: request.id, type: 'done', device });
      return;
    }

    if (request.type === 'remove') {
      const loaded = model as unknown as { model?: { dispose?: () => void } } | null;
      try {
        loaded?.model?.dispose?.();
      } catch {
        // An already-freed session is fine
      }
      model = null;
      // The library keeps the weights in the browser's cache, so removing the voice means
      // dropping that as well, otherwise the next choice of Kokoro downloads nothing and speaks.
      if (typeof caches !== 'undefined') {
        await caches.delete('transformers-cache').catch(() => false);
      }
      reply({ id: request.id, type: 'done' });
      return;
    }

    if (request.type === 'synth') {
      const ready = await ensureModel(request.id);
      const audio = await ready.generate(request.text || '', { voice: request.voiceId as never });
      const wav = toWav(audio.audio, audio.sampling_rate);
      reply({ id: request.id, type: 'audio', blob: new Blob([wav as unknown as BlobPart], { type: 'audio/wav' }) });
      return;
    }
  } catch (error: any) {
    reply({ id: request.id, type: 'error', message: error?.message || 'The Kokoro voice failed.' });
  }
});
