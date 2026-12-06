import { describe, expect, it } from 'vitest';
import {
  decodeKey, decodeKeyParts, nameToCode as code, type DecodeOptions,
} from '../src/keymap/keycodes';
import {
  createTracker, imeAfterRelease, isShiftHeld, resolveKey, type HeldKey, type Pos,
} from '../src/keymap/tracker';
import { MockDevice } from '../src/mock';

const KM = new MockDevice({ delay: 0 }).layers;
const tracker = (ms?: number) => createTracker(KM, ms ? { tapHoldMs: ms } : undefined);
const MO1: Pos = [3, 5];
const LT2: Pos = [7, 5];
const TAB_LT3: Pos = [1, 0];
const KEY_A: Pos = [1, 1];

const opts = (o: Partial<DecodeOptions> = {}): DecodeOptions => ({
  os: 'win', swapCtrlCmd: false, symbolLayout: 'jis', ...o,
});
const main = (c: number, o: Partial<DecodeOptions> = {}) => decodeKey(c, opts(o)).main;

const held = (c: number, t: number, other = false, r = 0, col = 0): HeldKey => ({
  r, c: col, code: c, layerAtPress: 0, t, other, action: null,
});

describe('keycodes', () => {
  it('キーコード変換: LT / MO / MT / 記号', () => {
    expect(code('MO(1)')).toBe(0x5221);
    expect(code('LT2(KC_BSPACE)')).toBe(0x422A);
    expect(code('RCTL_T(KC_LANG1)')).toBe(0x3190);
    expect(main(code('LSFT(KC_2)'))).toBe('"');
    expect(main(code('MO(1)'))).toBe('L1');
    expect(main(code('USER02'))).toBe('BT2');
  });

  it('OS ラベル: win / mac / mac+swap', () => {
    const lctrl = code('KC_LCTRL'), lgui = code('KC_LGUI');
    expect(main(lctrl)).toBe('Ctrl');
    expect(main(lgui)).toBe('Win');
    expect(main(code('KC_LSHIFT'))).toBe('Shift');
    expect(main(code('KC_LALT'))).toBe('Alt');
    expect(main(code('LCTL(KC_PGUP)'))).toBe('Ctrl+PgUp');

    expect(main(lctrl, { os: 'mac' })).toBe('⌃');
    expect(main(lgui, { os: 'mac' })).toBe('⌘');
    expect(main(code('KC_LSHIFT'), { os: 'mac' })).toBe('⇧');
    expect(main(code('KC_LALT'), { os: 'mac' })).toBe('⌥');
    expect(main(code('LCTL(KC_PGUP)'), { os: 'mac' })).toBe('⌃PgUp');

    const swap = { os: 'mac', swapCtrlCmd: true } as const;
    expect(main(lctrl, swap)).toBe('⌘');
    expect(main(lgui, swap)).toBe('⌃');
    expect(main(code('KC_LSHIFT'), swap)).toBe('⇧');
    expect(main(code('KC_LALT'), swap)).toBe('⌥');
    expect(decodeKey(code('LCTL_T(KC_LANG2)'), opts(swap)).sub).toMatch(/⌘/);
    expect(main(code('LCTL(KC_PGUP)'), swap)).toBe('⌘PgUp');
  });

  it('Shift 押下中の記号: JIS と US', () => {
    const shifted = { shifted: true } as const;
    expect(main(code('KC_2'), { ...shifted, symbolLayout: 'jis' })).toBe('"');
    expect(main(code('KC_2'), { ...shifted, symbolLayout: 'us' })).toBe('@');
    expect(main(code('KC_6'), { ...shifted, symbolLayout: 'jis' })).toBe('&');
    expect(main(code('KC_6'), { ...shifted, symbolLayout: 'us' })).toBe('^');
    expect(main(code('KC_0'), { ...shifted, symbolLayout: 'us' })).toBe(')');
    expect(main(code('KC_MINUS'), { ...shifted, symbolLayout: 'jis' })).toBe('=');
    expect(main(code('KC_MINUS'), { ...shifted, symbolLayout: 'us' })).toBe('_');
    expect(main(code('KC_SCOLON'), { ...shifted, symbolLayout: 'us' })).toBe(':');
    expect(main(code('KC_QUOTE'), { ...shifted, symbolLayout: 'us' })).toBe('"');
    expect(main(code('KC_GRAVE'), { ...shifted, symbolLayout: 'us' })).toBe('~');
    expect(main(code('LSFT(KC_2)'), { symbolLayout: 'us' })).toBe('@');
  });

  it('US の記号配置(Shift なし)', () => {
    const us = { symbolLayout: 'us' } as const;
    expect(main(code('KC_EQUAL'), us)).toBe('=');
    expect(main(code('KC_LBRACKET'), us)).toBe('[');
    expect(main(code('KC_RBRACKET'), us)).toBe(']');
    expect(main(code('KC_BSLASH'), us)).toBe('\\');
    expect(main(code('KC_QUOTE'), us)).toBe("'");
    expect(main(code('KC_GRAVE'), us)).toBe('`');
    expect(main(code('KC_EQUAL'))).toBe('^');
  });

  it('かな表示は JIS かつ kana のときだけ', () => {
    const slash = code('KC_SLASH');
    expect(main(slash, { kana: true })).toBe('・');
    expect(main(slash, { kana: false })).toBe('/');
    expect(main(slash, { kana: true, symbolLayout: 'us' })).toBe('/');
    expect(main(slash, { kana: true, shifted: true })).toBe('?');
  });
});

