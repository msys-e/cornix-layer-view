import type { Settings } from '../settings';

export const APP_MODE_PARAM = 'app';
const SAVE_DELAY_MS = 300;
const ARM_DELAY_MS = 1000;

export function isAppMode(search: string): boolean {
  return new URLSearchParams(search).has(APP_MODE_PARAM);
}

// Chrome ignores --window-size when it is already running and does not remember the size of an
// app window, so the page restores its own size. Resize events from the initial resize are
// ignored by arming the listener late.
export function setupWindowSize(getSettings: () => Settings, save: (size: { w: number; h: number }) => void): void {
  if (!isAppMode(location.search)) return;
  const { w, h } = getSettings().windowSize;
  try { window.resizeTo(w, h); } catch { /* not allowed for this window */ }
  setTimeout(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    window.addEventListener('resize', () => {
      clearTimeout(timer);
      timer = setTimeout(() => save({ w: window.outerWidth, h: window.outerHeight }), SAVE_DELAY_MS);
    });
  }, ARM_DELAY_MS);
}
