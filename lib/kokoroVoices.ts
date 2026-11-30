// The Kokoro voices this app offers. One model speaks all of them, so choosing a voice costs a
// voice file rather than another download, and the licence is the model's own.
//
// Unlike the Piper catalogue there is no per-voice size to quote: the weights are shared, and
// their size depends on where they run — the quantised copy for a processor, the full copy for
// a graphics card.
export type KokoroDevice = 'webgpu' | 'wasm';

export interface KokoroVoice {
  id: string;
  label: string;
  accent: string;
  note: string;
}

export const KOKORO_VOICES: KokoroVoice[] = [
  {
    id: 'af_heart',
    label: 'Heart',
    accent: 'American English, female',
    note: 'the warmest of them',
  },
  {
    id: 'af_bella',
    label: 'Bella',
    accent: 'American English, female',
    note: 'brighter, a touch quicker',
  },
  {
    id: 'am_michael',
    label: 'Michael',
    accent: 'American English, male',
    note: 'steady and plain',
  },
  {
    id: 'bf_emma',
    label: 'Emma',
    accent: 'British English, female',
    note: 'the pick for British spelling',
  },
];

export const KOKORO_DEFAULT_VOICE_ID = KOKORO_VOICES[0].id;

// The graphics card gets the full model, which is what its runtime wants; without one the
// quantised copy runs on the processor, a quarter of the size and several times slower.
export const KOKORO_WEBGPU_DOWNLOAD_MB = 310;
export const KOKORO_WASM_DOWNLOAD_MB = 88;
// The speech runtime that runs the model, fetched once and kept afterwards
export const KOKORO_RUNTIME_DOWNLOAD_MB = 22;

export function findKokoroVoice(id: string): KokoroVoice {
  return KOKORO_VOICES.find(voice => voice.id === id) || KOKORO_VOICES[0];
}

// What the first load will cost on this device. `null` is a device that has not chosen yet,
// and the processor is the honest guess there because it is the floor.
export function kokoroDownloadMb(device: KokoroDevice | null): number {
  return (device === 'webgpu' ? KOKORO_WEBGPU_DOWNLOAD_MB : KOKORO_WASM_DOWNLOAD_MB) + KOKORO_RUNTIME_DOWNLOAD_MB;
}

// The backend the model will run on, from the one question that decides it: did this machine
// offer a graphics card? Its download size follows from the answer, so both the worker that
// loads the model and the screen that quotes the size ask it the same way.
export function kokoroDeviceFor(adapter: boolean): KokoroDevice {
  return adapter ? 'webgpu' : 'wasm';
}

// Which copy this machine will actually fetch, asked before the download starts so the size can
// be quoted honestly. No graphics card, a refused adapter and a browser that throws all fall
// back to the processor, which is the same floor the worker lands on.
export async function detectKokoroDevice(
  machine: { gpu?: unknown } | undefined = (globalThis as { navigator?: { gpu?: unknown } }).navigator,
): Promise<KokoroDevice> {
  const gpu = machine?.gpu as { requestAdapter?: (options?: unknown) => Promise<unknown> } | undefined;
  if (typeof gpu?.requestAdapter !== 'function') return 'wasm';
  try {
    return kokoroDeviceFor(Boolean(await gpu.requestAdapter({ powerPreference: 'high-performance' })));
  } catch {
    return 'wasm';
  }
}