describe('tracker', () => {
  it('MO 押下でレイヤー切替・離すと戻る', () => {
    const tr = tracker();
    expect(tr.update([], 0).layer).toBe(0);
    expect(tr.update([MO1], 10).layer).toBe(1);
    expect(tr.update([MO1, [0, 1]], 20).layer).toBe(1);
    expect(tr.update([], 30).layer).toBe(0);
  });

  it('MO の連鎖: L1 中に MO(3) で L3、L2 中の MO(4) で L4', () => {
    const tr = tracker();
    tr.update([MO1], 0);
    expect(tr.update([MO1, [7, 5]], 10).layer).toBe(3);
    const tr2 = tracker();
    tr2.update([LT2], 0);
    tr2.update([LT2], 300);
    expect(tr2.layer).toBe(2);
    expect(tr2.update([LT2, MO1], 310).layer).toBe(4);
  });

  it('LT: 250ms 未満はレイヤーが変わらず、250ms 以上で変わる', () => {
    const tr = tracker();
    expect(tr.update([LT2], 1000).layer).toBe(0);
    expect(tr.update([LT2], 1249).layer).toBe(0);
    expect(tr.update([LT2], 1250).layer).toBe(2);
    expect(tr.update([], 1300).layer).toBe(0);
  });

  it('LT: tapHoldMs を変えると境界が変わる', () => {
    const tr = tracker(100);
    expect(tr.update([LT2], 0).layer).toBe(0);
    expect(tr.update([LT2], 99).layer).toBe(0);
    expect(tr.update([LT2], 100).layer).toBe(2);
  });

  it('LT: タップ(250ms未満で離す)では変わらない', () => {
    const tr = tracker();
    tr.update([TAB_LT3], 0);
    expect(tr.update([TAB_LT3], 100).layer).toBe(0);
    expect(tr.update([], 150).layer).toBe(0);
  });

  it('LT: 押している間に別キーが押されたら即長押し扱いで、そのキーは新レイヤーで解釈', () => {
    const tr = tracker();
    tr.update([LT2], 0);
    const s = tr.update([LT2, [5, 3]], 80);
    expect(s.layer).toBe(2);
    const up = s.held.find((h) => h.r === 5 && h.c === 3)!;
    expect(up.code).toBe(code('KC_UP'));
    expect(up.layerAtPress).toBe(2);
  });

  it('LT: 先に別キーを押してから LT を押しても別キー扱いにならない', () => {
    const tr = tracker();
    tr.update([[5, 3]], 0);
    expect(tr.update([[5, 3], LT2], 50).layer).toBe(0);
  });

  it('押下済みキーの解釈は離すまで保持される', () => {
    const tr = tracker();
    tr.update([KEY_A], 0);
    let s = tr.update([KEY_A, MO1], 10);
    expect(s.layer).toBe(1);
    const a = s.held.find((h) => h.r === 1 && h.c === 1)!;
    expect(a.code).toBe(code('KC_A'));
    expect(a.layerAtPress).toBe(0);
    s = tr.update([KEY_A], 20);
    expect(s.layer).toBe(0);
    expect(s.held.find((h) => h.r === 1 && h.c === 1)!.code).toBe(code('KC_A'));
  });

  it('レイヤーキーの押下中にレイヤーが変わっても、そのキーはレイヤー役を保つ', () => {
    const tr = tracker();
    tr.update([LT2], 0);
    tr.update([LT2], 300);
    expect(tr.layer).toBe(2);
    expect(tr.update([LT2, [3, 5]], 310).layer).toBe(4);
    expect(tr.update([LT2], 320).layer).toBe(2);
  });

  it('同一ポーリングで MO と文字キーが同時に来たら MO を先に反映', () => {
    const tr = tracker();
    const s = tr.update([[0, 1], MO1], 0);
    expect(s.layer).toBe(1);
    expect(s.held.find((h) => h.r === 0 && h.c === 1)!.code).toBe(code('KC_1'));
  });

  it('透過キーは下のレイヤーへ落ちる', () => {
    expect(resolveKey(KM, [1, 0], 1, 1)).toEqual({ code: code('LSFT(KC_1)'), layer: 1 });
    expect(resolveKey(KM, [2, 0], 3, 0)).toEqual({ code: code('KC_LCTRL'), layer: 0 });
    expect(resolveKey(KM, [4, 2, 0], 1, 1).layer).toBe(4);
    // L3 だけが有効なとき、透過キーは L2 や L1 を飛ばして L0 に落ちる
    expect(resolveKey(KM, [3, 0], 0, 1)).toEqual({ code: code('KC_Q'), layer: 0 });
    expect(resolveKey(KM, [3, 2, 0], 0, 1)).toEqual({ code: code('KC_F6'), layer: 2 });
  });

  it('TG はトグル、DF は標準レイヤー変更', () => {
    const km = KM.map((l) => l.map((r) => r.slice()));
    km[0][0][0] = 0x5260 + 3;
    km[3][0][0] = 0x5260 + 3;
    km[0][0][1] = 0x5240 + 2;
    const tr = createTracker(km);
    expect(tr.update([[0, 0]], 0).layer).toBe(3);
    tr.update([], 10);
    expect(tr.layer).toBe(3);
    expect(tr.update([[0, 0]], 20).layer).toBe(0);
    tr.update([], 30);
    expect(tr.update([[0, 1]], 40).layer).toBe(2);
    tr.update([], 50);
    expect(tr.layer).toBe(2);
  });
});

