import { describe, expect, it } from 'vitest';
import { cornix } from '../src/boards/cornix';
import { assertAllowed, Link } from '../src/hid/link';
import {
  parsePressed, pollUnlock, readEncoders, readKeymap, readPressed, readUnlock, startUnlock,
} from '../src/hid/protocol';
import type { Transport } from '../src/hid/transport';
import { nameToCode as code } from '../src/keymap/keycodes';
import { MockDevice } from '../src/mock';

const mk = (...a: number[]): Uint8Array => {
  const b = new Uint8Array(32);
  b.set(a);
  return b;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Manual implements Transport {
  onReport: ((d: Uint8Array) => void) | null = null;
  sent: Uint8Array[] = [];
  write(b: Uint8Array): void { this.sent.push(Uint8Array.from(b)); }
  dispose(): void {}
  emit(...a: number[]): void { this.onReport?.(mk(...a)); }
}

describe('許可リスト', () => {
  it('許可された命令は通り、それ以外は例外', () => {
    for (const ok of [[1], [0x11], [0x12, 0, 0, 1], [0x12, 0, 0, 28], [2, 3], [0xFE, 0], [0xFE, 3, 0, 0], [0xFE, 5], [0xFE, 6], [0xFE, 7],
      [0x0C], [0x0D], [0x0E, 0, 0, 1], [0x0E, 3, 0, 28], [0xFE, 0x0D, 0], [0xFE, 0x0D, 1, 5], [0xFE, 0x0D, 3, 31]]) {
      expect(() => assertAllowed(mk(...ok))).not.toThrow();
    }
    const ng = [[5], [0x0B], [0x0F], [0x10], [0x0E, 0, 0, 0], [0x0E, 0, 0, 29], [0xFE, 0x0D, 2, 0], [0xFE, 0x0D, 4, 0], [0xFE, 0x0D, 5, 0], [0xFE, 0x0D, 0xFF, 0], [0xFE, 4], [0xFE, 8], [0x02, 0x04], [0x12, 0, 0, 29], [0x12, 0, 0, 0], [0x13], [0x06], [0xFE, 1], [0xFE, 2], [0xFF], [0x00]];
    for (const c of ng) expect(() => assertAllowed(mk(...c))).toThrow(/許可されていない|命令/);
    expect(() => assertAllowed(new Uint8Array(31))).toThrow();
  });

  it('許可外の命令は 0x00 〜 0xFF の全先頭バイトで例外(許可は 0x01/0x02/0x0C/0x0D/0x0E/0x11/0x12/0xFE のみ)', () => {
    for (let c = 0; c < 256; c++) {
      if ([0x01, 0x02, 0x0C, 0x0D, 0x0E, 0x11, 0x12, 0xFE].includes(c)) continue;
      expect(() => assertAllowed(mk(c, 3, 0, 1))).toThrow();
    }
    for (let s = 0; s < 256; s++) {
      if ([0, 3, 5, 6, 7].includes(s)) continue;
      if (s === 0x0D) { // sub-command byte follows; covered by the explicit cases above
        for (let t = 0; t < 256; t++) {
          const readOnly = t === 0 || t === 1 || t === 3;
          const run = () => assertAllowed(mk(0xFE, s, t));
          if (readOnly) expect(run).not.toThrow(); else expect(run).toThrow();
        }
        continue;
      }
      expect(() => assertAllowed(mk(0xFE, s))).toThrow();
    }
  });

  it('Link.request は検査に落ちたら送信せず例外', () => {
    const dev = new MockDevice({ delay: 0 });
    const link = new Link(dev);
    expect(() => link.request([0x05, 0, 0, 0, 0])).toThrow();
    expect(() => link.request([0xFE, 0x08])).toThrow();
    expect(dev.sent.length).toBe(0);
  });

  it('WebHID 送信も検査する', async () => {
    const { HidTransport } = await import('../src/hid/transport');
    const calls: unknown[] = [];
    const fake = {
      addEventListener() {}, removeEventListener() {},
      sendReport: async (...a: unknown[]) => { calls.push(a); },
    } as unknown as HIDDevice;
    const t = new HidTransport(fake);
    expect(() => t.write(mk(0x05))).toThrow();
    expect(calls.length).toBe(0);
    await t.write(mk(0x01));
    expect(calls.length).toBe(1);
  });
});

describe('通信', () => {
  it('キーマップ・エンコーダー・解錠・押下状態を mock から読めて、送信は許可リスト内のみ', async () => {
    const dev = new MockDevice({ delay: 0, unlockPolls: 2 });
    const link = new Link(dev);
    const km = await readKeymap(link, cornix);
    expect(km).toEqual(dev.layers);
    expect(km.length).toBe(10);
    const enc = await readEncoders(link, km.length, cornix);
    expect(enc[0][0].ccw).toBe(code('LCTL(KC_PGUP)'));
    expect(enc[1][1].cw).toBe(code('KC_WH_D'));
    expect(await readUnlock(link)).toEqual({ unlocked: false, inProgress: false, keys: [[1, 1], [1, 2]] });
    expect(await readPressed(link, cornix)).toEqual([]);
    await startUnlock(link);
    await pollUnlock(link);
    expect((await pollUnlock(link)).unlocked).toBe(true);
    dev.pressed.add('1,1'); dev.pressed.add('1,2'); dev.pressed.add('5,6');
    expect(parsePressed(await link.request([2, 3]), cornix)).toEqual([[1, 1], [1, 2], [5, 6]]);
    for (const s of dev.sent) assertAllowed(s);
    expect(dev.sent.length).toBeGreaterThan(40);
  });

  it('応答が来なければタイムアウトで失敗し、以後の要求も失敗する', async () => {
    const silent: Transport = { onReport: null, write() {}, dispose() {} };
    const link = new Link(silent, { timeoutMs: 30 });
    await expect(link.request([1])).rejects.toThrow(/応答/);
    await expect(link.request([1])).rejects.toThrow(/応答/);
  });

  it('古い返事が混ざっても照合で捨てて正しい返事を待つ', async () => {
    const t = new Manual();
    const link = new Link(t);
    const p = link.request([0x11]);
    t.emit(0x01, 0, 9);
    t.emit(0x02, 3);
    t.emit(0x11, 7);
    expect((await p)[1]).toBe(7);

    const q = link.request([0x12, 0, 28, 28]);
    t.emit(0x12, 0, 0, 28);
    t.emit(0x12, 0, 28, 27);
    t.emit(0x12, 0, 28, 28, 0xAB);
    expect((await q)[4]).toBe(0xAB);

    const r = link.request([0x02, 0x03]);
    t.emit(0x02, 0x04);
    t.emit(0x02, 0x03, 0x10);
    expect((await r)[2]).toBe(0x10);
  });

  it('0xFE 系は照合せず最初の返事を採用する', async () => {
    const t = new Manual();
    const link = new Link(t);
    const p = link.request([0xFE, 0x05]);
    t.emit(0x77, 1);
    expect((await p)[0]).toBe(0x77);
  });

  it('要求は直列化され、返事ごとに次を送る', async () => {
    const t = new Manual();
    const link = new Link(t);
    const a = link.request([0x01]);
    const b = link.request([0x11]);
    expect(t.sent.length).toBe(1);
    t.emit(0x01);
    await a;
    expect(t.sent.length).toBe(2);
    t.emit(0x11, 3);
    expect((await b)[1]).toBe(3);
  });

  it('drain 中の返事は捨て、終了後は受け付ける', async () => {
    const t = new Manual();
    const link = new Link(t);
    const p = link.request([0x01]);
    const d = link.drain(20);
    t.emit(0x01, 0, 1);
    let done = false;
    void p.then(() => { done = true; });
    await sleep(5);
    expect(done).toBe(false);
    await d;
    t.emit(0x01, 0, 2);
    expect((await p)[2]).toBe(2);
  });

  it('abort で待機中も後続も失敗する', async () => {
    const t = new Manual();
    const link = new Link(t);
    const a = link.request([0x01]);
    const b = link.request([0x11]);
    link.abort(new Error('切断されました'));
    await expect(a).rejects.toThrow('切断');
    await expect(b).rejects.toThrow('切断');
    await expect(link.request([0x01])).rejects.toThrow('切断');
  });
});
