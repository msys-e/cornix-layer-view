import { describe, expect, it } from 'vitest';
import { Link } from '../src/hid/link';
import {
  createLists, parseCombo, parseCounts, parseMacroSteps, parseTapDance, splitMacros,
} from '../src/hid/lists';
import { readLists, readMacros } from '../src/hid/protocol';
import { nameToCode as code } from '../src/keymap/keycodes';
import { MockDevice } from '../src/mock';
import { describeStep, keyLabel, listMessage } from '../src/ui/lists';

const reply = (...a: number[]): Uint8Array => {
  const b = new Uint8Array(32);
  b.set(a);
  return b;
};
const opts = { os: 'win', swapCtrlCmd: false, symbolLayout: 'jis' } as const;
const le = (...codes: number[]): number[] => codes.flatMap((c) => [c & 0xFF, c >> 8]);

describe('タップダンス・コンボのデコード', () => {
  it('件数は先頭から読む', () => {
    expect(parseCounts(reply(0x20, 0x20, 0))).toEqual({ tapDance: 32, combo: 32, keyOverride: 0 });
  });

  it('リトルエンディアンで 4 動作と判定時間を読む', () => {
    const td = parseTapDance(3, reply(0, ...le(code('KC_A'), code('KC_LCTRL'), code('KC_ESCAPE'), code('MO(2)'), 250)));
    expect(td).toEqual({
      index: 3, tap: code('KC_A'), hold: code('KC_LCTRL'), double: code('KC_ESCAPE'), tapHold: code('MO(2)'), termMs: 250,
    });
  });

  it('空きエントリ(全キー 0、または TRNS だけ)は一覧から除く', () => {
    expect(parseTapDance(0, reply(0, ...le(0, 0, 0, 0, 250)))).toBeNull();
    expect(parseTapDance(0, reply(0, ...le(1, 0, 1, 0, 250)))).toBeNull();
    expect(parseCombo(0, reply(0))).toBeNull();
  });

  it('1つでも動作があれば残し、空の動作は空のまま持つ', () => {
    const td = parseTapDance(1, reply(0, ...le(code('KC_A'), 0, 0, 0, 250)));
    expect(td?.hold).toBe(0);
  });

  it('コンボは空のキーを詰めて出力を読む', () => {
    const c = parseCombo(2, reply(0, ...le(code('KC_J'), code('KC_K'), 0, 0, code('KC_ESCAPE'))));
    expect(c).toEqual({ index: 2, keys: [code('KC_J'), code('KC_K')], output: code('KC_ESCAPE') });
  });

  it('status が 0 以外なら例外', () => {
    expect(() => parseTapDance(0, reply(1))).toThrow();
    expect(() => parseCombo(0, reply(2))).toThrow();
  });
});

describe('マクロのデコード', () => {
  it('文字は連続をまとめて1つの入力にする', () => {
    expect(parseMacroSteps([...new TextEncoder().encode('Hi!')])).toEqual([{ kind: 'text', text: 'Hi!' }]);
  });

  it('tap / down / up / delay と文字の混在', () => {
    const seg = [0x41, 1, 1, 0x28, 1, 2, 0xE0, 1, 3, 0xE0, 1, 4, 101, 1];
    expect(parseMacroSteps(seg)).toEqual([
      { kind: 'text', text: 'A' },
      { kind: 'tap', code: 0x28 },
      { kind: 'down', code: 0xE0 },
      { kind: 'up', code: 0xE0 },
      { kind: 'delay', ms: 100 },
    ]);
  });

  it('delay は 255 刻みの上位バイトも読む', () => {
    expect(parseMacroSteps([1, 4, 1 + 45, 1 + 3])).toEqual([{ kind: 'delay', ms: 45 + 3 * 255 }]);
  });

  it('2バイトキーコードの拡張', () => {
    expect(parseMacroSteps([1, 5, 0x04, 0x02, 1, 6, 0x04, 0x02, 1, 7, 0x04, 0x02])).toEqual([
      { kind: 'tap', code: 0x0204 }, { kind: 'down', code: 0x0204 }, { kind: 'up', code: 0x0204 },
    ]);
  });

  it('解釈できないバイトは落とさず不明として残す', () => {
    expect(parseMacroSteps([0x41, 0x02, 0x42])).toEqual([
      { kind: 'text', text: 'A' }, { kind: 'unknown', bytes: [2] }, { kind: 'text', text: 'B' },
    ]);
    expect(parseMacroSteps([1, 9, 5])).toEqual([{ kind: 'unknown', bytes: [1, 9, 5] }]);
    expect(parseMacroSteps([1, 1])).toEqual([{ kind: 'unknown', bytes: [1, 1] }]);
    expect(parseMacroSteps([1, 4, 0, 5])).toEqual([{ kind: 'unknown', bytes: [1, 4, 0, 5] }]);
  });

  it('NUL 区切りで分割し、空のマクロは除いて番号は元の位置を保つ', () => {
    const buf = Uint8Array.from([0x41, 0, 0, 0x42, 0x43, 0, 0x44, 0]);
    expect(splitMacros(buf, 3)).toEqual([
      { index: 0, steps: [{ kind: 'text', text: 'A' }] },
      { index: 2, steps: [{ kind: 'text', text: 'BC' }] },
    ]);
  });

  it('登録数を超えた後ろのデータは読まない', () => {
    expect(splitMacros(Uint8Array.from([0x41, 0, 0x42, 0]), 1)).toHaveLength(1);
  });

  it('全部 0 のバッファは空', () => {
    expect(splitMacros(new Uint8Array(1024), 32)).toEqual([]);
  });
});

