import { useEffect, useState } from 'react';
import {
  type ComponentType,
  type Dispatch,
  type MouseEvent,
  type RefObject,
  type SetStateAction,
} from 'react';
import {
  Activity, ArrowLeft, ArrowRight, BarChart3, ChevronDown, GraduationCap, HardDrive,
  Sliders, Sparkles, Tags, TriangleAlert, Volume2,
} from 'lucide-react';

import { BuildIdentity } from '../components/BuildIdentity';
import { DoseRow } from '../components/DoseRow';
import { InterestsEditor } from '../components/InterestsEditor';
import { ModelField } from '../components/ModelField';
import {
  CHAT_PROVIDER_PRESETS,
  MATCHING_PROVIDER_PRESETS,
  PRESET_DEFAULT_MODELS,
  PresetChips,
} from '../components/ProviderPresets';
import { ProviderTestButton } from '../components/ProviderTestButton';
import { ReadAloudSettings } from '../components/ReadAloudSettings';
import { SettingsSection } from '../components/SettingsSection';
import type { GeminiTtsVoiceId } from '../../lib/geminiVoices';
import type { SpeechEngine, VoiceDownloadState } from '../../lib/readAloud';
import { resolveSpeechVoice, speechVoiceChoices } from '../../lib/speech';
import type { StorageReport } from '../../lib/storageHealth';
import { bucketLine, formatGbp, formatUsd, monthTokensLine, rateNote, type UsageBucketView } from '../../lib/usageView';
import { summarizeWeek } from '../../lib/weeklyReview';
import type { InterestSet } from '../interests';
import { useAutoBackup } from '../useAutoBackup';
import type { ReadingSignals, SemanticFeedbackItem, SemanticSummary, SourceItem, TabId, UsageStats } from '../types';
import { useSettingsScreen } from './useSettingsScreen';

export type SettingsSectionId = 'edition' | 'listening-ai' | 'reading' | 'library' | 'danger';

const SETTINGS_SECTIONS: Array<{
  id: SettingsSectionId;
  title: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  {
    id: 'edition',
    title: 'Edition',
    description: 'Daily size, focus and weekly review',
    icon: Sliders,
  },
  {
    id: 'listening-ai',
    title: 'Listening and AI',
    description: 'Read aloud, AI writing and matching',
    icon: Volume2,
  },
  {
    id: 'reading',
    title: 'Reading preferences',
    description: 'Votes, interests and serendipity',
    icon: Tags,
  },
  {
    id: 'library',
    title: 'Library and backup',
    description: 'Backups, storage and this build',
    icon: HardDrive,
  },
  {
    id: 'danger',
    title: 'Danger',
    description: 'Reset sources, preferences or everything',
    icon: TriangleAlert,
  },
];

interface SettingsScreenProps {
  requestedSection?: SettingsSectionId | null;
  onRequestedSectionHandled?: () => void;
  autoBackup: ReturnType<typeof useAutoBackup>;
  sources: SourceItem[];
  showDigestSettings: boolean;
  setShowDigestSettings: Dispatch<SetStateAction<boolean>>;
  pendingReset: boolean;
  setPendingReset: Dispatch<SetStateAction<boolean>>;
  restoreError: string | null;
  restoreInputRef: RefObject<HTMLInputElement | null>;
  storageReport: StorageReport | null;
  usageStats: UsageStats | null;
  showToast: (message: string, actionLabel?: string, onAction?: () => void, actionIcon?: ComponentType<{ className?: string }>) => void;
  setActiveTab: (tab: TabId) => void;
  lastTabBeforeSettingsRef: RefObject<'today' | 'saved' | 'sources' | 'feeds'>;
  tabLabels: Record<'today' | 'saved' | 'sources' | 'feeds', string>;
  aiProvider: string;
  setAiProvider: Dispatch<SetStateAction<string>>;
  aiModel: string;
  setAiModel: Dispatch<SetStateAction<string>>;
  aiBaseUrl: string;
  setAiBaseUrl: Dispatch<SetStateAction<string>>;
  customApiKey: string;
  setCustomApiKey: Dispatch<SetStateAction<string>>;
  embeddingProvider: string;
  setEmbeddingProvider: Dispatch<SetStateAction<string>>;
  embeddingApiKey: string;
  setEmbeddingApiKey: Dispatch<SetStateAction<string>>;
  embeddingBaseUrl: string;
  setEmbeddingBaseUrl: Dispatch<SetStateAction<string>>;
  embeddingModel: string;
  setEmbeddingModel: Dispatch<SetStateAction<string>>;
  embeddingKeyMatchesChatProvider: boolean;
  serverGeminiAvailable: boolean;
  semanticServiceReady: boolean;
  semanticSummary: SemanticSummary | null;
  serendipityDial: number;
  setSerendipityDial: Dispatch<SetStateAction<number>>;
  itemCount: number;
  setItemCount: Dispatch<SetStateAction<number>>;
  interests: InterestSet;
  setInterests: Dispatch<SetStateAction<InterestSet>>;
  interestSuggestions: string[];
  signals: ReadingSignals;
  setSignals: Dispatch<SetStateAction<ReadingSignals>>;
  semanticFeedback: SemanticFeedbackItem[];
  setSemanticFeedback: Dispatch<SetStateAction<SemanticFeedbackItem[]>>;
  hasReadingProfile: boolean;
  speechEngine: SpeechEngine;
  setSpeechEngine: Dispatch<SetStateAction<SpeechEngine>>;
  speechRate: number;
  setSpeechRate: Dispatch<SetStateAction<number>>;
  speechVoiceUri: string;
  setSpeechVoiceUri: Dispatch<SetStateAction<string>>;
  speechVoiceOptions: ReturnType<typeof speechVoiceChoices>;
  automaticSpeechVoice: ReturnType<typeof resolveSpeechVoice>;
  jamiePremiumSpeechVoice: ReturnType<typeof resolveSpeechVoice>;
  geminiVoiceId: GeminiTtsVoiceId;
  setGeminiVoiceId: Dispatch<SetStateAction<GeminiTtsVoiceId>>;
  piperVoiceId: string;
  setPiperVoiceId: Dispatch<SetStateAction<string>>;
  piperDownloadState: VoiceDownloadState;
  loadingDigest: boolean;
  setRebuildTick: Dispatch<SetStateAction<number>>;
  checkStartupServices: () => void;
  startupApiStatus: 'checking' | 'healthy' | 'issue';
  startupApiMessage: string;
  showWeeklyReviewModal: boolean;
  setShowWeeklyReviewModal: Dispatch<SetStateAction<boolean>>;
  weeklyRecent: ReturnType<typeof summarizeWeek>['recent'];
  totalWeeklyMinutes: number;
  topWeeklyTopic: string | null;
  freeStorageSpace: () => void;
  generateDigest: (options?: { fresh?: boolean }) => Promise<void>;
  resetAllSources: () => void;
  resetReadingPreferences: () => void;
  factoryReset: () => void;
  handleExportBackup: () => Promise<void>;
  handleRestoreBackup: (file: File) => Promise<void>;
  handlePreviewSpeech: () => void;
  handleDownloadPiperVoice: () => Promise<void>;
  handleRemovePiperVoice: () => Promise<void>;
  openSetupWizard: () => void;
  handleExternalClick: (event: MouseEvent<HTMLAnchorElement>, url?: string | null) => boolean;
  formatBytes: (bytes: number) => string;
}

