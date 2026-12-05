import type { BoardDef } from '../boards/types';
import { decodeKey, type KeyView } from '../keymap/keycodes';
import type { OsKind, SymbolLayout } from '../keymap/keycodes';
import { isShiftHeld, resolveEncoder, resolveKey } from '../keymap/tracker';
import type { ViewState } from '../app/session';

export interface RenderOptions {
  os: OsKind;
  swapCtrlCmd: boolean;
  symbolLayout: SymbolLayout;
  kanaLegends: boolean;
  tapHoldMs: number;
}

interface Rec { el: HTMLElement; sig: string }

export interface BoardView {
  readonly el: HTMLElement;
  readonly keyEls: ReadonlyMap<string, HTMLElement>;
  render(state: ViewState, o: RenderOptions): void;
}

export function layerBadgeText(layer: number, layerCount: number | null, ime: 'kana' | 'eisu' | null): string {
  if (layerCount === null) return 'キーマップ未取得';
  const tail = ime === 'kana' ? '  /  かな' : ime === 'eisu' ? '  /  英数' : '';
  return `L${layer}  /  全${layerCount}レイヤー${tail}`;
}

export function createBoardView(parent: HTMLElement, board: BoardDef): BoardView {
  const stage = document.createElement('div');
  stage.id = 'stage';
  const badge = document.createElement('div');
  badge.id = 'layerBadge';
  const area = document.createElement('div');
  area.id = 'board';
  stage.append(badge, area);
  parent.append(stage);

  const keys = new Map<string, Rec>();
  const encs: Rec[] = [];
  const u = (n: number) => `calc(var(--u) * ${n})`;

  for (const p of board.keys) {
    const el = document.createElement('div');
    el.className = 'k trns' + (p.thumb ? ' thumb' : '') + (p.enc ? ' enc' : '');
    el.style.left = u(p.x);
    el.style.top = u(p.y);
    if (p.rot) el.style.transform = `rotate(${p.rot}deg)`;
    area.append(el);
    keys.set(p.r + ',' + p.c, { el, sig: '' });
  }
  for (const p of board.encoders) {
    const el = document.createElement('div');
    el.className = 'e';
    el.style.left = u(p.x);
    el.style.top = u(p.y);
    area.append(el);
    encs.push({ el, sig: '' });
  }

  function fillKey(rec: Rec, d: KeyView, extraCls: string): void {
    const cls = 'k ' + d.cls + extraCls;
    const sig = cls + '|' + d.main + '|' + d.sub;
    if (rec.sig === sig) return;
    rec.sig = sig;
    rec.el.className = cls;
    rec.el.replaceChildren();
    const m = document.createElement('span');
    m.textContent = d.main;
    rec.el.append(m);
    if (d.sub) {
      const s = document.createElement('small');
      s.textContent = d.sub;
      rec.el.append(s);
    }
  }

  function render(state: ViewState, o: RenderOptions): void {
    const km = state.km;
    const layer = state.layer;
    badge.textContent = layerBadgeText(layer, km ? km.length : null, state.ime);
    const held = new Set(state.held.map((h) => h.r + ',' + h.c));
    const shifted = isShiftHeld(state.held, performance.now(), o.tapHoldMs);
    const base = { os: o.os, swapCtrlCmd: o.swapCtrlCmd, symbolLayout: o.symbolLayout };
    for (const p of board.keys) {
      const key = p.r + ',' + p.c;
      const rec = keys.get(key)!;
      const extra = (p.thumb ? ' thumb' : '') + (p.enc ? ' enc' : '')
        + (held.has(key) ? ' on' : '') + (state.unlockKeys.has(key) ? ' unl' : '');
      if (!km) { fillKey(rec, { main: '', sub: '', cls: 'trns' }, extra); continue; }
      const res = resolveKey(km, layer, p.r, p.c);
      const d = decodeKey(res.code, { ...base, shifted, kana: o.kanaLegends && state.ime === 'kana' });
      fillKey(rec, d, extra + (res.layer !== layer && res.code !== 0 ? ' fall' : ''));
    }
    encs.forEach((rec, i) => {
      if (!state.enc) { rec.el.textContent = ''; rec.sig = ''; return; }
      const res = resolveEncoder(state.enc, layer, i);
      const a = decodeKey(res.ccw, base).main || '-';
      const b = decodeKey(res.cw, base).main || '-';
      const sig = a + '|' + b + '|' + res.fall;
      if (rec.sig === sig) return;
      rec.sig = sig;
      rec.el.className = 'e' + (res.fall ? ' fall' : '');
      rec.el.replaceChildren();
      for (const t of ['↺ ' + a, '↻ ' + b]) {
        const s = document.createElement('span');
        s.textContent = t;
        rec.el.append(s);
      }
    });
  }

  return {
    el: stage,
    keyEls: new Map([...keys].map(([k, r]) => [k, r.el])),
    render,
  };
}
