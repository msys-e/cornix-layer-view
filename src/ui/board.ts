import type { BoardDef } from '../boards/types';
import { decodeKey, decodeKeyParts, type DecodeOptions, type KeyView } from '../keymap/keycodes';
import { tapDanceKeyView, type Location } from '../keymap/locate';
import type { OsKind, SymbolLayout } from '../keymap/keycodes';
import { isShiftHeld, resolveEncoder, resolveKey } from '../keymap/tracker';
import type { ViewState } from '../app/session';
import { glyphOffsetEm } from './glyph';
import { ICONS, svgIcon } from './icons';
import { createNoticeView, type NoticeSpec } from './notice';
import type { TabRenderContext, TabView } from './tabs';

export interface RenderOptions {
  os: OsKind;
  swapCtrlCmd: boolean;
  symbolLayout: SymbolLayout;
  kanaLegends: boolean;
  tapHoldMs: number;
}

interface Rec { el: HTMLElement; sig: string }

export interface BoardView extends TabView {
  readonly keyEls: ReadonlyMap<string, HTMLElement>;
  renderLocate(ctx: TabRenderContext, loc: Location): void;
  setNotice(spec: NoticeSpec | null, pct: number, opacity: number): void;
}

export function layerName(layer: number): string {
  return `L${layer}`;
}

export function keySizeClass(main: string): string {
  const n = [...main].length;
  return n > 4 ? ' xs' : n > 2 ? ' sm' : '';
}

const u = (n: number): string => `calc(var(--u) * ${n})`;

function span(cls: string): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = cls;
  return s;
}

function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

interface EncoderEls {
  card: HTMLElement;
  knob: HTMLElement;
  knobText: HTMLElement;
  ccw: HTMLElement;
  cw: HTMLElement;
  ccwMods: HTMLElement;
  ccwKey: HTMLElement;
  cwMods: HTMLElement;
  cwKey: HTMLElement;
}

function createEncoderCard(): EncoderEls {
  const card = document.createElement('div');
  card.className = 'enc';
  const ccw = document.createElement('div');
  ccw.className = 'enc-turn';
  const ccwMods = span('enc-mods');
  const ccwKey = span('enc-key');
  const left = svgIcon(ICONS.turnLeft, 11, 2.4);
  left.setAttribute('role', 'img');
  left.setAttribute('aria-label', '左に回す');
  ccw.append(left, ccwMods, ccwKey);
  const knob = document.createElement('div');
  knob.className = 'knob';
  const tick = span('knob-tick');
  tick.setAttribute('aria-hidden', 'true');
  const knobText = span('knob-text');
  knob.append(tick, knobText);
  const cw = document.createElement('div');
  cw.className = 'enc-turn';
  const cwMods = span('enc-mods');
  const cwKey = span('enc-key');
  const right = svgIcon(ICONS.turnRight, 11, 2.4);
  right.setAttribute('role', 'img');
  right.setAttribute('aria-label', '右に回す');
  cw.append(cwKey, cwMods, right);
  card.append(ccw, knob, cw);
  return { card, knob, knobText, ccw, cw, ccwMods, ccwKey, cwMods, cwKey };
}