// The settings page: preferences, provider keys, usage and the library actions. The preferences
// themselves belong to the app, because the digest engine reads them too; the page owns only the
// debugging flag and the dose it shows.
export function SettingsScreen({
  requestedSection,
  onRequestedSectionHandled,
  showDigestSettings,
  setShowDigestSettings,
  pendingReset,
  setPendingReset,
  restoreError,
  restoreInputRef,
  storageReport,
  usageStats,
  showToast,
  setActiveTab,
  lastTabBeforeSettingsRef,
  tabLabels,
  aiProvider,
  setAiProvider,
  aiModel,
  setAiModel,
  aiBaseUrl,
  setAiBaseUrl,
  customApiKey,
  setCustomApiKey,
  embeddingProvider,
  setEmbeddingProvider,
  embeddingApiKey,
  setEmbeddingApiKey,
  embeddingBaseUrl,
  setEmbeddingBaseUrl,
  embeddingModel,
  setEmbeddingModel,
  embeddingKeyMatchesChatProvider,
  serverGeminiAvailable,
  semanticServiceReady,
  semanticSummary,
  serendipityDial,
  setSerendipityDial,
  itemCount,
  setItemCount,
  interests,
  setInterests,
  interestSuggestions,
  signals,
  setSignals,
  autoBackup,
  sources,
  semanticFeedback,
  setSemanticFeedback,
  hasReadingProfile,
  speechEngine,
  setSpeechEngine,
  speechRate,
  setSpeechRate,
  speechVoiceUri,
  setSpeechVoiceUri,
  speechVoiceOptions,
  automaticSpeechVoice,
  jamiePremiumSpeechVoice,
  geminiVoiceId,
  setGeminiVoiceId,
  piperVoiceId,
  setPiperVoiceId,
  piperDownloadState,
  loadingDigest,
  setRebuildTick,
  checkStartupServices,
  startupApiStatus,
  startupApiMessage,
  showWeeklyReviewModal,
  setShowWeeklyReviewModal,
  weeklyRecent,
  totalWeeklyMinutes,
  topWeeklyTopic,
  freeStorageSpace,
  generateDigest,
  resetAllSources,
  resetReadingPreferences,
  factoryReset,
  handleExportBackup,
  handleRestoreBackup,
  handlePreviewSpeech,
  handleDownloadPiperVoice,
  handleRemovePiperVoice,
  openSetupWizard,
  handleExternalClick,
  formatBytes,
}: SettingsScreenProps) {
  const { showDiagnostics, currentDose } = useSettingsScreen(itemCount);
  const [activeSection, setActiveSection] = useState<SettingsSectionId | null>(requestedSection ?? null);
  useEffect(() => {
    if (!requestedSection) return;
    setActiveSection(requestedSection);
    onRequestedSectionHandled?.();
  }, [requestedSection, onRequestedSectionHandled]);
  const focusedSection = activeSection
    ? SETTINGS_SECTIONS.find(section => section.id === activeSection) ?? null
    : null;
  const FocusedSectionIcon = focusedSection?.icon ?? null;

  return (
<div className="-mt-3 sm:-mt-4 no-sideways paper-panels flex flex-col gap-4 animate-fade-in">
  <div className="flex items-start justify-between gap-3 paper-rule-bottom pb-4">
    <div>
      <h2 className="font-serif text-[1.6rem] font-semibold leading-tight text-ink">Settings</h2>
      <p className="mt-1 text-[12px] text-ink-muted">Preferences &amp; library</p>
    </div>
    <button
      type="button"
      onClick={() => setActiveTab(lastTabBeforeSettingsRef.current)}
      aria-label={`Close settings and return to ${tabLabels[lastTabBeforeSettingsRef.current]}`}
      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-[12px] font-medium text-ink-soft transition hover:text-ink"
    >
      <ArrowLeft className="w-3.5 h-3.5" />
      <span>Close settings</span>
    </button>
  </div>

  {activeSection === null ? (
    <nav aria-label="Settings sections" className="flex flex-col gap-3">
      {SETTINGS_SECTIONS.map(({ id, title, description, icon: Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => setActiveSection(id)}
          className="flex w-full items-start gap-3 border border-line-soft bg-panel px-4 py-4 text-left transition hover:border-line-deep hover:bg-surface"
        >
          <span className="mt-0.5 shrink-0 text-ink"><Icon className="w-4 h-4" /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-serif text-[1.05rem] font-semibold leading-tight text-ink [overflow-wrap:break-word]">{title}</span>
            <span className="mt-1 block text-xs leading-snug text-ink-muted [overflow-wrap:break-word]">{description}</span>
          </span>
          <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
        </button>
      ))}
    </nav>
  ) : (
    <div className="flex flex-col gap-4">
      {focusedSection && (
        <div className="flex flex-wrap items-start justify-between gap-3 paper-rule-bottom pb-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="mt-0.5 shrink-0 text-ink">
              {FocusedSectionIcon && <FocusedSectionIcon className="w-4 h-4" />}
            </span>
            <div>
              <h3 className="font-serif text-[1.3rem] font-semibold leading-tight text-ink [overflow-wrap:break-word]">{focusedSection.title}</h3>
              <p className="mt-1 text-xs leading-snug text-ink-muted [overflow-wrap:break-word]">{focusedSection.description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveSection(null)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-[12px] font-medium text-ink-soft transition hover:text-ink"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All settings</span>
          </button>
        </div>
      )}

  {activeSection === 'edition' && (
    <>
  <SettingsSection
    defaultOpen
    icon={<Sliders className="w-4 h-4" />}
    title="Today’s edition"
    meta={`${currentDose.label}, ${itemCount} stories`}
  >
    <p className="text-xs leading-relaxed text-ink-muted">
      Choose the size and focus of the edition Curator builds for you.
    </p>
    <button
      type="button"
      onClick={() => setShowDigestSettings(true)}
      aria-haspopup="dialog"
      aria-expanded={showDigestSettings}
      className="inline-flex min-h-11 items-center rounded-xl border border-line-strong px-3.5 text-xs font-semibold text-ink-soft transition hover:border-ink hover:text-ink"
    >
      Edit edition preferences
    </button>
  </SettingsSection>

  {/* Weekly Reading Activity Summary in Settings */}
  <SettingsSection
    defaultOpen
    icon={<BarChart3 className="w-4 h-4" />}
    title="Weekly retrospective"
    meta={`${totalWeeklyMinutes}m, ${weeklyRecent.length} ${weeklyRecent.length === 1 ? 'article' : 'articles'}`}
  >
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-xs text-ink-muted">Past 7 days</span>
      <button
        type="button"
        onClick={() => setShowWeeklyReviewModal(true)}
        className="px-3.5 py-1.5 rounded-xl bg-ink/10 border border-line-strong text-ink hover:bg-ink/10 transition text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
      >
        <span>Open full review</span>
        <ArrowRight className="w-3 h-3" />
      </button>
    </div>

    <div className="grid grid-cols-3 gap-3">
      <div className="p-3 rounded-xl bg-well border border-line text-center">
        <span className="text-xs text-ink-muted block mb-0.5">Time spent</span>
        <span className="text-base font-bold text-ink">{totalWeeklyMinutes}m</span>
      </div>
      <div className="p-3 rounded-xl bg-well border border-line text-center">
        <span className="text-xs text-ink-muted block mb-0.5">Finished</span>
        <span className="text-base font-bold text-ink">{weeklyRecent.length}</span>
      </div>
      <div className="p-3 rounded-xl bg-well border border-line text-center truncate">
        <span className="text-xs text-ink-muted block mb-0.5">Focus</span>
        <span className="text-xs font-bold text-ink block leading-tight whitespace-normal">{topWeeklyTopic}</span>
      </div>
    </div>
  </SettingsSection>
    </>
  )}

  {activeSection === 'listening-ai' && (
    <>
  {/* Server-side request tally: plumbing, and only shown with the debug flag on */}
  {showDiagnostics && (
  <details className="group space-y-4 border border-line-soft bg-panel p-5 open:border-line-deep">
    <summary className="flex items-start justify-between gap-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
      <div>
        <h3 className="text-sm font-semibold text-ink-soft flex items-center gap-2">
          <Activity className="w-4 h-4 text-ink" />
          <span>Server activity</span>
          <ChevronDown className="w-3.5 h-3.5 text-ink-muted transition-transform group-open:rotate-180" />
        </h3>
        <p className="text-xs text-ink-muted mt-0.5">
          Every request Curator has made, counted on the server. Kept for {usageStats?.retentionDays ?? 120} days. Open for the tally and cost estimate.
        </p>
      </div>
    </summary>

    <div className="space-y-2">
      {([
        ['Today', usageStats?.today],
        ['Last 7 days', usageStats?.week],
        ['Last 30 days', usageStats?.month],
      ] as Array<[string, UsageBucketView | undefined]>).map(([label, bucket]) => (
        <div key={label} className="p-3 rounded-xl bg-well border border-line flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-ink-soft">{label}</div>
            <div className="text-xs text-ink-muted mt-0.5 break-words">
              {bucketLine(bucket)}
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-sm font-semibold text-ink">
              {bucket ? `£${formatGbp(bucket.gbp)}` : '—'}
            </div>
            <div className="text-xs text-ink-muted">
              {bucket ? `$${formatUsd(bucket.usd)}` : ''}
            </div>
          </div>
        </div>
      ))}
    </div>

    {monthTokensLine(usageStats?.month) && (
      <p className="text-xs text-ink-muted">{monthTokensLine(usageStats?.month)}</p>
    )}

    <p className="text-xs text-ink-muted leading-relaxed">
      {rateNote({ rates: usageStats?.rates, usdPerGbp: usageStats?.usdPerGbp, peakNow: usageStats?.peakNow })}
    </p>

    <p className="text-xs text-ink-muted">
      Counted inside the server container, so it survives app restarts but starts fresh on a redeploy.
    </p>
  </details>
  )}

  <ReadAloudSettings
    defaultOpen
    engine={speechEngine}
    onEngineChange={setSpeechEngine}
    rate={speechRate}
    onRateChange={setSpeechRate}
    deviceVoiceUri={speechVoiceUri}
    onDeviceVoiceChange={setSpeechVoiceUri}
    deviceVoices={speechVoiceOptions}
    automaticVoice={automaticSpeechVoice}
    jamieVoice={jamiePremiumSpeechVoice}
    piperVoiceId={piperVoiceId}
    onPiperVoiceChange={setPiperVoiceId}
    piperState={piperDownloadState}
    onPiperDownload={handleDownloadPiperVoice}
    onPiperRemove={handleRemovePiperVoice}
    geminiVoiceId={geminiVoiceId}
    onGeminiVoiceChange={setGeminiVoiceId}
    onPreview={handlePreviewSpeech}
  />

  {/* Provider-configurable AI services */}
  <SettingsSection
    id="provider-settings"
    icon={<Sparkles className="w-4 h-4" />}
    title="Connect an AI service"
    meta="Optional"
  >
    <div
      role={startupApiStatus === 'issue' ? 'alert' : 'status'}
      aria-live={startupApiStatus === 'issue' ? 'assertive' : 'polite'}
      className={`rounded-xl border px-3 py-2 text-xs leading-relaxed space-y-1 ${
        startupApiStatus === 'issue'
          ? 'border-line-strong bg-surface text-ink'
          : startupApiStatus === 'healthy'
            ? 'border-ink bg-surface text-ink'
            : 'border-line bg-well text-ink-muted'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full shrink-0 ${
            startupApiStatus === 'issue' ? 'bg-ink' : startupApiStatus === 'healthy' ? 'bg-ink' : 'bg-ink-placeholder animate-pulse'
          }`} />
          {startupApiStatus === 'checking' ? 'Checking server and APIs' : startupApiStatus === 'healthy' ? 'Server and API check passed' : 'Server or API needs attention'}
        </span>
        <button
          type="button"
          onClick={() => void checkStartupServices()}
          disabled={startupApiStatus === 'checking'}
          className="shrink-0 underline underline-offset-2 disabled:opacity-50"
        >
          {startupApiStatus === 'checking' ? 'Checking…' : 'Check again'}
        </button>
      </div>
      <p>{startupApiMessage}</p>
      <p className="text-xs opacity-75">A check sends one small request to your provider and may incur a charge.</p>
    </div>

    {/* Digest writing: the provider that writes the digest copy */}
    <div className="space-y-3 rounded-2xl border border-line-soft bg-well p-4">
      <h4 className="text-[12px] font-semibold text-ink-muted">Digest writing</h4>

      {(() => {
        const chatKey = customApiKey.trim();
        const usesServerGemini = aiProvider === 'gemini' && serverGeminiAvailable;
        const hasChatKey = Boolean(chatKey) || usesServerGemini;
        const providerConfigured = aiProvider !== 'openai-compatible' || Boolean(aiBaseUrl.trim() && aiModel.trim());
        const masked = chatKey ? `••••${chatKey.slice(-4)}` : '';

        let heading = 'API key not active';
        let detail = 'No key saved — digests use the built-in engine.';
        let tone = 'border-line-strong bg-surface text-ink';

        if (aiProvider === 'deterministic') {
          heading = 'Built-in engine';
          detail = 'No API key in use. Nothing is sent to an external service.';
          tone = 'border-line bg-well text-ink-muted';
        } else if (!hasChatKey) {
          heading = 'API key not active';
          detail = 'No key saved yet — the built-in engine keeps writing your digest.';
        } else if (!providerConfigured) {
          heading = 'API key saved, provider incomplete';
          detail = `The key (${masked || 'server'}) is stored, but the provider URL and model are missing.`;
        } else {
          heading = 'API key active';
          detail = usesServerGemini
            ? 'Using the server’s GEMINI_API_KEY for digests.'
            : `Key saved in this browser (${masked}), sent only with your requests.`;
          tone = 'border-ink bg-surface text-ink';
        }

        return (
          <div className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${tone}`}>
            <span className="font-semibold">{heading}.</span> {detail}
          </div>
        );
      })()}

      <div>
        <label className="block text-xs font-medium text-ink-soft mb-1.5">Service</label>
        <select
          value={aiProvider}
          onChange={e => setAiProvider(e.target.value)}
          className="w-full bg-paper border border-line rounded-xl px-3 py-2 text-xs text-ink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus:border-amber cursor-pointer"
        >
          <option value="deterministic">Built-in (no external AI)</option>
          <option value="openai-compatible">OpenAI or compatible service</option>
          <option value="anthropic">Anthropic</option>
          <option value="gemini">Google Gemini</option>
        </select>
      </div>

      {aiProvider === 'openai-compatible' && (
        <div>
          <label className="block text-xs font-medium text-ink-soft mb-1.5">Provider URL</label>
          <input
            type="url"
            value={aiBaseUrl}
            onChange={e => setAiBaseUrl(e.target.value)}
            placeholder="https://api.openai.com/v1"
            className="w-full bg-paper border border-line rounded-xl px-3 py-2 text-xs text-ink-soft font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus:border-amber"
          />
          <p className="text-xs text-ink-muted mt-1">Pick a provider below, or paste your own HTTPS API URL.</p>
          <div className="mt-2">
            <PresetChips
              presets={CHAT_PROVIDER_PRESETS}
              value={aiBaseUrl}
              label="Popular digest writing providers"
              onPick={preset => {
                setAiBaseUrl(preset.url);
                setAiModel(current => (
                  !current.trim() || PRESET_DEFAULT_MODELS.has(current.trim()) ? preset.model : current
                ));
              }}
            />
          </div>
        </div>
      )}

      {aiProvider !== 'deterministic' && (
        <>
          <ModelField
            label="Model name"
            value={aiModel}
            onChange={setAiModel}
            placeholder={aiProvider === 'openai-compatible' ? 'e.g. gpt-4o-mini or provider model ID' : aiProvider === 'anthropic' ? 'e.g. claude-3-5-sonnet-20241022' : 'e.g. gemini-2.5-flash'}
            provider={aiProvider}
            apiKey={customApiKey}
            baseUrl={aiBaseUrl}
            kind="chat"
          />
          <div>
            <label className="block text-xs font-medium text-ink-soft mb-1.5">Provider API key</label>
            <input
              type="password"
              value={customApiKey}
              onChange={e => setCustomApiKey(e.target.value)}
              placeholder="Your provider API key"
              className="w-full bg-paper border border-line rounded-xl px-3 py-2 text-xs text-ink-soft font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus:border-amber"
            />
            <p className="text-xs text-ink-muted mt-1">Stored in this browser, then forwarded only to your provider.</p>
          </div>

          <ProviderTestButton
            kind="chat"
            provider={aiProvider}
            apiKey={customApiKey}
            baseUrl={aiBaseUrl}
            model={aiModel}
            disabled={loadingDigest}
          />
        </>
      )}

      <button
        type="button"
        onClick={() => {
          generateDigest({ fresh: true });
          showToast('Writing service applied — refreshing your digest');
        }}
        disabled={loadingDigest}
        className="w-full px-4 py-2 text-xs font-semibold rounded-xl bg-ink/10 border border-line-strong text-ink hover:bg-ink/10 transition disabled:opacity-50"
      >
        Save &amp; rebuild today’s edition
      </button>
    </div>

    {/* Deeper matching: optional embeddings that sharpen ranking, configured apart */}
    <div className="space-y-3 rounded-2xl border border-line-soft bg-well p-4">
      <h4 className="text-[12px] font-semibold text-ink-muted">Deeper matching</h4>

      <div>
        <label htmlFor="topic-matching-service" className="block text-xs font-medium text-ink-soft mb-1.5">Service</label>
        <select
          id="topic-matching-service"
          value={embeddingProvider}
          onChange={e => {
            const nextProvider = e.target.value;
            setEmbeddingProvider(nextProvider);
            setEmbeddingModel(current => {
              if (current === 'text-embedding-3-small' || current === 'gemini-embedding-001') {
                return nextProvider === 'gemini' ? 'gemini-embedding-001' : 'text-embedding-3-small';
              }
              return current;
            });
          }}
          className="w-full bg-paper border border-line rounded-xl px-3 py-2 text-xs text-ink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus:border-amber cursor-pointer"
        >
          <option value="openai-compatible">
            {`OpenAI or compatible service${(embeddingApiKey.trim() || (embeddingKeyMatchesChatProvider && customApiKey.trim())) ? '' : ' (needs a key)'}`}
          </option>
          <option value="gemini">
            {`Google Gemini${(embeddingApiKey.trim() || (embeddingKeyMatchesChatProvider && customApiKey.trim()) || serverGeminiAvailable) ? '' : ' (needs a key)'}`}
          </option>
          <option value="none">Off — use built-in matching</option>
        </select>
        <p className="text-xs text-ink-muted mt-1">Matches by meaning, not just shared words.</p>
        {(() => {
          const hasEmbeddingKey = Boolean(embeddingApiKey.trim() || (embeddingKeyMatchesChatProvider && customApiKey.trim()));
          const hasEmbeddingBase = Boolean(embeddingBaseUrl.trim() || (embeddingKeyMatchesChatProvider && aiBaseUrl.trim()));
          const embeddingActive =
            embeddingProvider === 'gemini'
              ? Boolean(hasEmbeddingKey || serverGeminiAvailable)
              : embeddingProvider === 'openai-compatible'
                ? Boolean(hasEmbeddingKey && hasEmbeddingBase)
                : false;
          const serviceName = embeddingProvider === 'gemini' ? 'Google Gemini' : 'OpenAI-compatible service';
          return (
            <p className={`text-xs mt-1 font-medium ${embeddingActive ? 'text-ink' : 'text-ink'}`}>
              {embeddingProvider === 'none'
                ? 'Currently matching with: Built-in engine (no key needed).'
                : embeddingActive
                  ? `Currently matching with: ${serviceName}.`
                  : `Currently matching with: Built-in engine — ${serviceName} has no working key yet.`}
            </p>
          );
        })()}
      </div>

      {embeddingProvider === 'openai-compatible' && (
        <>
          <div>
            <label className="block text-xs font-medium text-ink-soft mb-1.5">Provider URL</label>
            <input
              type="url"
              value={embeddingBaseUrl}
              onChange={e => setEmbeddingBaseUrl(e.target.value)}
              placeholder="https://api.openai.com/v1"
              className="w-full bg-paper border border-line rounded-xl px-3 py-2 text-xs text-ink-soft font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus:border-amber"
            />
            <p className="text-xs text-ink-muted mt-1">Pick a provider below, or paste your own HTTPS API URL.</p>
            <div className="mt-2">
              <PresetChips
                presets={MATCHING_PROVIDER_PRESETS}
                value={embeddingBaseUrl}
                label="Popular matching providers"
                onPick={preset => {
                  setEmbeddingBaseUrl(preset.url);
                  setEmbeddingModel(current => (
                    !current.trim() || PRESET_DEFAULT_MODELS.has(current.trim()) ? preset.model : current
                  ));
                }}
              />
            </div>
          </div>
          <ModelField
            label="Matching model name"
            value={embeddingModel}
            onChange={setEmbeddingModel}
            placeholder="text-embedding-3-small"
            provider={embeddingProvider}
            apiKey={embeddingApiKey || (embeddingKeyMatchesChatProvider ? customApiKey : '')}
            baseUrl={embeddingBaseUrl || (embeddingKeyMatchesChatProvider ? aiBaseUrl : '')}
            kind="embedding"
          />
        </>
      )}

      {embeddingProvider === 'gemini' && (
        <div>
          <label className="block text-xs font-medium text-ink-soft mb-1.5">Matching model name</label>
          <input
            type="text"
            value={embeddingModel}
            onChange={e => setEmbeddingModel(e.target.value)}
            placeholder="gemini-embedding-001"
            className="w-full bg-paper border border-line rounded-xl px-3 py-2 text-xs text-ink-soft font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus:border-amber"
          />
        </div>
      )}

      {embeddingProvider !== 'none' && (
        <div>
          <label className="block text-xs font-medium text-ink-soft mb-1.5">Provider API key (optional)</label>
          <input
            type="password"
            value={embeddingApiKey}
            onChange={e => setEmbeddingApiKey(e.target.value)}
            placeholder="Optional — blank reuses the chat key"
            className="w-full bg-paper border border-line rounded-xl px-3 py-2 text-xs text-ink-soft font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus:border-amber"
          />
          <p className="text-xs text-ink-muted mt-1">Stored in this browser. HTTPS only.</p>
        </div>
      )}

      {embeddingProvider !== 'none' && (
        <ProviderTestButton
          kind="embedding"
          provider={embeddingProvider}
          apiKey={embeddingApiKey || (embeddingKeyMatchesChatProvider ? customApiKey : '')}
          baseUrl={embeddingBaseUrl || (embeddingKeyMatchesChatProvider ? aiBaseUrl : '')}
          model={embeddingModel}
          disabled={loadingDigest}
        />
      )}

      {embeddingProvider !== 'none' && (
        <button
          type="button"
          onClick={() => {
            generateDigest({ fresh: true });
            showToast('Matching service applied — re-ranking your digest');
          }}
          disabled={loadingDigest}
          className="w-full px-4 py-2 text-xs font-semibold rounded-xl bg-ink/10 border border-line-strong text-ink hover:bg-ink/10 transition disabled:opacity-50"
        >
          Save &amp; re-rank today’s stories
        </button>
      )}
    </div>
  </SettingsSection>
    </>
  )}

  {activeSection === 'reading' && (
    <>
  {/* Browser-local semantic reading profile */}
  <SettingsSection
    defaultOpen
    icon={<Sliders className="w-4 h-4" />}
    title="Your reading preferences"
    meta={`${semanticFeedback.length}/40 votes`}
  >
    {/* How each edition is built: the same two controls that sit behind the pill on
        Today, gathered here where a reader looks for a preference rather than a view. */}
    <div className="space-y-4 rounded-2xl border border-line-soft bg-well p-4">
      <div>
        <span className="block text-xs font-medium text-ink-soft mb-2">Stories per edition</span>
        <DoseRow ariaLabel={'Stories per edition in settings'} itemCount={itemCount} onPick={setItemCount} />
      </div>
      <div>
        <label htmlFor="serendipity-slider-settings" className="flex items-baseline justify-between text-xs font-medium text-ink-soft">
          <span>Serendipity</span>
          <span className="font-semibold text-ink tabular-nums">{serendipityDial}%</span>
        </label>
        <input
          id="serendipity-slider-settings"
          type="range"
          min="0"
          max="100"
          value={serendipityDial}
          onChange={event => setSerendipityDial(Number(event.target.value))}
          aria-valuetext={`${serendipityDial}% outside your usual interests`}
          className="mt-2 w-full accent-amber cursor-pointer"
        />
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">{loadingDigest ? 'Rebuilding your edition…' : 'of the edition comes from outside your usual interests'}</p>
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-ink-muted">
        {semanticFeedback.filter(item => item.vote === 'like').length} liked, {semanticFeedback.filter(item => item.vote === 'dislike').length} disliked
      </p>
      {(semanticFeedback.length > 0 || signals.moreIds.length > 0 || signals.lessIds.length > 0) && (
        <button
          type="button"
          onClick={() => {
            if (!pendingReset) {
              setPendingReset(true);
              showToast('Tap Reset again to confirm — this clears your votes and signals');
              return;
            }
            setPendingReset(false);
            setSemanticFeedback([]);
            setSignals({ moreTopics: [], lessTopics: [], moreIds: [], lessIds: [], more: [], less: [] });
            // Rebuild after the cleared state has landed, so the request carries the
            // emptied profile rather than the votes it just removed.
            setRebuildTick(tick => tick + 1);
            showToast('Reading preferences reset');
          }}
          className={`text-xs transition shrink-0 ${
            pendingReset
              ? 'text-ink font-semibold'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          {pendingReset ? 'Tap again to confirm reset' : 'Reset profile'}
        </button>
      )}
    </div>

    <button
      type="button"
      onClick={openSetupWizard}
      className="w-full px-3 py-2 rounded-xl bg-well border border-line text-xs font-medium text-ink hover:border-ink hover:text-ink transition flex items-center justify-center gap-1.5"
    >
      <GraduationCap className="w-3.5 h-3.5" />
      <span>{semanticFeedback.length > 0 ? 'Teach Curator with more articles' : 'Teach Curator with articles'}</span>
    </button>

    <div className="p-3 rounded-xl bg-well border border-line text-xs text-ink-soft">
      <div className="flex items-center gap-2 font-medium">
        <span className={`w-2 h-2 rounded-full ${embeddingProvider === 'none' || semanticServiceReady ? 'bg-ink' : 'bg-ink'}`} />
        {embeddingProvider === 'none'
          ? 'Built-in topic matching is active'
          : semanticServiceReady
            ? `Built-in matching + ${embeddingProvider === 'gemini' ? 'Google Gemini' : 'external'} topic matching`
            : 'Built-in matching — add a service key for richer matching'}
      </div>
      {semanticSummary && (
        <p className="text-xs text-ink-muted mt-2">
          Last digest, {semanticSummary.feedbackExamples} vote example{semanticSummary.feedbackExamples === 1 ? '' : 's'},{' '}
          {semanticSummary.providerVectors > 0
            ? `${semanticSummary.providerVectors} AI-matched stories`
            : 'built-in matching only'},{' '}
          {semanticSummary.deprioritized} down-ranked
        </p>
      )}
      <details className="mt-2 text-xs text-ink-muted">
        <summary className="cursor-pointer font-medium text-ink-soft">What happens to my data?</summary>
        <p className="mt-2 leading-relaxed">
          Votes and excerpts stay in this browser and are sent to Curator's server for ranking. External
          matching also sends them to your provider; nothing is stored in a database.
        </p>
      </details>
    </div>
  </SettingsSection>

  {/* Declared interests: nudges for the ranking, never a filter */}
  <SettingsSection
    defaultOpen
    icon={<Tags className="w-4 h-4" />}
    title="Interests"
    meta={interests.more.length || interests.less.length
      ? `${interests.more.length} more, ${interests.less.length} less`
      : 'None yet'}
  >
    <InterestsEditor
      value={interests}
      suggestions={interestSuggestions}
      onChange={setInterests}
    />
  </SettingsSection>
    </>
  )}

  {activeSection === 'library' && (
    <>
  {/* The library, in and out, and what the browser holds of it. Storage used to be a second
      section beside this one, both reading the same size, so the two were indistinguishable.
      Export sits beside the way back in: a copy nobody can restore is not a backup. */}
  <SettingsSection
    defaultOpen
    icon={<HardDrive className="w-4 h-4" />}
    title="Your library"
    meta={storageReport ? formatBytes(storageReport.totalBytes) : 'In this browser'}
  >
    <p className="text-xs leading-relaxed text-ink-muted">
      Everything Curator knows about your reading lives in this browser: the votes that shape
      the ranking, your saved pieces and your reading history. Keep a copy, and you can bring
      it back on another device or after clearing this one. In Chrome or Edge, the first export
      asks where to keep backups and later exports open in that folder.
    </p>
    <div className="mt-3 flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => void handleExportBackup()}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line-soft px-3.5 text-xs font-medium text-ink-soft transition hover:border-ink hover:text-ink"
      >
        Export a copy
      </button>
      <button
        type="button"
        onClick={() => restoreInputRef.current?.click()}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line-soft px-3.5 text-xs font-medium text-ink-soft transition hover:border-ink hover:text-ink"
      >
        Restore from a backup
      </button>
      <input
        ref={restoreInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void handleRestoreBackup(file);
        }}
      />
    </div>
    {restoreError && (
      <p role="alert" className="mt-2 text-xs leading-relaxed text-ink">{restoreError}</p>
    )}

    {/* A copy the reader does not have to remember to make: one file they choose,
        rewritten in place whenever settings or the library change. */}
    <div className="mt-5 space-y-2 paper-rule pt-4">
      <h4 className="text-[12px] font-semibold text-ink-muted">Automatic backup</h4>
      {!autoBackup.state.supported ? (
        <p className="text-xs leading-relaxed text-ink-muted">
          This browser cannot choose a backup folder, so Export a copy saves it the usual way.
          To keep a file on this computer up to date by itself, open Curator in Chrome or Edge.
        </p>
      ) : !autoBackup.state.fileName ? (
        <>
          <p className="text-xs leading-relaxed text-ink-muted">
            Choose a file on this computer — your Documents folder, or wherever you keep
            backups — and Curator rewrites it as your settings and library change. It holds
            everything Export a copy would, including any API keys you entered, so keep it
            somewhere private.
          </p>
          <button
            type="button"
            onClick={() => void autoBackup.chooseFile()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line-soft px-3.5 text-xs font-medium text-ink-soft transition hover:border-ink hover:text-ink"
          >
            Back up to a file…
          </button>
        </>
      ) : (
        <>
          <p role="status" className="text-xs leading-relaxed text-ink-muted">
            Curator keeps{' '}
            <span className="font-medium text-ink-soft [overflow-wrap:break-word]">{autoBackup.state.fileName}</span>{' '}
            up to date.
            {autoBackup.state.saving
              ? ' Writing…'
              : autoBackup.state.lastSavedAt
                ? ` Last written ${new Date(autoBackup.state.lastSavedAt).toLocaleString()}.`
                : ' Nothing written yet.'}
          </p>
          {autoBackup.state.needsPermission && (
            <p className="text-xs leading-relaxed text-ink-muted">
              This browser asks for access again when Curator is reopened. Reconnect to carry
              on updating the file.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {autoBackup.state.needsPermission ? (
              <button
                type="button"
                onClick={() => void autoBackup.reconnect()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line-soft px-3.5 text-xs font-medium text-ink-soft transition hover:border-ink hover:text-ink"
              >
                Reconnect backup file
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void autoBackup.saveNow()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line-soft px-3.5 text-xs font-medium text-ink-soft transition hover:border-ink hover:text-ink"
              >
                Back up now
              </button>
            )}
            <button
              type="button"
              onClick={() => void autoBackup.stop()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line-soft px-3.5 text-xs font-medium text-ink-soft transition hover:border-ink hover:text-ink"
            >
              Stop backing up
            </button>
          </div>
        </>
      )}
      {autoBackup.state.error && (
        <p role="alert" className="text-xs leading-relaxed text-ink">{autoBackup.state.error}</p>
      )}
    </div>

    {/* What the browser is holding, and the largest part of it that can be dropped. */}
    <div className="mt-5 space-y-3 paper-rule pt-4">
      <h4 className="text-[12px] font-semibold text-ink-muted">Storage</h4>
      {storageReport && storageReport.entries.length > 0 ? (
        <ul className="space-y-1">
          {storageReport.entries.slice(0, 5).map(entry => (
            <li key={entry.key} className="flex items-baseline justify-between gap-3 text-xs">
              <span className="min-w-0 flex-1 truncate text-ink-soft">{entry.label}</span>
              <span className="shrink-0 tabular-nums text-ink-muted">{formatBytes(entry.bytes)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-ink-muted">Nothing stored yet.</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-sm text-[11px] leading-relaxed text-ink-muted">
          Saved article text is the largest item, and the only part that can be fetched again.
        </p>
        <button
          type="button"
          onClick={freeStorageSpace}
          className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-line-soft px-3.5 text-xs font-medium text-ink-soft transition hover:border-ink hover:text-ink"
        >
          Free up space
        </button>
      </div>
    </div>
  </SettingsSection>
  <div className="mt-1 border-t border-line-strong pt-4">
    <BuildIdentity onExternalClick={handleExternalClick} />
  </div>
    </>
  )}

  {activeSection === 'danger' && (
  <SettingsSection
    defaultOpen
    icon={<TriangleAlert className="w-4 h-4" />}
    title="Danger"
    meta="Destructive actions"
  >
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-line-strong bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">Reset all sources</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Delete all {sources.length} subscription{sources.length === 1 ? '' : 's'} and their unread markers. Saved articles and preferences stay.
          </p>
        </div>
        <button
          type="button"
          onClick={resetAllSources}
          disabled={sources.length === 0}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-line-strong px-3.5 text-xs font-semibold text-ink transition hover:bg-ink/10 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Delete {sources.length} subscription{sources.length === 1 ? '' : 's'}
        </button>
      </div>
      <div className="flex flex-col gap-3 rounded-2xl border border-line-strong bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">Reset reading preferences</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Clear every vote that teaches the ranking, the signals built from them and the interests you declared. Feeds, saved stories and reading history stay.
          </p>
        </div>
        <button
          type="button"
          onClick={resetReadingPreferences}
          disabled={!hasReadingProfile}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-line-strong px-3.5 text-xs font-semibold text-ink transition hover:bg-ink/10 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Clear votes and interests
        </button>
      </div>
      <div className="flex flex-col gap-3 rounded-2xl border border-line-strong bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">Factory reset</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Permanently erase every Curator setting, subscription, saved story, API key and reading record in this browser. Starter feeds return on restart.
          </p>
        </div>
        <button
          type="button"
          onClick={factoryReset}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-surface px-3.5 text-xs font-semibold text-ink transition hover:bg-ink/10"
        >
          Erase everything in this browser
        </button>
      </div>
    </div>
  </SettingsSection>
  )}
    </div>
  )}
</div>
  );
}
