export const GEMINI_TTS_VOICES = [
  { id: 'Kore', tone: 'Firm' },
  { id: 'Charon', tone: 'Informative' },
  { id: 'Aoede', tone: 'Breezy' },
  { id: 'Puck', tone: 'Upbeat' },
  { id: 'Zephyr', tone: 'Bright' },
  { id: 'Sulafat', tone: 'Warm' },
] as const;

export type GeminiTtsVoiceId = (typeof GEMINI_TTS_VOICES)[number]['id'];
export const GEMINI_TTS_DEFAULT_VOICE_ID: GeminiTtsVoiceId = 'Kore';

export function isGeminiTtsVoiceId(value: unknown): value is GeminiTtsVoiceId {
  return typeof value === 'string' && GEMINI_TTS_VOICES.some(voice => voice.id === value);
}
