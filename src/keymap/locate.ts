import type { Combo, ListSlot, TapDance } from '../hid/lists';
import { isEmptyCode } from '../hid/lists';
import { decodeKey, MACRO_BASE, TAP_DANCE_BASE, type DecodeOptions, type KeyView, type Keymap } from './keycodes';

export interface Location {
  layer: number;
  keys: string[];
}

function positionsOf(km: Keymap, layer: number, code: number): string[] {
  const out: string[] = [];
  km[layer].forEach((row, r) => row.forEach((c, i) => { if (c === code) out.push(r + ',' + i); }));
  return out;
}

export function locateCode(km: Keymap, code: number): Location | null {
  for (let layer = 0; layer < km.length; layer++) {
    const keys = positionsOf(km, layer, code);
    if (keys.length) return { layer, keys };
  }
  return null;
}

export const locateTapDance = (km: Keymap, index: number): Location | null => locateCode(km, TAP_DANCE_BASE + index);
export const locateMacro = (km: Keymap, index: number): Location | null => locateCode(km, MACRO_BASE + index);

// A combo stores keycodes, not positions, so the layer that holds the whole set is the only place where pressing them together makes sense.
// When no layer holds them all, show the layer where the most of them live.
export function locateCombo(km: Keymap, combo: Combo): Location | null {
  const codes = [...new Set(combo.keys.filter((c) => !isEmptyCode(c)))];
  if (!codes.length) return null;
  for (let layer = 0; layer < km.length; layer++) {
    const found = codes.map((c) => positionsOf(km, layer, c));
    if (found.every((p) => p.length)) return { layer, keys: found.flat() };
  }
  const best = new Map<number, string[]>();
  for (const c of codes) {
    const hit = locateCode(km, c);
    if (hit) best.set(hit.layer, [...(best.get(hit.layer) ?? []), ...hit.keys]);
  }
  let pick: Location | null = null;
  for (const [layer, keys] of [...best].sort((a, b) => a[0] - b[0])) {
    if (!pick || keys.length > pick.keys.length) pick = { layer, keys };
  }
  return pick;
}

// Shows what a tap-dance key does instead of its bare number, in the same shape as a hold-capable key.
// Falls back to null (the caller shows "TD0") while the list is unread, failed or the entry is empty.
export function tapDanceKeyView(code: number, slot: ListSlot<TapDance>, o: DecodeOptions): KeyView | null {
  if (code < TAP_DANCE_BASE || code >= TAP_DANCE_BASE + 0x100 || slot.state !== 'ok') return null;
  const td = slot.items.find((t) => t.index === code - TAP_DANCE_BASE);
  if (!td) return null;
  const name = (c: number): string => (isEmptyCode(c) ? '' : decodeKey(c, o).main);
  const tap = name(td.tap);
  const hold = name(td.hold);
  if (!tap && !hold) return null;
  const main = tap || 'TD' + td.index;
  return {
    main,
    sub: hold ? '長押し ' + hold : '',
    cls: 'dual' + (main.length > 4 ? ' sm' : ''),
  };
}