describe('表示用の文言', () => {
  it('キーは decodeKey に従い、空は null', () => {
    expect(keyLabel(0, opts)).toBeNull();
    expect(keyLabel(1, opts)).toBeNull();
    expect(keyLabel(code('KC_A'), opts)?.main).toBe('A');
    expect(keyLabel(code('LCTL(KC_C)'), { ...opts, os: 'mac' })?.main).toContain('C');
  });

  it('手順を人が読める文にする', () => {
    expect(describeStep({ kind: 'text', text: 'Hi' }, opts).text).toBe('「Hi」を入力');
    expect(describeStep({ kind: 'tap', code: 0x28 }, opts).text).toBe('Enter をタップ');
    expect(describeStep({ kind: 'down', code: 0xE0 }, opts).text).toMatch(/を押す$/);
    expect(describeStep({ kind: 'up', code: 0xE0 }, opts).text).toMatch(/を離す$/);
    expect(describeStep({ kind: 'delay', ms: 100 }, opts)).toEqual({ text: '100ms 待つ', tone: 'wait' });
    expect(describeStep({ kind: 'unknown', bytes: [1, 9, 5] }, opts)).toEqual({ text: '不明 01 09 05', tone: 'unknown' });
  });

  it('状態ごとのメッセージ', () => {
    expect(listMessage('ok', 0)).toBe('登録なし');
    expect(listMessage('ok', 2)).toBeNull();
    expect(listMessage('error', 0)).toBe('読み取れませんでした');
    expect(listMessage('loading', 0)).toBe('読み込み中');
  });
});

describe('模擬デバイスからの読み取り', () => {
  it('見本の一覧を読める(空きは除かれる)', async () => {
    const link = new Link(new MockDevice({ delay: 0 }));
    const lists = createLists('loading');
    await readLists(link, lists, () => {});
    expect(lists.tapDance.state).toBe('ok');
    expect(lists.tapDance.items.map((t) => t.index)).toEqual([0, 1, 2]);
    expect(lists.combo.items.map((c) => c.keys.length)).toEqual([2, 3, 2]);
    expect(lists.macro.items.map((m) => m.index)).toEqual([0, 1, 2]);
    expect(lists.macro.items[2].steps.some((s) => s.kind === 'unknown')).toBe(true);
  });

  it('空の機器では3つとも ok で 0 件', async () => {
    const dev = new MockDevice({ delay: 0, lists: 'empty' });
    const lists = createLists('loading');
    await readLists(new Link(dev), lists, () => {});
    expect([lists.tapDance, lists.combo, lists.macro].map((l) => [l.state, l.items.length])).toEqual([
      ['ok', 0], ['ok', 0], ['ok', 0],
    ]);
  });

  it('空のマクロ領域は登録数ぶんの区切りが出た時点で読み終える(1024バイト全部は読まない)', async () => {
    const dev = new MockDevice({ delay: 0, lists: 'empty' });
    await readMacros(new Link(dev));
    expect(dev.sent.filter((b) => b[0] === 0x0E)).toHaveLength(2);
  });

  it('応答がなくても例外にせず error を返し、リンクは生きている', async () => {
    const dev = new MockDevice({ delay: 0, lists: 'fail' });
    const link = new Link(dev, { timeoutMs: 20 });
    const lists = createLists('loading');
    await readLists(link, lists, () => {});
    expect([lists.tapDance.state, lists.combo.state, lists.macro.state]).toEqual(['error', 'error', 'error']);
    const r = await link.request([0x11]);
    expect(r[0]).toBe(0x11);
  });

  it('読み取りでは書き込み系の命令を送らない', async () => {
    const dev = new MockDevice({ delay: 0 });
    await readLists(new Link(dev), createLists('loading'), () => {});
    for (const b of dev.sent) {
      const ok = b[0] === 0x0C || b[0] === 0x0D || b[0] === 0x0E || (b[0] === 0xFE && b[1] === 0x0D && [0, 1, 3].includes(b[2]));
      expect(ok).toBe(true);
    }
  });
});
