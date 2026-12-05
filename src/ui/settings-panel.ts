import type { OsKind } from '../keymap/keycodes';
import {
  TAP_HOLD_RANGE, WINDOW_SIZE_RANGE, defaultSettings, exportSettings, importSettings, parseSettings,
  type Settings,
} from '../settings';
import { osLabelOptions } from './os-label';

export const EXPORT_FILE_NAME = 'cornix-layer-view-settings.json';

export type SettingsPatch = Partial<Omit<Settings, 'version' | 'windowSize'>> & {
  windowSize?: Partial<Settings['windowSize']>;
};

export function patchSettings(s: Settings, patch: SettingsPatch): Settings {
  return parseSettings({ ...s, ...patch, windowSize: { ...s.windowSize, ...patch.windowSize } });
}

export type ImportResult = { ok: true; settings: Settings } | { ok: false; error: string };

export function importFromText(text: string): ImportResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, error: '読み込めませんでした: JSON として読めないファイルです。' };
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { ok: false, error: '読み込めませんでした: 設定ファイルの形式が正しくありません。' };
  }
  return { ok: true, settings: importSettings(text) };
}

export interface SettingsPanelDeps {
  detectedOs: OsKind;
  get: () => Settings;
  set: (next: Settings) => void;
}

export interface SettingsPanel {
  sync(): void;
  toggle(open?: boolean): void;
}

function row(label: string, control: HTMLElement): HTMLElement {
  const wrap = document.createElement('label');
  wrap.className = 'row';
  const t = document.createElement('span');
  t.textContent = label;
  wrap.append(t, control);
  return wrap;
}

function select(options: { value: string; label: string }[]): HTMLSelectElement {
  const el = document.createElement('select');
  for (const o of options) {
    const opt = document.createElement('option');
    opt.value = o.value;
    opt.textContent = o.label;
    el.append(opt);
  }
  return el;
}

function checkbox(): HTMLInputElement {
  const el = document.createElement('input');
  el.type = 'checkbox';
  return el;
}

function numberInput(min: number, max: number): HTMLInputElement {
  const el = document.createElement('input');
  el.type = 'number';
  el.min = String(min);
  el.max = String(max);
  el.step = '1';
  return el;
}

function button(text: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  return b;
}

export function createSettingsPanel(root: HTMLElement, d: SettingsPanelDeps): SettingsPanel {
  const symbol = select([{ value: 'jis', label: 'JIS' }, { value: 'us', label: 'US' }]);
  const os = select(osLabelOptions(d.detectedOs));
  const swap = checkbox();
  const kana = checkbox();
  const hold = numberInput(TAP_HOLD_RANGE.min, TAP_HOLD_RANGE.max);
  const w = numberInput(WINDOW_SIZE_RANGE.min, WINDOW_SIZE_RANGE.max);
  const h = numberInput(WINDOW_SIZE_RANGE.min, WINDOW_SIZE_RANGE.max);
  const size = document.createElement('span');
  size.append(w, ' × ', h);
  const error = document.createElement('p');
  error.id = 'settingsError';
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = 'application/json,.json';
  file.hidden = true;
  const exportBtn = button('書き出す');
  const importBtn = button('読み込む');
  const resetBtn = button('既定に戻す');
  const actions = document.createElement('div');
  actions.className = 'actions';
  actions.append(exportBtn, importBtn, resetBtn, file);

  root.append(
    row('記号の配列', symbol),
    row('表示ラベル', os),
    row('Mac で Ctrl と ⌘ を入れ替えて表示', swap),
    row('かな入力時の表示（かな記号）', kana),
    row('長押しと判定する時間（ms）', hold),
    row('アプリ窓の初期サイズ（幅 × 高さ）', size),
    actions,
    error,
  );

  const sync = (): void => {
    const s = d.get();
    symbol.value = s.symbolLayout;
    os.value = s.osLabels;
    swap.checked = s.swapCtrlCmdOnMac;
    kana.checked = s.kanaLegends;
    hold.value = String(s.tapHoldMs);
    w.value = String(s.windowSize.w);
    h.value = String(s.windowSize.h);
  };
  const apply = (patch: SettingsPatch): void => {
    error.textContent = '';
    d.set(patchSettings(d.get(), patch));
    sync();
  };

  symbol.addEventListener('change', () => apply({ symbolLayout: symbol.value as Settings['symbolLayout'] }));
  os.addEventListener('change', () => apply({ osLabels: os.value as Settings['osLabels'] }));
  swap.addEventListener('change', () => apply({ swapCtrlCmdOnMac: swap.checked }));
  kana.addEventListener('change', () => apply({ kanaLegends: kana.checked }));
  hold.addEventListener('change', () => apply({ tapHoldMs: hold.valueAsNumber }));
  w.addEventListener('change', () => apply({ windowSize: { w: w.valueAsNumber } }));
  h.addEventListener('change', () => apply({ windowSize: { h: h.valueAsNumber } }));

  exportBtn.addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([exportSettings(d.get())], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = EXPORT_FILE_NAME;
    a.click();
    URL.revokeObjectURL(url);
  });
  importBtn.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    const r = importFromText(await f.text());
    if (!r.ok) { error.textContent = r.error; return; }
    error.textContent = '';
    d.set(r.settings);
    sync();
  });
  resetBtn.addEventListener('click', () => {
    error.textContent = '';
    d.set(defaultSettings());
    sync();
  });

  sync();
  return {
    sync,
    toggle(open) {
      root.hidden = open === undefined ? !root.hidden : !open;
    },
  };
}
