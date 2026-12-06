import type { Combo, ListSlot, MacroStep, Macro, TapDance } from '../hid/lists';
import { isEmptyCode } from '../hid/lists';
import type { BoardDef } from '../boards/types';
import { decodeKey, type DecodeOptions, type Keymap } from '../keymap/keycodes';
import { locateCombo, locateMacro, locateTapDance, type Location } from '../keymap/locate';
import { createBoardView, layerName } from './board';
import type { TabRenderContext, TabView } from './tabs';

export type ListKind = 'tapdance' | 'combo' | 'macro';

export interface Label {
  main: string;
  sub: string;
}

export function keyLabel(code: number, o: DecodeOptions): Label | null {
  if (isEmptyCode(code)) return null;
  const v = decodeKey(code, o);
  return { main: v.main, sub: v.sub };
}

export interface StepView {
  text: string;
  tone: 'plain' | 'wait' | 'unknown';
}

const hexBytes = (bytes: number[]): string =>
  bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');

export function describeStep(step: MacroStep, o: DecodeOptions): StepView {
  const name = (code: number): string => keyLabel(code, o)?.main || '0x' + code.toString(16).toUpperCase();
  switch (step.kind) {
    case 'text': return { text: `「${step.text}」を入力`, tone: 'plain' };
    case 'tap': return { text: `${name(step.code)} をタップ`, tone: 'plain' };
    case 'down': return { text: `${name(step.code)} を押す`, tone: 'plain' };
    case 'up': return { text: `${name(step.code)} を離す`, tone: 'plain' };
    case 'delay': return { text: `${step.ms}ms 待つ`, tone: 'wait' };
    case 'unknown': return { text: `不明 ${hexBytes(step.bytes)}`, tone: 'unknown' };
  }
}

export const LIST_MESSAGES = {
  pending: 'キーボードに接続すると表示されます',
  loading: '読み込み中',
  error: '読み取れませんでした',
  empty: '登録なし',
} as const;

export function listMessage(state: ListSlot<unknown>['state'], count: number): string | null {
  if (state === 'pending') return LIST_MESSAGES.pending;
  if (state === 'loading') return LIST_MESSAGES.loading;
  if (state === 'error') return LIST_MESSAGES.error;
  return count === 0 ? LIST_MESSAGES.empty : null;
}

