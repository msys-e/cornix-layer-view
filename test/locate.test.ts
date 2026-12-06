import { describe, expect, it } from 'vitest';
import { createLists, type Combo, type TapDance } from '../src/hid/lists';
import { decodeKey, nameToCode, type Keymap } from '../src/keymap/keycodes';
import { locateCode, locateCombo, locateMacro, locateTapDance, tapDanceKeyView } from '../src/keymap/locate';
import { MockDevice } from '../src/mock';
import { locateCaption } from '../src/ui/lists';

const KM: Keymap = new MockDevice({ delay: 0 }).layers;
const O = { os: 'win', swapCtrlCmd: false, symbolLayout: 'jis' } as const;
const code = (n: string): number => nameToCode(n);
const combo = (...keys: string[]): Combo => ({ index: 0, keys: keys.map(code), output: 0 });
const blank = (layers: number): Keymap => Array.from({ length: layers }, () => [[1, 1], [1, 1]]);

describe('位置探し', () => {
  it('タップダンスとマクロは該当コードの入った位置を返す', () => {
    expect(locateTapDance(KM, 0)).toEqual({ layer: 9, keys: ['0,1'] });
    expect(locateTapDance(KM, 1)).toEqual({ layer: 9, keys: ['0,2'] });
    expect(locateMacro(KM, 0)).toEqual({ layer: 9, keys: ['0,3'] });
    expect(locateMacro(KM, 1)).toEqual({ layer: 9, keys: ['0,4'] });
  });

  it('どこにも無ければ null(未配置)', () => {
    expect(locateTapDance(KM, 2)).toBeNull();
    expect(locateMacro(KM, 2)).toBeNull();
    expect(locateCombo(KM, combo('KC_F20', 'KC_F21'))).toBeNull();
  });

  it('複数のレイヤーにあれば番号がいちばん小さいレイヤー', () => {
    const km = blank(4);
    km[3][0][1] = code('TD(5)');
    km[1][1][0] = code('TD(5)');
    km[1][1][1] = code('TD(5)');
    expect(locateCode(km, code('TD(5)'))).toEqual({ layer: 1, keys: ['1,0', '1,1'] });
  });

  it('コンボは全部のキーがそろうレイヤーを選ぶ', () => {
    expect(locateCombo(KM, combo('KC_F13', 'KC_F14'))).toEqual({ layer: 9, keys: ['1,1', '1,2'] });
    expect(locateCombo(KM, combo('KC_F15', 'KC_F16', 'KC_F17'))?.keys).toEqual(['1,3', '1,4', '1,5']);
  });

  it('そろうレイヤーが複数なら番号がいちばん小さいほう', () => {
    const km = blank(5);
    km[4][0] = [code('KC_A'), code('KC_B')];
    km[2][1] = [code('KC_A'), code('KC_B')];
    expect(locateCombo(km, combo('KC_A', 'KC_B'))).toEqual({ layer: 2, keys: ['1,0', '1,1'] });
  });

  it('そろうレイヤーが無ければ、いちばん多く見つかるレイヤー(同数なら小さいほう)', () => {
    const km = blank(5);
    km[1][0][0] = code('KC_A');
    km[3][0][0] = code('KC_B');
    km[3][0][1] = code('KC_C');
    expect(locateCombo(km, combo('KC_A', 'KC_B', 'KC_C', 'KC_D'))).toEqual({ layer: 3, keys: ['0,0', '0,1'] });
    expect(locateCombo(km, combo('KC_A', 'KC_B'))).toEqual({ layer: 1, keys: ['0,0'] });
  });

  it('各キーは番号がいちばん小さいレイヤーで数える', () => {
    const km = blank(5);
    km[1][0][0] = code('KC_A');
    km[4][0][0] = code('KC_A');
    km[4][0][1] = code('KC_B');
    km[4][1][0] = code('KC_C');
    expect(locateCombo(km, combo('KC_A', 'KC_B', 'KC_C', 'KC_D'))).toEqual({ layer: 4, keys: ['0,1', '1,0'] });
  });

  it('空のキーだけのコンボは null', () => {
    expect(locateCombo(KM, { index: 0, keys: [0, 1], output: 0 })).toBeNull();
  });
});

describe('タップダンスのキー表記', () => {
  const td = (over: Partial<TapDance>): TapDance => ({ index: 0, tap: 0, hold: 0, double: 0, tapHold: 0, termMs: 200, ...over });
  const slot = (items: TapDance[], state: 'ok' | 'loading' | 'error' | 'pending' = 'ok') => ({ ...createLists(state).tapDance, items });

  it('1回押しを主、長押しを副に出し、色は長押しつきキーと同じ', () => {
    const v = tapDanceKeyView(0x5700, slot([td({ tap: code('KC_TAB'), hold: code('KC_LCTRL') })]), O);
    expect(v).toEqual({ main: 'Tab', sub: '長押し Ctrl', cls: 'dual' });
    expect(v?.cls).toBe(decodeKey(0x2100 | 0x2B, O).cls);
  });

  it('長押しが空なら副表記なし', () => {
    expect(tapDanceKeyView(0x5700, slot([td({ tap: code('KC_A') })]), O)).toEqual({ main: 'A', sub: '', cls: 'dual' });
  });

  it('未読・失敗・読み込み中・中身が空・該当なしは null(TD0 のまま)', () => {
    const items = [td({ tap: code('KC_A') })];
    expect(tapDanceKeyView(0x5700, slot(items, 'pending'), O)).toBeNull();
    expect(tapDanceKeyView(0x5700, slot(items, 'loading'), O)).toBeNull();
    expect(tapDanceKeyView(0x5700, slot(items, 'error'), O)).toBeNull();
    expect(tapDanceKeyView(0x5700, slot([td({})]), O)).toBeNull();
    expect(tapDanceKeyView(0x5701, slot(items), O)).toBeNull();
    expect(tapDanceKeyView(code('KC_A'), slot(items), O)).toBeNull();
  });

  it('既定の表記は TD0 と M0', () => {
    expect(decodeKey(0x5700, O).main).toBe('TD0');
    expect(decodeKey(0x7701, O).main).toBe('M1');
  });
});

describe('盤面に添える1行', () => {
  it('項目・レイヤー・戻り方を並べる', () => {
    expect(locateCaption('TD0', 9)).toBe('TD0 ・ L9 ・ クリックで一覧に戻る');
  });
});
