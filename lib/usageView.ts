// The settings screen's server-activity block: how a tally reads, how tokens and pounds are
// written, and the note that explains what the estimate is based on. Pure formatting, so it
// lives here with tests instead of inline in the screen's markup.

export interface UsageBucketView {
  outboundRequests?: number;
  aiCalls?: number;
  apiCalls?: number;
  feedFetches?: number;
  inputTokens?: number;
  cachedInputTokens?: number;
  outputTokens?: number;
  usd?: number;
  gbp?: number;
}

interface UsageRates {
  inputMiss?: number;
  inputHit?: number;
  output?: number;
}

interface UsageNoteInput {
  rates?: UsageRates;
  usdPerGbp?: number;
  peakNow?: boolean;
}

const finite = (value: unknown): number => (Number.isFinite(Number(value)) ? Number(value) : 0);

// Pounds, with enough precision that a few tenths of a penny still show.
export function formatGbp(value?: number): string {
  const safe = finite(value);
  if (safe === 0) return '0.00';
  return safe < 0.01 ? safe.toFixed(4) : safe.toFixed(2);
}

// Dollars are the server's own figure, shown to a tenth of a cent so a day's spend is not rounded
// away; the value is missing only when a bucket was never counted, and then it reads as nothing.
export function formatUsd(value?: number): string {
  return finite(value).toFixed(4);
}

// Tokens are read at a glance, not to the unit: millions to two places, thousands to one.
export function formatTokens(value: number): string {
  const safe = finite(value);
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(2)}M`;
  if (safe >= 1000) return `${(safe / 1000).toFixed(1)}k`;
  return String(Math.round(safe));
}

// What one period's row says under its label. A feed fetch tally only appears when the run
// counted any, so an older bucket does not claim a zero it never measured.
export function bucketLine(bucket: UsageBucketView | null | undefined): string {
  if (!bucket) return 'No tally yet';
  const feeds = finite(bucket.feedFetches) > 0 ? ` · ${finite(bucket.feedFetches)} feed fetches` : '';
  return `${finite(bucket.outboundRequests)} outbound · ${finite(bucket.aiCalls)} AI · ${finite(bucket.apiCalls)} app calls${feeds}`;
}

// The month's token split, or nothing when the month has no tokens to report.
export function monthTokensLine(month: UsageBucketView | null | undefined): string {
  if (!month) return '';
  const input = finite(month.inputTokens);
  const output = finite(month.outputTokens);
  if (input <= 0 && output <= 0) return '';
  const cached = finite(month.cachedInputTokens);
  return `Tokens this month: ${formatTokens(input)} in${cached > 0 ? ` (${formatTokens(cached)} cached)` : ''} · ${formatTokens(output)} out`;
}

// The note under the tallies: the rates the estimate uses, and whether this hour bills double.
export function rateNote(input: UsageNoteInput = {}): string {
  const rates = input.rates || {};
  const usdPerGbp = Number.isFinite(Number(input.usdPerGbp)) ? Number(input.usdPerGbp) : 1.32;
  const base = `Estimate at $${rates.inputMiss ?? 0.15}/1M input, $${rates.inputHit ?? 0.003}/1M cached input and $${rates.output ?? 0.6}/1M output, converted at £1 = $${usdPerGbp}.`;
  return input.peakNow
    ? `${base} Peak hours now — these calls bill at 2×.`
    : `${base} Peak hours (Mon–Fri, 01:00–04:00 and 06:00–10:00 UTC) double these rates.`;
}