const HEADS: Readonly<Record<ListKind, readonly string[]>> = {
  tapdance: ['番号', '1回押し', '長押し', '2回押し', '押して長押し'],
  combo: ['番号', '同時押し', '出るキー'],
  macro: ['番号', '手順'],
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function keyCell(label: Label | null): HTMLElement {
  if (!label) return el('span', 'cell cell-none', 'なし');
  const c = el('span', 'cell');
  c.append(el('span', 'cell-main', label.main));
  if (label.sub) c.append(el('span', 'cell-sub', label.sub));
  return c;
}

function idCell(id: string, placed: boolean | null): HTMLElement {
  const c = el('span', 'row-id');
  c.append(el('span', '', id));
  if (placed === false) c.append(el('span', 'row-unplaced', '未配置'));
  return c;
}

function tapDanceRow(td: TapDance, o: DecodeOptions, placed: boolean | null): HTMLElement {
  const row = el('div', 'list-row list-row-td');
  row.append(idCell('TD' + td.index, placed));
  for (const code of [td.tap, td.hold, td.double, td.tapHold]) row.append(keyCell(keyLabel(code, o)));
  return row;
}

function comboRow(c: Combo, o: DecodeOptions, placed: boolean | null): HTMLElement {
  const row = el('div', 'list-row list-row-combo');
  row.append(idCell('C' + c.index, placed));
  const keys = el('span', 'combo-keys');
  c.keys.forEach((code, i) => {
    if (i > 0) keys.append(el('span', 'combo-plus', '+'));
    keys.append(keyCell(keyLabel(code, o)));
  });
  row.append(keys, keyCell(keyLabel(c.output, o)));
  return row;
}

function macroRow(m: Macro, o: DecodeOptions, placed: boolean | null): HTMLElement {
  const row = el('div', 'list-row list-row-macro');
  row.append(idCell('M' + m.index, placed));
  const steps = el('span', 'macro-steps');
  for (const s of m.steps) {
    const v = describeStep(s, o);
    steps.append(el('span', 'step step-' + v.tone, v.text));
  }
  row.append(steps);
  return row;
}

const ID_PREFIX: Readonly<Record<ListKind, string>> = { tapdance: 'TD', combo: 'C', macro: 'M' };

export function locateItem(kind: ListKind, item: TapDance | Combo | Macro, km: Keymap): Location | null {
  if (kind === 'tapdance') return locateTapDance(km, item.index);
  if (kind === 'combo') return locateCombo(km, item as Combo);
  return locateMacro(km, item.index);
}

export function locateCaption(id: string, layer: number): string {
  return `${id} ・ ${layerName(layer)} ・ クリックで一覧に戻る`;
}

export function createListView(kind: ListKind, board: BoardDef): TabView {
  const root = el('div', `list-view list-${kind}`);
  const head = el('div', `list-head list-row-${kind === 'tapdance' ? 'td' : kind}`);
  for (const h of HEADS[kind]) head.append(el('span', '', h));
  const body = el('div', 'list-body');
  const map = createBoardView(board, () => {});
  map.el.hidden = true;
  map.el.tabIndex = 0;
  map.el.setAttribute('role', 'button');
  const caption = el('p', 'locate-cap');
  map.el.append(caption);
  root.append(head, body, map.el);
  let lastSig = '';
  let lastKm: Keymap | null = null;
  let lastCtx: TabRenderContext | null = null;
  let locs = new Map<number, Location | null>();
  let locating: number | null = null;
  let savedScroll = 0;
  let opener: HTMLElement | null = null;

  let headless = false;
  const showList = (on: boolean): void => {
    head.hidden = !on || headless;
    body.hidden = !on;
    map.el.hidden = on;
  };

  function drawMap(): void {
    const loc = locating === null ? null : locs.get(locating) ?? null;
    if (loc === null || !lastCtx) { close(); return; }
    map.renderLocate(lastCtx, loc);
    setCaption(locateCaption(ID_PREFIX[kind] + locating, loc.layer));
  }
  const setCaption = (text: string): void => {
    if (caption.textContent !== text) caption.textContent = text;
  };

  function open(index: number, from: HTMLElement): void {
    if (!locs.get(index)) return;
    savedScroll = body.scrollTop;
    opener = from;
    locating = index;
    showList(false);
    drawMap();
    map.el.focus({ preventScroll: true });
  }

  function close(): void {
    if (locating === null) return;
    locating = null;
    showList(true);
    body.scrollTop = savedScroll;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  }

  map.el.addEventListener('click', close);
  map.el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); close(); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && locating !== null) close();
  });

  function attach(row: HTMLElement, index: number, loc: Location | null | undefined): void {
    if (loc === undefined) return;
    if (loc === null) { row.classList.add('unplaced'); return; }
    row.classList.add('placed');
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
    row.addEventListener('click', () => open(index, row));
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(index, row); }
    });
  }

  return {
    el: root,
    close,
    render(ctx: TabRenderContext): void {
      const { state, opts } = ctx;
      lastCtx = ctx;
      const slot = kind === 'tapdance' ? state.lists.tapDance : kind === 'combo' ? state.lists.combo : state.lists.macro;
      const sig = JSON.stringify([slot, opts.os, opts.swapCtrlCmd, opts.symbolLayout]);
      if (sig !== lastSig || state.km !== lastKm) {
        lastSig = sig;
        lastKm = state.km;
        const o: DecodeOptions = { os: opts.os, swapCtrlCmd: opts.swapCtrlCmd, symbolLayout: opts.symbolLayout };
        const msg = listMessage(slot.state, slot.items.length);
        headless = msg !== null;
        head.hidden = headless || locating !== null;
        body.replaceChildren();
        locs = new Map();
        if (msg !== null) {
          body.append(el('div', 'list-empty', msg));
        } else {
          for (const item of slot.items as (TapDance | Combo | Macro)[]) {
            const loc = state.km ? locateItem(kind, item, state.km) : undefined;
            if (loc !== undefined) locs.set(item.index, loc);
            const placed = loc === undefined ? null : loc !== null;
            const row = kind === 'tapdance' ? tapDanceRow(item as TapDance, o, placed)
              : kind === 'combo' ? comboRow(item as Combo, o, placed) : macroRow(item as Macro, o, placed);
            attach(row, item.index, loc);
            body.append(row);
          }
        }
      }
      if (locating !== null) drawMap();
    },
  };
}