export function createBoardView(board: BoardDef, onConnect: () => void): BoardView {
  const stage = document.createElement('div');
  stage.className = 'stage';
  const pipChip = span('pip-chip');
  const wrap = document.createElement('div');
  wrap.className = 'board-wrap';
  const area = document.createElement('div');
  area.className = 'board';
  const notice = createNoticeView(onConnect);
  wrap.append(area, notice.el);
  stage.append(pipChip, wrap);

  const keys = new Map<string, Rec>();
  const encs: EncoderEls[] = [];

  for (const p of board.keys) {
    const el = document.createElement('div');
    el.className = 'k' + (p.thumb ? ' thumb' : '');
    el.style.left = u(p.x);
    el.style.top = u(p.y);
    if (p.rot) el.style.transform = `rotate(${p.rot}deg)`;
    area.append(el);
    keys.set(p.r + ',' + p.c, { el, sig: '' });
  }
  const keyEls = new Map<string, HTMLElement>([...keys].map(([k, r]) => [k, r.el]));
  for (const p of board.encoders) {
    const e = createEncoderCard();
    e.card.style.left = u(p.x);
    e.card.style.top = u(p.y);
    e.card.style.width = u(p.w);
    e.card.style.height = u(p.h);
    area.append(e.card);
    encs.push(e);
    keyEls.set(p.matrix.r + ',' + p.matrix.c, e.knob);
  }

  function fillKey(rec: Rec, d: KeyView, extra: string): void {
    const cls = 'k ' + d.cls + keySizeClass(d.main) + extra;
    const sig = cls + '|' + d.main + '|' + d.sub;
    if (rec.sig === sig) return;
    rec.sig = sig;
    rec.el.className = cls;
    rec.el.replaceChildren();
    const m = document.createElement('span');
    m.className = 'k-main';
    m.textContent = d.main;
    const dy = glyphOffsetEm(d.main);
    if (dy) m.style.transform = `translateY(${dy}em)`;
    rec.el.append(m);
    if (d.sub) {
      const s = document.createElement('span');
      s.className = 'k-sub';
      s.textContent = d.sub;
      rec.el.append(s);
    }
  }

  function draw(state: ViewState, o: RenderOptions, marks: ReadonlySet<string> | null): void {
    const km = state.km;
    const layer = state.layer;
    setText(pipChip, layerName(layer));
    const held = new Set(state.held.map((h) => h.r + ',' + h.c));
    const shifted = isShiftHeld(state.held, performance.now(), o.tapHoldMs);
    const base = { os: o.os, swapCtrlCmd: o.swapCtrlCmd, symbolLayout: o.symbolLayout };
    const decodeWithLists = (code: number, opts: DecodeOptions): KeyView =>
      tapDanceKeyView(code, state.lists.tapDance, opts) ?? decodeKey(code, opts);
    for (const p of board.keys) {
      const key = p.r + ',' + p.c;
      const rec = keys.get(key)!;
      const extra = (p.thumb ? ' thumb' : '') + (held.has(key) || marks?.has(key) ? ' on' : '') + (state.unlockKeys.has(key) ? ' unl' : '');
      if (!km) { fillKey(rec, { main: '', sub: '', cls: 'trns' }, extra); continue; }
      const res = resolveKey(km, state.active, p.r, p.c);
      const d = decodeWithLists(res.code, { ...base, shifted, kana: o.kanaLegends && state.ime === 'kana' });
      const dim = marks ? !marks.has(key) : res.layer !== layer && res.code !== 0;
      fillKey(rec, d, extra + (dim ? ' fall' : ''));
    }
    board.encoders.forEach((p, i) => {
      const e = encs[i];
      const key = p.matrix.r + ',' + p.matrix.c;
      e.knob.classList.toggle('on', held.has(key) || !!marks?.has(key));
      if (!state.enc || !km) {
        for (const t of [e.ccwMods, e.ccwKey, e.cwMods, e.cwKey, e.knobText]) setText(t, '');
        return;
      }
      const res = resolveEncoder(state.enc, state.active, i);
      const a = decodeKeyParts(res.ccw, base);
      const b = decodeKeyParts(res.cw, base);
      setText(e.ccwMods, a.mods);
      setText(e.ccwKey, a.key || '-');
      setText(e.cwMods, b.mods);
      setText(e.cwKey, b.key || '-');
      e.ccw.classList.toggle('fall', !!marks || res.fall);
      e.cw.classList.toggle('fall', !!marks || res.fall);
      const push = resolveKey(km, state.active, p.matrix.r, p.matrix.c);
      setText(e.knobText, decodeWithLists(push.code, base).main);
      e.knob.classList.toggle('fall', marks ? !marks.has(key) : push.layer !== layer && push.code !== 0);
    });
  }

  return {
    el: stage,
    keyEls,
    render: (ctx) => draw(ctx.state, ctx.opts, null),
    renderLocate({ state, opts }, loc) {
      const active = loc.layer === 0 ? [0] : [loc.layer, 0];
      draw({ ...state, layer: loc.layer, active, held: [], unlockKeys: new Set() }, opts, new Set(loc.keys));
    },
    setNotice(spec, pct, opacity) {
      notice.render(spec, pct);
      area.style.opacity = String(opacity);
    },
  };
}
