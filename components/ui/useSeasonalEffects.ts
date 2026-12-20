'use client';

import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'echo-seasonal-effects';
const CHANGE_EVENT = 'echo-seasonal-change';

function subscribe(callback: () => void) {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

function getEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

function getServerEnabled(): boolean {
  return true;
}

export function useSeasonalEffectsEnabled(): boolean {
  return useSyncExternalStore(subscribe, getEnabled, getServerEnabled);
}

export function setSeasonalEffectsEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {}
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
