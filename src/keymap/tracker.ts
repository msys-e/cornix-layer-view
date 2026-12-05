import { layerAction, type EncoderAssign, type EncoderMap, type Keymap, type LayerAction } from './keycodes';

export const DEFAULT_TAP_HOLD_MS = 250;

export type Pos = readonly [number, number];
export type ImeState = 'kana' | 'eisu' | null;

export interface HeldKey {
  r: number;
  c: number;
  code: number;
  layerAtPress: number;
  t: number;
  other: boolean;
  action: LayerAction | null;
}

export interface TrackerState {
  layer: number;
  held: HeldKey[];
}

export interface Tracker {
  update(pressed: readonly Pos[], now: number): TrackerState;
  readonly layer: number;
  readonly held: HeldKey[];
}

export function resolveKey(km: Keymap, layer: number, r: number, c: number): { code: number; layer: number } {
  for (let l = Math.min(layer, km.length - 1); l >= 0; l--) {
    const code = km[l][r][c];
    if (code !== 1) return { code, layer: l };
  }
  return { code: 0, layer: 0 };
}

export function resolveEncoder(
  enc: EncoderMap, layer: number, idx: number,
): EncoderAssign & { fall: boolean } {
  for (let l = Math.min(layer, enc.length - 1); l >= 0; l--) {
    const e = enc[l][idx];
    if (e && !(e.ccw === 1 && e.cw === 1)) return { ccw: e.ccw, cw: e.cw, fall: l !== layer };
  }
  return { ccw: 0, cw: 0, fall: false };
}

const isModTap = (code: number): boolean => code >= 0x2000 && code < 0x4000;

export function isShiftHeld(held: readonly HeldKey[], now: number, tapHoldMs: number): boolean {
  return held.some((h) => h.code === 0xE1 || h.code === 0xE5
    || (isModTap(h.code) && ((h.code >> 8) & 2) && (h.other || now - h.t >= tapHoldMs)));
}

export function imeAfterRelease(
  prev: readonly HeldKey[], cur: readonly HeldKey[], now: number, ime: ImeState, tapHoldMs: number,
): ImeState {
  const still = new Set(cur.map((h) => h.r + ',' + h.c));
  for (const h of prev) {
    if (still.has(h.r + ',' + h.c)) continue;
    const mt = isModTap(h.code);
    if (h.code >= 0x100 && !mt) continue;
    if (mt && (h.other || now - h.t >= tapHoldMs)) continue;
    const kc = h.code & 0xFF;
    if (kc === 0x90 || kc === 0x88 || kc === 0x8A) ime = 'kana';
    if (kc === 0x91 || kc === 0x8B) ime = 'eisu';
  }
  return ime;
}

export function createTracker(km: Keymap, opts?: { tapHoldMs?: number }): Tracker {
  const tapHoldMs = opts?.tapHoldMs ?? DEFAULT_TAP_HOLD_MS;
  const held = new Map<string, HeldKey>();
  const toggles = new Set<number>();
  let defaultLayer = 0;
  let layer = 0;

  function compute(now: number): number {
    let top = defaultLayer;
    for (const n of toggles) top = Math.max(top, n);
    for (const h of held.values()) {
      const a = h.action;
      if (!a) continue;
      if (a.type === 'MO' || a.type === 'TT' || a.type === 'OSL') top = Math.max(top, a.n);
      else if (a.type === 'LT' && (h.other || now - h.t >= tapHoldMs)) top = Math.max(top, a.n);
    }
    return Math.min(top, km.length - 1);
  }

  function update(pressed: readonly Pos[], now: number): TrackerState {
    const keys = new Set(pressed.map(([r, c]) => r + ',' + c));
    for (const k of [...held.keys()]) if (!keys.has(k)) held.delete(k);
    const fresh = pressed.filter(([r, c]) => !held.has(r + ',' + c));
    const isLayerKey = ([r, c]: Pos): boolean => !!layerAction(resolveKey(km, layer, r, c).code);
    fresh.sort((a, b) => Number(isLayerKey(b)) - Number(isLayerKey(a)));
    for (const [r, c] of fresh) {
      for (const h of held.values()) h.other = true;
      layer = compute(now);
      const code = resolveKey(km, layer, r, c).code;
      const action = layerAction(code);
      held.set(r + ',' + c, { r, c, code, layerAtPress: layer, t: now, other: false, action });
      if (action && action.type === 'TG') {
        if (toggles.has(action.n)) toggles.delete(action.n); else toggles.add(action.n);
      } else if (action && (action.type === 'DF' || action.type === 'TO')) {
        defaultLayer = action.n;
        toggles.clear();
      }
    }
    layer = compute(now);
    return { layer, held: [...held.values()] };
  }

  return { update, get layer() { return layer; }, get held() { return [...held.values()]; } };
}
