export interface ProviderPreset {
  name: string;
  url: string;
  model: string;
}

// One-click provider addresses: the popular OpenAI-compatible services, so a working setup
// starts with a name and a key rather than a copied URL and a guessed model ID.
export const CHAT_PROVIDER_PRESETS: ProviderPreset[] = [
  { name: 'OpenAI', url: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { name: 'DeepSeek', url: 'https://api.deepseek.com', model: 'deepseek-flash' },
  { name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
  { name: 'Groq', url: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b' },
  { name: 'Mistral', url: 'https://api.mistral.ai/v1', model: 'mistral-small-latest' },
];

// Matching needs a provider that serves embeddings; DeepSeek and Groq do not, so a preset
// for them there would only ever fail the test.
export const MATCHING_PROVIDER_PRESETS: ProviderPreset[] = [
  { name: 'OpenAI', url: 'https://api.openai.com/v1', model: 'text-embedding-3-small' },
  { name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', model: 'openai/text-embedding-3-small' },
  { name: 'Mistral', url: 'https://api.mistral.ai/v1', model: 'mistral-embed' },
];

// A model still sitting at one preset's default follows the next preset picked; a model the
// reader typed themselves is never overwritten.
export const PRESET_DEFAULT_MODELS = new Set(
  [...CHAT_PROVIDER_PRESETS, ...MATCHING_PROVIDER_PRESETS].map(preset => preset.model),
);

export function PresetChips({
  presets,
  value,
  label,
  onPick,
}: {
  presets: ProviderPreset[];
  value: string;
  label: string;
  onPick: (preset: ProviderPreset) => void;
}) {
  const current = value.trim().replace(/\/+$/, '');
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {presets.map(preset => {
        const selected = current === preset.url;
        return (
          <button
            key={preset.name}
            type="button"
            aria-pressed={selected}
            onClick={() => onPick(preset)}
            className={`px-2.5 py-1 text-xs rounded-lg border transition ${
              selected
                ? 'border-[#1c1a17] bg-[#1c1a17]/10 text-[#1c1a17] font-semibold'
                : 'border-[#c9bc9f] bg-transparent text-[#3f3a33] hover:border-[#1c1a17] hover:text-[#1c1a17]'
            }`}
          >
            {preset.name}
          </button>
        );
      })}
    </div>
  );
}
