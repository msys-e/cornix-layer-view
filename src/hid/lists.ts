export interface TapDance {
  index: number;
  tap: number;
  hold: number;
  double: number;
  tapHold: number;
  termMs: number;
}

export interface Combo {
  index: number;
  keys: number[];
  output: number;
}

export type MacroStep =
  | { kind: 'text'; text: string }
  | { kind: 'tap' | 'down' | 'up'; code: number }
  | { kind: 'delay'; ms: number }
  | { kind: 'unknown'; bytes: number[] };

export interface Macro {
  index: number;
  steps: MacroStep[];
}

export interface Counts {
  tapDance: number;
  combo: number;
  keyOverride: number;
}

export type LoadState = 'pending' | 'loading' | 'ok' | 'error';

export interface ListSlot<T> {
  state: LoadState;
  items: T[];
}

export interface Lists {
  tapDance: ListSlot<TapDance>;
  combo: ListSlot<Combo>;
  macro: ListSlot<Macro>;
}

export function createLists(state: LoadState = 'pending'): Lists {
  return {
    tapDance: { state, items: [] },
    combo: { state, items: [] },
    macro: { state, items: [] },
  };
}

const le16 = (r: Uint8Array, o: number): number => r[o] | (r[o + 1] << 8);

// Code 1 (transparent) fills unused slots in some firmwares, so it counts as empty like 0 does.
export const isEmptyCode = (code: number): boolean => code === 0 || code === 1;

export function parseCounts(r: Uint8Array): Counts {
  return { tapDance: r[0], combo: r[1], keyOverride: r[2] };
}

export function parseTapDance(index: number, r: Uint8Array): TapDance | null {
  if (r[0] !== 0) throw new Error('タップダンスの読み取りに失敗しました');
  const td: TapDance = {
    index, tap: le16(r, 1), hold: le16(r, 3), double: le16(r, 5), tapHold: le16(r, 7), termMs: le16(r, 9),
  };
  return [td.tap, td.hold, td.double, td.tapHold].every(isEmptyCode) ? null : td;
}

export function parseCombo(index: number, r: Uint8Array): Combo | null {
  if (r[0] !== 0) throw new Error('コンボの読み取りに失敗しました');
  const keys = [le16(r, 1), le16(r, 3), le16(r, 5), le16(r, 7)];
  const output = le16(r, 9);
  return keys.every(isEmptyCode) ? null : { index, keys: keys.filter((k) => !isEmptyCode(k)), output };
}

const QMK_PREFIX = 0x01;
const OP_TAP = 1;
const OP_DOWN = 2;
const OP_UP = 3;
const OP_DELAY = 4;
const OP_EXT_TAP = 5;
const OP_EXT_DOWN = 6;
const OP_EXT_UP = 7;

const KIND_OF_OP: Readonly<Record<number, 'tap' | 'down' | 'up'>> = {
  [OP_TAP]: 'tap', [OP_DOWN]: 'down', [OP_UP]: 'up',
  [OP_EXT_TAP]: 'tap', [OP_EXT_DOWN]: 'down', [OP_EXT_UP]: 'up',
};

function pushText(out: MacroStep[], ch: string): void {
  const last = out[out.length - 1];
  if (last && last.kind === 'text') last.text += ch;
  else out.push({ kind: 'text', text: ch });
}

// Vial/QMK dynamic-macro layout. Anything this does not recognise is kept as an `unknown` step instead of
// being skipped, because the RMK implementation is not guaranteed to match.
export function parseMacroSteps(seg: ArrayLike<number>): MacroStep[] {
  const out: MacroStep[] = [];
  const n = seg.length;
  for (let i = 0; i < n;) {
    const b = seg[i];
    if (b >= 0x20 && b <= 0x7E) {
      pushText(out, String.fromCharCode(b));
      i += 1;
      continue;
    }
    if (b !== QMK_PREFIX || i + 1 >= n) {
      out.push({ kind: 'unknown', bytes: [b] });
      i += 1;
      continue;
    }
    const op = seg[i + 1];
    const kind = KIND_OF_OP[op];
    if (kind && op <= OP_UP && i + 2 < n) {
      out.push({ kind, code: seg[i + 2] });
      i += 3;
    } else if (kind && op >= OP_EXT_TAP && i + 3 < n) {
      out.push({ kind, code: seg[i + 2] | (seg[i + 3] << 8) });
      i += 4;
    } else if (op === OP_DELAY && i + 3 < n && seg[i + 2] >= 1 && seg[i + 3] >= 1) {
      out.push({ kind: 'delay', ms: seg[i + 2] - 1 + (seg[i + 3] - 1) * 255 });
      i += 4;
    } else {
      out.push({ kind: 'unknown', bytes: Array.from({ length: n - i }, (_, k) => seg[i + k]) });
      break;
    }
  }
  return out;
}

export function splitMacros(buf: Uint8Array, count: number): Macro[] {
  const out: Macro[] = [];
  let start = 0;
  let index = 0;
  for (let i = 0; i < buf.length && index < count; i++) {
    if (buf[i] !== 0) continue;
    const steps = parseMacroSteps(buf.subarray(start, i));
    if (steps.length) out.push({ index, steps });
    start = i + 1;
    index++;
  }
  return out;
}

export function countTerminators(buf: Uint8Array): number {
  let n = 0;
  for (const b of buf) if (b === 0) n++;
  return n;
}
