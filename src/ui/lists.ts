import type { Combo, ListSlot, MacroStep, Macro, TapDance } from '../hid/lists';
import { isEmptyCode } from '../hid/lists';
import { decodeKey, type DecodeOptions } from '../keymap/keycodes';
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

function tapDanceRow(td: TapDance, o: DecodeOptions): HTMLElement {
  const row = el('div', 'list-row list-row-td');
  row.append(el('span', 'row-id', 'TD' + td.index));
  for (const code of [td.tap, td.hold, td.double, td.tapHold]) row.append(keyCell(keyLabel(code, o)));
  return row;
}

function comboRow(c: Combo, o: DecodeOptions): HTMLElement {
  const row = el('div', 'list-row list-row-combo');
  row.append(el('span', 'row-id', 'C' + c.index));
  const keys = el('span', 'combo-keys');
  c.keys.forEach((code, i) => {
    if (i > 0) keys.append(el('span', 'combo-plus', '+'));
    keys.append(keyCell(keyLabel(code, o)));
  });
  row.append(keys, keyCell(keyLabel(c.output, o)));
  return row;
}

function macroRow(m: Macro, o: DecodeOptions): HTMLElement {
  const row = el('div', 'list-row list-row-macro');
  row.append(el('span', 'row-id', 'M' + m.index));
  const steps = el('span', 'macro-steps');
  for (const s of m.steps) {
    const v = describeStep(s, o);
    steps.append(el('span', 'step step-' + v.tone, v.text));
  }
  row.append(steps);
  return row;
}

export function createListView(kind: ListKind): TabView {
  const root = el('div', `list-view list-${kind}`);
  const head = el('div', `list-head list-row-${kind === 'tapdance' ? 'td' : kind}`);
  for (const h of HEADS[kind]) head.append(el('span', '', h));
  const body = el('div', 'list-body');
  root.append(head, body);
  let lastSig = '';

  return {
    el: root,
    render({ state, opts }: TabRenderContext): void {
      const slot = kind === 'tapdance' ? state.lists.tapDance : kind === 'combo' ? state.lists.combo : state.lists.macro;
      const sig = JSON.stringify([slot, opts.os, opts.swapCtrlCmd, opts.symbolLayout]);
      if (sig === lastSig) return;
      lastSig = sig;
      const o: DecodeOptions = { os: opts.os, swapCtrlCmd: opts.swapCtrlCmd, symbolLayout: opts.symbolLayout };
      const msg = listMessage(slot.state, slot.items.length);
      head.hidden = msg !== null;
      body.replaceChildren();
      if (msg !== null) {
        body.append(el('div', 'list-empty', msg));
        return;
      }
      for (const item of slot.items) {
        if (kind === 'tapdance') body.append(tapDanceRow(item as TapDance, o));
        else if (kind === 'combo') body.append(comboRow(item as Combo, o));
        else body.append(macroRow(item as Macro, o));
      }
    },
  };
}
