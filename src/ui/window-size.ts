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
  // The saved size is the page area; the title bar and borders are added on top so that the
  // layout gets the height it was designed for.
  const chromeW = Math.max(0, window.outerWidth - window.innerWidth);
  const chromeH = Math.max(0, window.outerHeight - window.innerHeight);
  try { window.resizeTo(w + chromeW, h + chromeH); } catch { /* not allowed for this window */ }
  setTimeout(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    window.addEventListener('resize', () => {
      clearTimeout(timer);
      timer = setTimeout(() => save({ w: window.innerWidth, h: window.innerHeight }), SAVE_DELAY_MS);
    });
  }, ARM_DELAY_MS);
}
