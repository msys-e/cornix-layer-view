import type { OsKind } from '../keymap/keycodes';
import {
  THEME_IDS, TAP_HOLD_RANGE, WINDOW_SIZE_RANGE, defaultSettings, exportSettings, importSettings, parseSettings,
  type Settings,
} from '../settings';
import { ICONS, svgIcon } from './icons';
import { osLabelOptions } from './os-label';
import { THEME_LABELS } from './theme';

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

export const IMPORT_OK_MESSAGE = '設定を読み込みました。';
export const RESET_MESSAGE = '既定の設定に戻しました。';

export interface SettingsPanelDeps {
  detectedOs: OsKind;
  get: () => Settings;
  set: (next: Settings) => void;
  onBack: () => void;
}

export interface SettingsPanel {
  sync(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, cls?: string, text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(text: string, cls: string): HTMLButtonElement {
  const b = el('button', cls, text);
  b.type = 'button';
  return b;
}

function card(title: string): HTMLElement {
  const s = el('section', 'card');
  s.append(el('h2', 'card-title', title));
  return s;
}

function labelBlock(label: string, hint?: string, forId?: string): HTMLElement {
  const wrap = forId ? el('label', 'set-label') : el('span', 'set-label');
  if (forId) (wrap as HTMLLabelElement).htmlFor = forId;
  wrap.append(el('span', 'set-name', label));
  if (hint) wrap.append(el('span', 'set-hint', hint));
  return wrap;
}

interface Segmented<T extends string> {
  el: HTMLElement;
  set(value: T): void;
}

function segmented<T extends string>(
  label: string, options: readonly { value: T; label: string }[], onPick: (v: T) => void,
): Segmented<T> {
  const wrap = el('div', 'segmented');
  wrap.setAttribute('role', 'radiogroup');
  wrap.setAttribute('aria-label', label);
  const btns = options.map((o) => {
    const b = button(o.label, 'seg-btn');
    b.setAttribute('role', 'radio');
    b.addEventListener('click', () => onPick(o.value));
    wrap.append(b);
    return b;
  });
  return {
    el: wrap,
    set(value) {
      options.forEach((o, i) => btns[i].setAttribute('aria-checked', String(o.value === value)));
    },
  };
}

function switchButton(label: string, onFlip: () => void): HTMLButtonElement {
  const b = button('', 'switch');
  b.setAttribute('role', 'switch');
  b.setAttribute('aria-label', label);
  b.append(el('span', 'switch-knob'));
  b.querySelector('.switch-knob')!.setAttribute('aria-hidden', 'true');
  b.addEventListener('click', onFlip);
  return b;
}

function numberInput(id: string | null, label: string | null, min: number, max: number): HTMLInputElement {
  const i = el('input', 'num');
  i.type = 'number';
  i.min = String(min);
  i.max = String(max);
  i.step = '1';
  if (id) i.id = id;
  if (label) i.setAttribute('aria-label', label);
  return i;
}

export function createSettingsPanel(root: HTMLElement, d: SettingsPanelDeps): SettingsPanel {
  const back = el('button', 'back-btn');
  back.type = 'button';
  back.setAttribute('aria-label', '配置に戻る');
  back.append(svgIcon(ICONS.back, 18));
  back.addEventListener('click', d.onBack);
  const head = el('div', 'set-head');
  head.append(back, el('h1', 'set-title', '設定'), el('span', 'set-note', '変更はすぐに反映され、このブラウザに保存されます'));

  const apply = (patch: SettingsPatch): void => {
    message.textContent = '';
    d.set(patchSettings(d.get(), patch));
    sync();
  };

  const message = el('p', 'set-msg');
  message.setAttribute('role', 'status');

  const themeBtns = THEME_IDS.map((id) => {
    const b = el('button', 'theme-btn');
    b.type = 'button';
    const sw = el('span', 'swatch');
    sw.dataset.theme = id;
    sw.setAttribute('aria-hidden', 'true');
    sw.append(el('span', 'swatch-key'));
    b.append(sw, THEME_LABELS[id]);
    b.addEventListener('click', () => apply({ theme: id }));
    return b;
  });
  const themeGrid = el('div', 'theme-grid');
  themeGrid.append(...themeBtns);

  const symbol = segmented('記号の配列', [{ value: 'jis', label: 'JIS' }, { value: 'us', label: 'US' }] as const,
    (v) => apply({ symbolLayout: v }));
  const os = segmented('修飾キーの表示', osLabelOptions(d.detectedOs), (v) => apply({ osLabels: v }));
  const swap = switchButton('Mac で Ctrl と ⌘ を入れ替えて表示', () => apply({ swapCtrlCmdOnMac: swap.getAttribute('aria-checked') !== 'true' }));
  const kana = switchButton('かな入力中の記号を表示', () => apply({ kanaLegends: kana.getAttribute('aria-checked') !== 'true' }));

  const row = (...children: (HTMLElement | string)[]): HTMLElement => {
    const r = el('div', 'set-row');
    r.append(...children);
    return r;
  };

  const display = card('表示');
  const themeBlock = el('div', 'set-block');
  themeBlock.append(el('span', 'set-name', '配色'), themeGrid);
  display.append(
    themeBlock,
    row(el('span', 'set-name', '記号の配列'), symbol.el),
    row(el('span', 'set-name', '修飾キーの表示'), os.el),
    row(labelBlock('Mac で Ctrl と ⌘ を入れ替えて表示', 'Mac 側でキーを入れ替えている場合にオンにします'), swap),
    row(labelBlock('かな入力中の記号を表示', '「・」「、」「。」などに切り替えて表示します'), kana),
  );

  const hold = numberInput('tapHold', null, TAP_HOLD_RANGE.min, TAP_HOLD_RANGE.max);
  const w = numberInput(null, '幅', WINDOW_SIZE_RANGE.min, WINDOW_SIZE_RANGE.max);
  const h = numberInput(null, '高さ', WINDOW_SIZE_RANGE.min, WINDOW_SIZE_RANGE.max);
  const behavior = card('動作');
  const unit = (...c: (HTMLElement | string)[]): HTMLElement => {
    const s = el('span', 'unit');
    s.append(...c);
    return s;
  };
  behavior.append(
    row(labelBlock('長押しと判定する時間', 'キーボード側の設定に合わせます', 'tapHold'), unit(hold, 'ミリ秒')),
    row(labelBlock('アプリ窓の初期サイズ', '窓の大きさを変えると更新されます'), unit(w, '×', h)),
  );

  const file = el('input');
  file.type = 'file';
  file.accept = 'application/json,.json';
  file.hidden = true;
  const exportBtn = button('書き出す', 'btn btn-primary');
  const importBtn = button('読み込む', 'btn');
  const resetBtn = button('既定に戻す', 'btn btn-quiet');
  const files = card('設定ファイル');
  const desc = el('p', 'set-desc');
  desc.append(el('span', undefined, '設定をファイルに書き出すと、'), el('span', undefined, '別のパソコンやブラウザに同じ設定を読み込めます。'));
  files.append(desc, row(exportBtn, importBtn, resetBtn, file), message);
  files.classList.add('card-file');

  const col = el('div', 'set-col');
  col.append(behavior, files);
  const grid = el('div', 'set-grid');
  grid.append(display, col);
  root.append(head, grid);

  const sync = (): void => {
    const s = d.get();
    themeBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(THEME_IDS[i] === s.theme)));
    symbol.set(s.symbolLayout);
    os.set(s.osLabels);
    swap.setAttribute('aria-checked', String(s.swapCtrlCmdOnMac));
    kana.setAttribute('aria-checked', String(s.kanaLegends));
    hold.value = String(s.tapHoldMs);
    w.value = String(s.windowSize.w);
    h.value = String(s.windowSize.h);
  };

  hold.addEventListener('change', () => apply({ tapHoldMs: hold.valueAsNumber }));
  w.addEventListener('change', () => apply({ windowSize: { w: w.valueAsNumber } }));
  h.addEventListener('change', () => apply({ windowSize: { h: h.valueAsNumber } }));

  const say = (text: string, isErr: boolean): void => {
    message.textContent = text;
    message.classList.toggle('err', isErr);
  };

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
    if (!r.ok) { say(r.error, true); return; }
    d.set(r.settings);
    sync();
    say(IMPORT_OK_MESSAGE, false);
  });
  resetBtn.addEventListener('click', () => {
    d.set(defaultSettings());
    sync();
    say(RESET_MESSAGE, false);
  });

  sync();
  return { sync };
}
