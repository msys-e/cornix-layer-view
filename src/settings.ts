import { DEFAULT_TAP_HOLD_MS } from './keymap/tracker';

export type SymbolLayoutSetting = 'jis' | 'us';
export type OsLabelsSetting = 'auto' | 'win' | 'mac';
export const THEME_IDS = ['black', 'silver', 'orange', 'white', 'red', 'purple'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export interface Settings {
  version: 1;
  theme: ThemeId;
  symbolLayout: SymbolLayoutSetting;
  osLabels: OsLabelsSetting;
  swapCtrlCmdOnMac: boolean;
  kanaLegends: boolean;
  tapHoldMs: number;
  windowSize: { w: number; h: number };
}

export const SETTINGS_KEY = 'cornix-layer-view:settings';

export const TAP_HOLD_RANGE = { min: 50, max: 1000 } as const;
export const WINDOW_SIZE_RANGE = { min: 200, max: 4000 } as const;

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  version: 1,
  theme: 'black',
  symbolLayout: 'jis',
  osLabels: 'auto',
  swapCtrlCmdOnMac: false,
  kanaLegends: true,
  tapHoldMs: DEFAULT_TAP_HOLD_MS,
  windowSize: Object.freeze({ w: 872, h: 400 }),
});

export interface ReadableStorage {
  getItem(key: string): string | null;
}
export interface WritableStorage {
  setItem(key: string, value: string): void;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, Math.round(v)));
}

function pick<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

export function defaultSettings(): Settings {
  return { ...DEFAULT_SETTINGS, windowSize: { ...DEFAULT_SETTINGS.windowSize } };
}

export function parseSettings(input: unknown): Settings {
  const d = defaultSettings();
  if (!isRecord(input)) return d;
  const ws = isRecord(input.windowSize) ? input.windowSize : {};
  const { min, max } = WINDOW_SIZE_RANGE;
  return {
    version: 1,
    theme: pick(input.theme, THEME_IDS, d.theme),
    symbolLayout: pick(input.symbolLayout, ['jis', 'us'], d.symbolLayout),
    osLabels: pick(input.osLabels, ['auto', 'win', 'mac'], d.osLabels),
    swapCtrlCmdOnMac: typeof input.swapCtrlCmdOnMac === 'boolean' ? input.swapCtrlCmdOnMac : d.swapCtrlCmdOnMac,
    kanaLegends: typeof input.kanaLegends === 'boolean' ? input.kanaLegends : d.kanaLegends,
    tapHoldMs: clampInt(input.tapHoldMs, TAP_HOLD_RANGE.min, TAP_HOLD_RANGE.max, d.tapHoldMs),
    windowSize: {
      w: clampInt(ws.w, min, max, d.windowSize.w),
      h: clampInt(ws.h, min, max, d.windowSize.h),
    },
  };
}

export function loadSettings(storage: ReadableStorage | null | undefined): Settings {
  try {
    const raw = storage?.getItem(SETTINGS_KEY);
    return raw ? parseSettings(JSON.parse(raw)) : defaultSettings();
  } catch {
    return defaultSettings();
  }
}

export function saveSettings(storage: WritableStorage | null | undefined, s: Settings): boolean {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify(parseSettings(s)));
    return !!storage;
  } catch {
    return false;
  }
}

export function exportSettings(s: Settings): string {
  return JSON.stringify(parseSettings(s), null, 2) + '\n';
}

export function importSettings(text: string): Settings {
  return parseSettings(JSON.parse(text));
}
