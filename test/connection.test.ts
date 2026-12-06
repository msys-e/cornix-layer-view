import { afterEach, describe, expect, it, vi } from 'vitest';
import { cornix } from '../src/boards/cornix';
import { WindowOwner } from '../src/app/owner';
import type { Phase } from '../src/app/phase';
import { Connection, createViewState, type SessionDeps } from '../src/app/session';
import { statusHint } from '../src/ui/notice';

vi.mock('../src/hid/transport', async (orig) => {
  const real = await orig<typeof import('../src/hid/transport')>();
  const { MockDevice } = await import('../src/mock');
  return { ...real, HidTransport: class extends MockDevice { constructor() { super({ unlocked: true, delay: 1 }); } } };
});

const f = cornix.hidFilters[0];
const fakeDevice = {
  vendorId: f.vendorId, productId: f.productId, opened: false,
  collections: [{ usagePage: f.usagePage, usage: f.usage }],
  open: vi.fn(async () => { fakeDevice.opened = true; }),
  close: vi.fn(async () => { fakeDevice.opened = false; }),
};

function setup() {
  vi.stubGlobal('navigator', { hid: { getDevices: async () => [fakeDevice] } });
  const phases: Phase[] = [];
  const state = createViewState();
  const deps: SessionDeps = {
    board: cornix, state,
    ui: { setPhase: (p) => { phases.push(p); }, showUnlock: () => {}, changed: () => {} },
    getSettings: () => ({ tapHoldMs: 200 }) as never,
  };
  const owner = new WindowOwner(null, { addEventListener: (() => {}) as never }, () => {});
  return { conn: new Connection(deps, owner), phases, state };
}

const until = async (cond: () => boolean): Promise<void> => {
  for (let i = 0; i < 400 && !cond(); i++) await new Promise((r) => setTimeout(r, 10));
  expect(cond()).toBe(true);
};

afterEach(() => { vi.unstubAllGlobals(); fakeDevice.open.mockClear(); fakeDevice.close.mockClear(); });

describe('Connection の切断', () => {
  it('stop で機器を閉じて idle に戻り、自動ではつなぎ直さず、start で再接続する', async () => {
    const { conn, phases, state } = setup();
    void conn.start();
    await until(() => phases.at(-1) === 'connected');
    expect(state.km).not.toBeNull();

    await conn.stop();
    expect(phases.at(-1)).toBe('idle');
    expect(conn.stoppedByUser).toBe(true);
    expect(fakeDevice.close).toHaveBeenCalledTimes(1);
    expect(state.km).toBeNull();

    const n = phases.length;
    await new Promise((r) => setTimeout(r, 1800));
    expect(phases.length).toBe(n);
    expect(fakeDevice.open).toHaveBeenCalledTimes(1);

    void conn.start();
    await until(() => phases.at(-1) === 'connected');
    expect(conn.stoppedByUser).toBe(false);
    expect(fakeDevice.open).toHaveBeenCalledTimes(2);
    await conn.stop();
  }, 15000);
});

describe('statusHint', () => {
  it('接続中だけ切断、それ以外は接続', () => {
    expect(statusHint('connected')).toBe('押すと切断します');
    for (const p of ['idle', 'loading', 'unlock', 'reconnecting', 'stopped', 'unsupported', 'error'] as const) {
      expect(statusHint(p)).toBe('押すと接続します');
    }
  });
});
