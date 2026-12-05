import { describe, expect, it } from 'vitest';
import { OWNER_KEY, WindowOwner, isSupersededBy, ownerValue } from '../src/app/owner';

describe('isSupersededBy', () => {
  it('他の窓が書いた値で停止する', () => {
    expect(isSupersededBy({ key: OWNER_KEY, newValue: ownerValue('other', 1) }, 'me')).toBe(true);
  });
  it('自分の書き込みでは停止しない', () => {
    expect(isSupersededBy({ key: OWNER_KEY, newValue: ownerValue('me', 1) }, 'me')).toBe(false);
  });
  it('ID が前方一致するだけの別窓は区別する', () => {
    expect(isSupersededBy({ key: OWNER_KEY, newValue: ownerValue('me2', 1) }, 'me')).toBe(true);
  });
  it('別のキーや削除(null)は無視する', () => {
    expect(isSupersededBy({ key: 'other', newValue: 'x:1' }, 'me')).toBe(false);
    expect(isSupersededBy({ key: OWNER_KEY, newValue: null }, 'me')).toBe(false);
    expect(isSupersededBy({ key: null, newValue: null }, 'me')).toBe(false);
  });
});

describe('WindowOwner', () => {
  it('claim で書き込み、他窓の通知で superseded になり、再 claim で戻る', () => {
    const written: string[] = [];
    let handler: ((e: { key: string | null; newValue: string | null }) => void) | null = null;
    let stopped = 0;
    const o = new WindowOwner(
      { setItem: (_k, v) => { written.push(v); } },
      { addEventListener: ((_t: string, h: never) => { handler = h; }) as never },
      () => { stopped++; },
    );
    o.claim();
    expect(written[0].startsWith(o.id + ':')).toBe(true);
    handler!({ key: OWNER_KEY, newValue: ownerValue(o.id, 5) });
    expect(o.superseded).toBe(false);
    handler!({ key: OWNER_KEY, newValue: ownerValue('zzz', 5) });
    expect(o.superseded).toBe(true);
    expect(stopped).toBe(1);
    o.claim();
    expect(o.superseded).toBe(false);
  });
  it('storage が無くても claim できる', () => {
    const o = new WindowOwner(null, { addEventListener: (() => {}) as never }, () => {});
    expect(() => o.claim()).not.toThrow();
  });
});