describe('isShiftHeld', () => {
  it('Shift キー押下中は true', () => {
    expect(isShiftHeld([held(0xE1, 0)], 0, 250)).toBe(true);
    expect(isShiftHeld([held(0xE5, 0)], 0, 250)).toBe(true);
    expect(isShiftHeld([held(code('KC_A'), 0)], 0, 250)).toBe(false);
  });

  it('Shift 系モッドタップは tapHoldMs 以上か他キー同時で true', () => {
    const mt = 0x2000 | (0x02 << 8) | 0x2C;
    expect(isShiftHeld([held(mt, 0)], 249, 250)).toBe(false);
    expect(isShiftHeld([held(mt, 0)], 250, 250)).toBe(true);
    expect(isShiftHeld([held(mt, 0)], 100, 250)).toBe(false);
    expect(isShiftHeld([held(mt, 0)], 100, 100)).toBe(true);
    expect(isShiftHeld([held(mt, 0, true)], 10, 250)).toBe(true);
  });
});

describe('imeAfterRelease', () => {
  const kana = code('KC_LANG1'), eisu = code('KC_LANG2');
  const mtKana = code('RCTL_T(KC_LANG1)');

  it('かなキー短押しで kana、英数キーで eisu', () => {
    expect(imeAfterRelease([held(kana, 0)], [], 100, null, 250)).toBe('kana');
    expect(imeAfterRelease([held(eisu, 0)], [], 100, 'kana', 250)).toBe('eisu');
  });

  it('モッドタップのかな: 短押しで kana、長押しや他キー同時では変わらない', () => {
    expect(imeAfterRelease([held(mtKana, 0)], [], 100, null, 250)).toBe('kana');
    expect(imeAfterRelease([held(mtKana, 0)], [], 250, null, 250)).toBe(null);
    expect(imeAfterRelease([held(mtKana, 0, true)], [], 100, 'eisu', 250)).toBe('eisu');
    expect(imeAfterRelease([held(mtKana, 0)], [], 250, null, 400)).toBe('kana');
  });

  it('レイヤータップの英数: 短押しで eisu、長押しや他キー同時では変わらない', () => {
    const ltEisu = 0x4391;
    expect(imeAfterRelease([held(ltEisu, 0)], [], 100, 'kana', 250)).toBe('eisu');
    expect(imeAfterRelease([held(ltEisu, 0)], [], 250, 'kana', 250)).toBe('kana');
    expect(imeAfterRelease([held(ltEisu, 0, true)], [], 100, 'kana', 250)).toBe('kana');
  });

  it('押下継続中や無関係キーでは変わらない', () => {
    const k = held(kana, 0);
    expect(imeAfterRelease([k], [k], 100, null, 250)).toBe(null);
    expect(imeAfterRelease([held(code('KC_A'), 0)], [], 100, 'kana', 250)).toBe('kana');
  });
});

