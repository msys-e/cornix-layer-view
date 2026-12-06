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
  active: number[];
  held: HeldKey[];
}

export interface Tracker {
  update(pressed: readonly Pos[], now: number): TrackerState;
  readonly layer: number;
  readonly active: number[];
  readonly held: HeldKey[];
}

// A transparent key falls through to the next layer that is switched on, not to the layer
// numbered just below: holding L3 alone shows L0 underneath, even if L1 and L2 have keys there.
// `active` lists the layers that are on, highest first.
export function resolveKey(km: Keymap, active: readonly number[], r: number, c: number): { code: number; layer: number } {
  for (const l of active) {
    if (l < 0 || l >= km.length) continue;
    const code = km[l][r][c];
    if (code !== 1) return { code, layer: l };
  }
  return { code: 0, layer: 0 };
}

export function resolveEncoder(
  enc: EncoderMap, active: readonly number[], idx: number,
): EncoderAssign & { fall: boolean } {
  for (const l of active) {
    if (l < 0 || l >= enc.length) continue;
    const e = enc[l][idx];
    if (e && !(e.ccw === 1 && e.cw === 1)) return { ccw: e.ccw, cw: e.cw, fall: l !== active[0] };
  }
  return { ccw: 0, cw: 0, fall: false };
}

const isModTap = (code: number): boolean => code >= 0x2000 && code < 0x4000;
const isLayerTap = (code: number): boolean => code >= 0x4000 && code < 0x5000;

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
    const tapHold = isModTap(h.code) || isLayerTap(h.code);
    if (h.code >= 0x100 && !tapHold) continue;
    if (tapHold && (h.other || now - h.t >= tapHoldMs)) continue;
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
  let active: number[] = [0];

  function compute(now: number): number[] {
    const on = new Set<number>([defaultLayer]);
    for (const n of toggles) on.add(n);
    for (const h of held.values()) {
      const a = h.action;
      if (!a) continue;
      if (a.type === 'MO' || a.type === 'TT' || a.type === 'OSL') on.add(a.n);
      else if (a.type === 'LT' && (h.other || now - h.t >= tapHoldMs)) on.add(a.n);
    }
    return [...on].filter((n) => n >= defaultLayer && n < km.length).sort((a, b) => b - a);
  }

  function update(pressed: readonly Pos[], now: number): TrackerState {
    const keys = new Set(pressed.map(([r, c]) => r + ',' + c));
    for (const k of [...held.keys()]) if (!keys.has(k)) held.delete(k);
    const fresh = pressed.filter(([r, c]) => !held.has(r + ',' + c));
    const isLayerKey = ([r, c]: Pos): boolean => !!layerAction(resolveKey(km, active, r, c).code);
    fresh.sort((a, b) => Number(isLayerKey(b)) - Number(isLayerKey(a)));
    for (const [r, c] of fresh) {
      for (const h of held.values()) h.other = true;
      active = compute(now);
      const code = resolveKey(km, active, r, c).code;
      const action = layerAction(code);
      held.set(r + ',' + c, { r, c, code, layerAtPress: active[0], t: now, other: false, action });
      if (action && action.type === 'TG') {
        if (toggles.has(action.n)) toggles.delete(action.n); else toggles.add(action.n);
      } else if (action && (action.type === 'DF' || action.type === 'TO')) {
        defaultLayer = action.n;
        toggles.clear();
      }
    }
    active = compute(now);
    return { layer: active[0], active: [...active], held: [...held.values()] };
  }

  return { update, get layer() { return active[0]; }, get active() { return [...active]; }, get held() { return [...held.values()]; } };
}
