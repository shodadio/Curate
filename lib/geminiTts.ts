import { isGeminiTtsVoiceId, type GeminiTtsVoiceId } from './geminiVoices';

export interface GeminiTtsRequest {
  text: string;
  voice: GeminiTtsVoiceId;
}

const MAX_GEMINI_TTS_TEXT_LENGTH = 4000;

export function parseGeminiTtsRequest(value: unknown): GeminiTtsRequest | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (typeof body.text !== 'string' || !isGeminiTtsVoiceId(body.voice)) return null;

  const text = body.text.trim();
  if (!text || text.length > MAX_GEMINI_TTS_TEXT_LENGTH) return null;
  return { text, voice: body.voice };
}



const GEMINI_TTS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

export async function generateGeminiSpeech(
  apiKey: string,
  request: GeminiTtsRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<Uint8Array> {
  const response = await fetchImpl(GEMINI_TTS_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      model: GEMINI_TTS_MODEL,
      input: [{ type: 'user_input', content: [{ type: 'text', text: request.text }] }],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice: request.voice }] },
    }),
    signal: AbortSignal.timeout(40_000),
  });
  const payload = await response.json().catch(() => null) as {
    error?: { message?: unknown };
    steps?: Array<{ content?: Array<{ type?: unknown; data?: unknown }> }>;
  } | null;

  if (!response.ok) {
    const detail = typeof payload?.error?.message === 'string' ? `: ${payload.error.message}` : '';
    if (response.status === 403) {
      throw new Error(detail
        ? `Google TTS access was denied (403)${detail}`
        : 'Google TTS access was denied (403). Check the Gemini API key and project access.');
    }
    throw new Error(`Google TTS returned ${response.status}${detail || '.'}`);
  }

  let encodedAudio: string | null = null;
  for (const step of [...(payload?.steps || [])].reverse()) {
    const audioPart = [...(step.content || [])].reverse().find(part => part.type === 'audio' && typeof part.data === 'string');
    if (audioPart && typeof audioPart.data === 'string') {
      encodedAudio = audioPart.data;
      break;
    }
  }
  if (!encodedAudio) throw new Error('Google TTS returned no audio.');

  const audio = Buffer.from(encodedAudio, 'base64');
  if (audio.byteLength < 44 || audio.toString('ascii', 0, 4) !== 'RIFF' || audio.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Google TTS returned invalid WAV audio.');
  }
  return Uint8Array.from(audio);
}
