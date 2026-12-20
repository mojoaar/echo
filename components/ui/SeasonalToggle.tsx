'use client';

import { useSyncExternalStore } from 'react';
import { seasonalEffectFor } from '@/lib/seasonal';
import { setSeasonalEffectsEnabled, useSeasonalEffectsEnabled } from './useSeasonalEffects';

function subscribeNoop() {
  return () => {};
}

function subscribeReducedMotion(callback: () => void) {
  const query = window.matchMedia('(prefers-reduced-motion: reduce)');
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
}

function getIsDecember(): boolean {
  return seasonalEffectFor(new Date()) !== null;
}

function getReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getServerFalse(): boolean {
  return false;
}

export default function SeasonalToggle() {
  const enabled = useSeasonalEffectsEnabled();
  const isDecember = useSyncExternalStore(subscribeNoop, getIsDecember, getServerFalse);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotion,
    getServerFalse,
  );

  if (!isDecember || reducedMotion) return null;

  const label = enabled ? 'Turn December effects off' : 'Turn December effects on';
  return (
    <button
      type="button"
      className={`theme-toggle seasonal-toggle${enabled ? '' : ' is-off'}`}
      aria-label={label}
      aria-pressed={enabled}
      title={label}
      onClick={() => setSeasonalEffectsEnabled(!enabled)}
    >
      <span aria-hidden="true">❄</span>
    </button>
  );
}
