import type { GeminiTtsVoiceId } from '../../lib/geminiVoices';

export async function synthesizeGeminiSpeech(voice: GeminiTtsVoiceId, text: string): Promise<Blob> {
  const response = await fetch('/api/speech/gemini', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: unknown } | null;
    throw new Error(typeof payload?.error === 'string' ? payload.error : `Google TTS returned ${response.status}.`);
  }

  const audio = await response.blob();
  if (!audio.size) throw new Error('Google TTS returned no audio.');
  return audio;
}
