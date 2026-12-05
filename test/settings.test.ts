import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS, SETTINGS_KEY, defaultSettings, exportSettings, importSettings, loadSettings,
  parseSettings, saveSettings,
} from '../src/settings';

class MemStorage {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
}

describe('settings', () => {
  it('既定値', () => {
    expect(parseSettings(undefined)).toEqual({
      version: 1, theme: 'black', symbolLayout: 'jis', osLabels: 'auto', swapCtrlCmdOnMac: false,
      kanaLegends: true, tapHoldMs: 250, windowSize: { w: 872, h: 495 },
    });
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings([])).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings({})).toEqual(DEFAULT_SETTINGS);
  });

  it('既定値の複製は共有されない', () => {
    const a = defaultSettings();
    a.windowSize.w = 1;
    expect(defaultSettings().windowSize.w).toBe(872);
  });

  it('不正な型・列挙値は既定値、未知のキーは捨てる', () => {
    const s = parseSettings({
      symbolLayout: 'dvorak', osLabels: 3, swapCtrlCmdOnMac: 'yes', kanaLegends: 0,
      tapHoldMs: '300', windowSize: 'big', extra: 1, version: 9,
    });
    expect(s).toEqual(DEFAULT_SETTINGS);
    expect('extra' in s).toBe(false);
  });

  it('範囲外は丸める', () => {
    expect(parseSettings({ tapHoldMs: 10 }).tapHoldMs).toBe(50);
    expect(parseSettings({ tapHoldMs: 5000 }).tapHoldMs).toBe(1000);
    expect(parseSettings({ tapHoldMs: 123.6 }).tapHoldMs).toBe(124);
    expect(parseSettings({ tapHoldMs: NaN }).tapHoldMs).toBe(250);
    expect(parseSettings({ tapHoldMs: Infinity }).tapHoldMs).toBe(250);
    expect(parseSettings({ windowSize: { w: 10, h: 99999 } }).windowSize).toEqual({ w: 200, h: 4000 });
    expect(parseSettings({ windowSize: { w: 640 } }).windowSize).toEqual({ w: 640, h: 495 });
  });

  it('有効な値は保たれる', () => {
    const v = {
      version: 1, theme: 'purple', symbolLayout: 'us', osLabels: 'mac', swapCtrlCmdOnMac: true,
      kanaLegends: false, tapHoldMs: 180, windowSize: { w: 900, h: 500 },
    };
    expect(parseSettings(v)).toEqual(v);
  });

  it('配色は既定が black で、未知の値は black に戻る', () => {
    expect(defaultSettings().theme).toBe('black');
    expect(parseSettings({ theme: 'red' }).theme).toBe('red');
    expect(parseSettings({ theme: 'pink' }).theme).toBe('black');
    expect(parseSettings({ theme: 3 }).theme).toBe('black');
    expect(parseSettings({}).theme).toBe('black');
  });

  it('export → import の往復', () => {
    const s = parseSettings({ symbolLayout: 'us', osLabels: 'win', swapCtrlCmdOnMac: true, tapHoldMs: 300 });
    const text = exportSettings(s);
    expect(text).toContain('\n  "symbolLayout": "us"');
    expect(importSettings(text)).toEqual(s);
  });

  it('壊れた JSON は import で例外', () => {
    expect(() => importSettings('{oops')).toThrow();
    expect(() => importSettings('')).toThrow();
  });

  it('保存と読込', () => {
    const st = new MemStorage();
    expect(loadSettings(st)).toEqual(DEFAULT_SETTINGS);
    const s = parseSettings({ symbolLayout: 'us', tapHoldMs: 400 });
    expect(saveSettings(st, s)).toBe(true);
    expect(st.data.has(SETTINGS_KEY)).toBe(true);
    expect(SETTINGS_KEY).toBe('cornix-layer-view:settings');
    expect(loadSettings(st)).toEqual(s);
  });

  it('保存先が壊れていても例外を投げない', () => {
    const st = new MemStorage();
    st.setItem(SETTINGS_KEY, '{broken');
    expect(loadSettings(st)).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
    const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
    expect(loadSettings(bad)).toEqual(DEFAULT_SETTINGS);
    expect(saveSettings(bad, defaultSettings())).toBe(false);
    expect(saveSettings(null, defaultSettings())).toBe(false);
  });
});
