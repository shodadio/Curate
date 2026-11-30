// Three lengths, named rather than a row of bare numbers: the reader is picking a dose of
// reading, so each one says what it costs in minutes as well as how many stories.
export interface DigestDose {
  count: number;
  label: string;
  hint: string;
}

export const DIGEST_DOSES: readonly DigestDose[] = [
  { count: 5, label: 'Brief', hint: '10–20 min' },
  { count: 8, label: 'Standard', hint: '30–45 min' },
  { count: 15, label: 'Deep', hint: '45–85 min' },
] as const;

export const DEFAULT_DOSE = DIGEST_DOSES[1];

// The dose on screen, which is the one the saved count names or the nearest one to it.
export function currentDoseFor(itemCount: number): DigestDose {
  return DIGEST_DOSES.find(dose => dose.count === itemCount) ?? DEFAULT_DOSE;
}

// Earlier builds offered 3, 5, 8, 12 and 15, so a saved count snaps to the nearest dose rather
// than resetting a reader who had picked 3 or 12 to the default.
export function snapToDose(count: number): number {
  if (!Number.isFinite(count) || count <= 0) return DEFAULT_DOSE.count;
  return DIGEST_DOSES.reduce((closest, dose) =>
    Math.abs(dose.count - count) < Math.abs(closest.count - count) ? dose : closest
  ).count;
}
