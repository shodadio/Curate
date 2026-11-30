// A feed's categories arrive as whatever the publisher wrote: strings, arrays, or nothing at all.
// This is the one reading every screen and the search share, so "Tech" and "tech " are one label.
export const normalizeCategoryLabels = (raw: unknown, fallback?: string): string[] => {
  const labels = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of labels) {
    if (typeof value !== 'string') continue;
    const normalized = value.replace(/\s+/g, ' ').trim().slice(0, 40);
    const label = normalized.toLowerCase() === 'uncategorized' ? 'General' : normalized;
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    result.push(label);
  }
  if (result.length === 0 && !Array.isArray(raw) && fallback?.trim()) {
    const normalizedFallback = fallback.replace(/\s+/g, ' ').trim().slice(0, 40);
    result.push(normalizedFallback.toLowerCase() === 'uncategorized' ? 'General' : normalizedFallback);
  }
  return result;
};
