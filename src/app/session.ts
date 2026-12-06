import type { BoardDef } from '../boards/types';
import {
  pollUnlock, readEncoders, readKeymap, readPressed, readUnlock, startUnlock, hello, readLists,
} from '../hid/protocol';
import { Link } from '../hid/link';
import { createLists, type Lists } from '../hid/lists';
import { HidTransport, isTargetDevice, type Transport } from '../hid/transport';
import type { EncoderMap, Keymap } from '../keymap/keycodes';
import {
  createTracker, imeAfterRelease, type HeldKey, type ImeState, type Tracker,
} from '../keymap/tracker';
import type { Settings } from '../settings';
import type { WindowOwner } from './owner';
import type { Phase } from './phase';

export const MIN_POLL_INTERVAL_MS = 15;
export const UNLOCK_RECHECK_MS = 5000;
export const UNLOCK_POLL_MS = 200;
export const RECONNECT_MS = 1500;

export interface ViewState {
  km: Keymap | null;
  enc: EncoderMap | null;
  layer: number;
  active: number[];
  held: HeldKey[];
  ime: ImeState;
  unlockKeys: Set<string>;
  lists: Lists;
}

export function createViewState(): ViewState {
  return { km: null, enc: null, layer: 0, active: [0], held: [], ime: null, unlockKeys: new Set(), lists: createLists() };
}

export interface SessionUi {
  setPhase(phase: Phase, detail?: string): void;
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
  ui.setPhase('unlock');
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
  ui.setPhase('loading');
  await link.drain(400);
  await hello(link);
  const km = await readKeymap(link, board, (a, b) => ui.setPhase('loading', `${Math.round((a / b) * 100)}%`));
  ui.setPhase('loading');
  const enc = await readEncoders(link, km.length, board);
  let tapHoldMs = d.getSettings().tapHoldMs;
  let tracker: Tracker = createTracker(km, { tapHoldMs });
  state.km = km;
  state.enc = enc;
  state.held = [];
  state.layer = 0;
  state.active = [0];
  state.ime = null;
  const lists = createLists('loading');
  state.lists = lists;
  ui.changed();
  await ensureUnlocked(link, alive, d);
  ui.setPhase('connected');
  void readLists(link, lists, () => { if (alive() && state.lists === lists) ui.changed(); });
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
    state.active = s.active;
    ui.changed();
    if (performance.now() - lastCheck > UNLOCK_RECHECK_MS) {
      lastCheck = performance.now();
      const u = await readUnlock(link);
      if (!u.unlocked) { await ensureUnlocked(link, alive, d); ui.setPhase('connected'); }
    }
    const rest = MIN_POLL_INTERVAL_MS - (performance.now() - started);
    if (rest > 0) await sleep(rest);
  }
}

export const SUPERSEDED_MESSAGE = '別の窓が接続したため、この窓は停止しました';

export const DISCONNECT_MESSAGE = '切断しました';

export class Connection {
  private currentLink: Link | null = null;
  private loop: Promise<void> | null = null;
  private userStopped = false;

  constructor(private readonly d: SessionDeps, private readonly owner: WindowOwner) {}

  get stoppedByUser(): boolean {
    return this.userStopped;
  }

  abort(reason: string): void {
    this.currentLink?.abort(new Error(reason));
  }

  // Awaiting the loop keeps a quick stop-then-start from being swallowed by the old loop's `running` guard.
  async stop(): Promise<void> {
    this.userStopped = true;
    this.abort(DISCONNECT_MESSAGE);
    await this.loop;
  }

  async start(): Promise<void> {
    if (this.loop) return;
    this.userStopped = false;
    this.owner.claim();
    this.loop = this.run().finally(() => { this.loop = null; });
    await this.loop;
  }

  private async run(): Promise<void> {
    const { ui, board } = this.d;
    const alive = (): boolean => !this.owner.superseded && !this.userStopped;
    for (;;) {
      if (this.userStopped) {
        Object.assign(this.d.state, createViewState());
        ui.setPhase('idle');
        ui.changed();
        return;
      }
      if (this.owner.superseded) {
        ui.setPhase('stopped', SUPERSEDED_MESSAGE);
        return;
      }
      try {
        const dev = (await navigator.hid.getDevices()).find((x) => isTargetDevice(x, board));
        if (!dev) {
          ui.setPhase('reconnecting', 'キーボードが見つかりません。電源と接続を確認してください');
          await sleep(RECONNECT_MS);
          continue;
        }
        if (!dev.opened) await dev.open();
        const t: Transport = new HidTransport(dev);
        const link = new Link(t);
        this.currentLink = link;
        try {
          if (alive()) await runSession(link, alive, this.d);
        } finally {
          t.dispose();
          this.currentLink = null;
          try { await dev.close(); } catch { /* already closed */ }
        }
      } catch (e) {
        if (alive()) ui.setPhase('reconnecting', `通信失敗: ${(e as Error).message}`);
      }
      if (alive()) await sleep(RECONNECT_MS);
    }
  }
}
