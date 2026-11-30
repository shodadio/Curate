import { useState } from 'react';

import { currentDoseFor } from '../../lib/digestDose';
import { safeGetItem } from '../storage';

// What the Settings page owns: the testing flag it reads from the address, and the dose that
// follows the saved story count. Everything else on the page is a preference the digest engine
// also reads, so it stays with the app rather than with the screen.
export function useSettingsScreen(itemCount: number) {
  // The request tally and its cost estimate are for alpha testing, not for readers: ?debug in
  // the URL, or a stored flag, is the only way to see them.
  const [showDiagnostics] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return new URLSearchParams(window.location.search).has('debug')
        || safeGetItem('curator_debug') === '1';
    } catch {
      return false;
    }
  });

  return { showDiagnostics, currentDose: currentDoseFor(itemCount) };
}
