import type { BoardDef } from '../boards/types';
import {
  pollUnlock, readEncoders, readKeymap, readPressed, readUnlock, startUnlock, hello,
} from '../hid/protocol';
import { Link } from '../hid/link';
import { HidTransport, isTargetDevice, type Transport } from '../hid/transport';
import type { EncoderMap, Keymap } from '../keymap/keycodes';
import {
  createTracker, imeAfterRelease, type HeldKey, type ImeState, type Tracker,
} from '../keymap/tracker';
import type { Settings } from '../settings';
import type { WindowOwner } from './owner';

export const MIN_POLL_INTERVAL_MS = 15;
export const UNLOCK_RECHECK_MS = 5000;
export const UNLOCK_POLL_MS = 200;
export const RECONNECT_MS = 1500;

export interface ViewState {
  km: Keymap | null;
  enc: EncoderMap | null;
  layer: number;
  held: HeldKey[];
  ime: ImeState;
  unlockKeys: Set<string>;
}

export function createViewState(): ViewState {
  return { km: null, enc: null, layer: 0, held: [], ime: null, unlockKeys: new Set() };
}

export interface SessionUi {
  setStatus(msg: string, isErr?: boolean): void;
  showUnlock(on: boolean, pct?: number, text?: string): void;
  changed(): void;
}

export interface SessionDeps {
  board: BoardDef;
  state: ViewState;
  ui: SessionUi;
  getSettings: () => Settings;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function unlockPercent(remaining: number, max: number): number {
  return max ? Math.round((1 - remaining / max) * 100) : 0;
}

export async function ensureUnlocked(link: Link, alive: () => boolean, d: SessionDeps): Promise<void> {
  const { state, ui } = d;
  const st = await readUnlock(link);
  if (st.unlocked) {
    ui.showUnlock(false);
    state.unlockKeys = new Set();
    ui.changed();
    return;
  }
  state.unlockKeys = new Set(st.keys.map(([r, c]) => r + ',' + c));
  ui.showUnlock(true, 0, '');
  ui.setStatus('解錠待ち: 青く点滅しているキーを長押ししてください');
  ui.changed();
  if (!st.inProgress) await startUnlock(link);
  let max = 0;
  while (alive()) {
    await sleep(UNLOCK_POLL_MS);
    const r = await pollUnlock(link);
    if (r.unlocked) break;
    if (!r.inProgress) { await startUnlock(link); continue; }
    max = Math.max(max, r.remaining);
    const pct = unlockPercent(r.remaining, max);
    ui.showUnlock(true, pct, pct + '%');
  }
  ui.showUnlock(false);
  state.unlockKeys = new Set();
  ui.changed();
}

export async function runSession(link: Link, alive: () => boolean, d: SessionDeps): Promise<void> {
  const { state, ui, board } = d;
  ui.setStatus('キーマップを読み込み中');
  await link.drain(400);
  await hello(link);
  const km = await readKeymap(link, board, (a, b) => ui.setStatus(`キーマップを読み込み中 ${Math.round((a / b) * 100)}%`));
  ui.setStatus('エンコーダー割り当てを読み込み中');
  const enc = await readEncoders(link, km.length, board);
  let tapHoldMs = d.getSettings().tapHoldMs;
  let tracker: Tracker = createTracker(km, { tapHoldMs });
  state.km = km;
  state.enc = enc;
  state.held = [];
  state.layer = 0;
  state.ime = null;
  ui.changed();
  await ensureUnlocked(link, alive, d);
  ui.setStatus('接続中');
  let lastCheck = performance.now();
  while (alive()) {
    const started = performance.now();
    if (d.getSettings().tapHoldMs !== tapHoldMs) {
      tapHoldMs = d.getSettings().tapHoldMs;
      tracker = createTracker(km, { tapHoldMs });
    }
    const pressed = await readPressed(link, board);
    const now = performance.now();
    const s = tracker.update(pressed, now);
    state.ime = imeAfterRelease(state.held, s.held, now, state.ime, tapHoldMs);
    state.held = s.held;
    state.layer = s.layer;
    ui.changed();
    if (performance.now() - lastCheck > UNLOCK_RECHECK_MS) {
      lastCheck = performance.now();
      const u = await readUnlock(link);
      if (!u.unlocked) { await ensureUnlocked(link, alive, d); ui.setStatus('接続中'); }
    }
    const rest = MIN_POLL_INTERVAL_MS - (performance.now() - started);
    if (rest > 0) await sleep(rest);
  }
}

export const SUPERSEDED_MESSAGE =
  '別の窓が接続したため、この窓は停止しました。この窓で使うときは「接続」を押してください';

export class Connection {
  private currentLink: Link | null = null;
  private running = false;

  constructor(private readonly d: SessionDeps, private readonly owner: WindowOwner) {}

  abort(reason: string): void {
    this.currentLink?.abort(new Error(reason));
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.owner.claim();
    const { ui, board } = this.d;
    for (;;) {
      if (this.owner.superseded) {
        this.running = false;
        ui.setStatus(SUPERSEDED_MESSAGE, true);
        return;
      }
      try {
        const dev = (await navigator.hid.getDevices()).find((x) => isTargetDevice(x, board));
        if (!dev) {
          ui.setStatus('キーボードが見つかりません。接続ボタンで許可するか、電源・接続を確認してください', true);
          await sleep(RECONNECT_MS);
          continue;
        }
        if (!dev.opened) await dev.open();
        const t: Transport = new HidTransport(dev);
        const link = new Link(t);
        this.currentLink = link;
        try {
          await runSession(link, () => !this.owner.superseded, this.d);
        } finally {
          t.dispose();
          this.currentLink = null;
          try { await dev.close(); } catch { /* already closed */ }
        }
      } catch (e) {
        if (!this.owner.superseded) {
          ui.setStatus(`切断または通信失敗: ${(e as Error).message}。再接続を試みます`, true);
        }
      }
      if (!this.owner.superseded) await sleep(RECONNECT_MS);
    }
  }
}