describe('decodeKeyParts', () => {
  const parts = (c: number, o: Partial<DecodeOptions> = {}) => decodeKeyParts(c, opts(o));
  it('修飾キーとキーを分ける', () => {
    expect(parts(code('C_S(KC_UP)'))).toEqual({ mods: 'Ctrl+Shift', key: '↑' });
    expect(parts(code('LCTL(KC_PGUP)'))).toEqual({ mods: 'Ctrl', key: 'PgUp' });
    expect(parts(code('C_S(KC_UP)'), { os: 'mac' })).toEqual({ mods: '⌃⇧', key: '↑' });
    expect(parts(code('C_S(KC_UP)'), { os: 'mac', swapCtrlCmd: true })).toEqual({ mods: '⌘⇧', key: '↑' });
  });
  it('修飾なしのキーと Shift+記号', () => {
    expect(parts(code('KC_VOLU'))).toEqual({ mods: '', key: 'Vol+' });
    expect(parts(code('KC_WH_D'))).toEqual({ mods: '', key: 'Wh↓' });
    expect(parts(code('LSFT(KC_2)'))).toEqual({ mods: '', key: '"' });
    expect(parts(code('KC_TRNS'))).toEqual({ mods: '', key: '' });
  });
  it('decodeKey の表示と結合した結果が一致する', () => {
    const c = code('C_S(KC_UP)');
    const p = parts(c);
    expect(`${p.mods}+${p.key}`).toBe(decodeKey(c, opts()).main);
  });
});

describe('有効なレイヤーの並び', () => {
  it('Tab 長押しの L3 では L0 だけが下にあり、L2 経由の L4 では L2 と L0 が下にある', () => {
    const viaTab = createTracker(KM);
    viaTab.update([[1, 0]], 0);
    expect(viaTab.update([[1, 0], [1, 1]], 10).active).toEqual([3, 0]);

    const viaL2 = createTracker(KM);
    viaL2.update([[7, 5]], 0);
    viaL2.update([[7, 5]], 300);
    expect(viaL2.update([[7, 5], [3, 5]], 310).active).toEqual([4, 2, 0]);
    expect(viaL2.update([], 400).active).toEqual([0]);
  });
});
