export type SymbolLayout = 'jis' | 'us';
export type OsKind = 'win' | 'mac';

export interface DecodeOptions {
  os: OsKind;
  swapCtrlCmd: boolean;
  symbolLayout: SymbolLayout;
  shifted?: boolean;
  kana?: boolean;
}

export interface KeyView {
  main: string;
  sub: string;
  cls: string;
}

export type Keymap = number[][][];
export interface EncoderAssign {
  ccw: number;
  cw: number;
}
export type EncoderMap = EncoderAssign[][];

export interface LayerAction {
  type: 'LT' | 'TO' | 'MO' | 'DF' | 'TG' | 'OSL' | 'TT';
  n: number;
}

interface Entry {
  qmk: string;
  label: string;
  shift: string;
}

const JIS_TABLE = new Map<number, Entry>();
const NAMES = new Map<string, number>();

function def(code: number, qmk: string, label: string, shift = ''): void {
  if (!JIS_TABLE.has(code)) JIS_TABLE.set(code, { qmk, label, shift });
  if (!NAMES.has(qmk)) NAMES.set(qmk, code);
}

for (let i = 0; i < 26; i++) {
  const ch = String.fromCharCode(65 + i);
  def(4 + i, ch, ch);
}
[['1', '!'], ['2', '"'], ['3', '#'], ['4', '$'], ['5', '%'], ['6', '&'], ['7', "'"], ['8', '('], ['9', ')'], ['0', '']]
  .forEach(([d, s], i) => def(0x1E + i, d, d, s));
def(0x28, 'ENTER', 'Enter'); def(0x29, 'ESCAPE', 'Esc'); def(0x2A, 'BSPACE', 'Bksp'); def(0x2B, 'TAB', 'Tab');
def(0x2C, 'SPACE', 'Space'); def(0x2D, 'MINUS', '-', '='); def(0x2E, 'EQUAL', '^', '~');
def(0x2F, 'LBRACKET', '@', '`'); def(0x30, 'RBRACKET', '[', '{'); def(0x31, 'BSLASH', ']', '}');
def(0x32, 'NONUS_HASH', ']', '}'); def(0x33, 'SCOLON', ';', '+'); def(0x34, 'QUOTE', ':', '*');
def(0x35, 'GRAVE', '半全'); def(0x36, 'COMMA', ',', '<'); def(0x37, 'DOT', '.', '>'); def(0x38, 'SLASH', '/', '?');
def(0x39, 'CAPSLOCK', 'Caps');
for (let i = 1; i <= 12; i++) def(0x39 + i, 'F' + i, 'F' + i);
for (let i = 13; i <= 24; i++) def(0x68 + i - 13, 'F' + i, 'F' + i);
def(0x46, 'PSCREEN', 'PrtSc'); def(0x47, 'SCROLLLOCK', 'ScrLk'); def(0x48, 'PAUSE', 'Pause'); def(0x49, 'INSERT', 'Ins');
def(0x4A, 'HOME', 'Home'); def(0x4B, 'PGUP', 'PgUp'); def(0x4C, 'DELETE', 'Del'); def(0x4D, 'END', 'End');
def(0x4E, 'PGDOWN', 'PgDn'); def(0x4F, 'RIGHT', '→'); def(0x50, 'LEFT', '←'); def(0x51, 'DOWN', '↓'); def(0x52, 'UP', '↑');
def(0x53, 'NUMLOCK', 'NumLk'); def(0x54, 'KP_SLASH', '/'); def(0x55, 'KP_ASTERISK', '*'); def(0x56, 'KP_MINUS', '-');
def(0x57, 'KP_PLUS', '+'); def(0x58, 'KP_ENTER', 'Ent');
for (let i = 1; i <= 9; i++) def(0x58 + i, 'KP_' + i, String(i));
def(0x62, 'KP_0', '0'); def(0x63, 'KP_DOT', '.');
def(0x7F, 'MUTE', 'Mute'); def(0x80, 'VOLU', 'Vol+'); def(0x81, 'VOLD', 'Vol-');
def(0x87, 'RO', '\\', '_'); def(0x88, 'KANA', 'かな'); def(0x89, 'JYEN', '¥', '|');
def(0x8A, 'HENKAN', '変換'); def(0x8B, 'MUHENKAN', '無変換'); def(0x90, 'LANG1', 'かな'); def(0x91, 'LANG2', '英数');
def(0xA8, 'MUTE', 'Mute'); def(0xA9, 'VOLU', 'Vol+'); def(0xAA, 'VOLD', 'Vol-');
def(0xD1, 'BTN1', 'Mouse1'); def(0xD2, 'BTN2', 'Mouse2'); def(0xD3, 'BTN3', 'Mouse3');
def(0xD9, 'WH_U', 'Wh↑'); def(0xDA, 'WH_D', 'Wh↓'); def(0xDB, 'WH_L', 'Wh←'); def(0xDC, 'WH_R', 'Wh→');
['LCTRL', 'LSHIFT', 'LALT', 'LGUI', 'RCTRL', 'RSHIFT', 'RALT', 'RGUI'].forEach((n, i) => def(0xE0 + i, n, n));

const US_SYMBOLS: [number, string, string][] = [
  [0x1E, '1', '!'], [0x1F, '2', '@'], [0x20, '3', '#'], [0x21, '4', '$'], [0x22, '5', '%'],
  [0x23, '6', '^'], [0x24, '7', '&'], [0x25, '8', '*'], [0x26, '9', '('], [0x27, '0', ')'],
  [0x2D, '-', '_'], [0x2E, '=', '+'], [0x2F, '[', '{'], [0x30, ']', '}'], [0x31, '\\', '|'],
  [0x32, '#', '~'], [0x33, ';', ':'], [0x34, "'", '"'], [0x35, '`', '~'],
];

const US_TABLE = new Map(JIS_TABLE);
for (const [code, label, shift] of US_SYMBOLS) {
  US_TABLE.set(code, { qmk: JIS_TABLE.get(code)!.qmk, label, shift });
}

const TABLES: Record<SymbolLayout, Map<number, Entry>> = { jis: JIS_TABLE, us: US_TABLE };

const KANA = new Map<number, string>([
  [0x38, '・'], [0x2D, 'ー'], [0x36, '、'], [0x37, '。'], [0x30, '「'], [0x31, '」'], [0x32, '」'],
]);

export const TAP_DANCE_BASE = 0x5700;
export const MACRO_BASE = 0x7700;

const hex = (c: number): string => '0x' + c.toString(16).toUpperCase().padStart(4, '0');

export function modText(mods: number, o: Pick<DecodeOptions, 'os' | 'swapCtrlCmd'>): string {
  const mac = o.os === 'mac';
  const names = mac
    ? [o.swapCtrlCmd ? '⌘' : '⌃', '⇧', '⌥', o.swapCtrlCmd ? '⌃' : '⌘']
    : ['Ctrl', 'Shift', 'Alt', 'Win'];
  const out: string[] = [];
  for (let i = 0; i < 4; i++) if (mods & (1 << i)) out.push(names[i]);
  return out.join(mac ? '' : '+');
}

function baseLabel(table: Map<number, Entry>, kc: number): string {
  const e = table.get(kc);
  return e ? e.label : kc ? hex(kc) : '';
}

export function layerAction(code: number): LayerAction | null {
  if (code >= 0x4000 && code < 0x5000) return { type: 'LT', n: (code >> 8) & 0xF };
  if (code >= 0x5200 && code < 0x5300) {
    const n = code & 0x1F;
    switch ((code - 0x5200) >> 5) {
      case 0: return { type: 'TO', n };
      case 1: return { type: 'MO', n };
      case 2: return { type: 'DF', n };
      case 3: return { type: 'TG', n };
      case 4: return { type: 'OSL', n };
      case 6: return { type: 'TT', n };
    }
  }
  return null;
}

const LAYER_SUB: Record<LayerAction['type'], string> = {
  LT: '', TO: '切替', MO: '押す間', DF: '標準に', TG: 'トグル', OSL: '1回', TT: '押す間/連打',
};

export function decodeKey(code: number, o: DecodeOptions): KeyView {
  if (code === 0) return { main: '', sub: '', cls: 'no' };
  if (code === 1) return { main: '', sub: '', cls: 'trns' };
  const table = TABLES[o.symbolLayout];
  const shifted = !!o.shifted;
  if (shifted && code < 0x100) {
    const s = table.get(code);
    if (s && s.shift) return { main: s.shift, sub: '', cls: 'sym shifted' };
  }
  if (o.kana && !shifted && o.symbolLayout === 'jis' && KANA.has(code)) {
    return { main: KANA.get(code)!, sub: '', cls: 'sym kana' };
  }
  const sized = (main: string, sub: string, cls: string): KeyView => ({
    main, sub, cls: cls + (main.length > 4 ? ' sm' : ''),
  });
  if (code < 0x100) {
    if (code >= 0xE0 && code <= 0xE7) return sized(modText(1 << (code & 3), o), '', 'mod');
    const e = table.get(code);
    if (!e) return sized(hex(code), '', '');
    return sized(e.label, '', /^[^A-Za-z0-9]/.test(e.label) && e.label.length === 1 ? 'sym' : '');
  }
  if (code < 0x2000) {
    const mods = (code >> 8) & 0xF;
    const kc = code & 0xFF;
    const e = table.get(kc);
    if (mods === 2 && e && e.shift) return { main: e.shift, sub: '', cls: 'sym' };
    const sep = o.os === 'mac' ? '' : '+';
    return sized(modText(mods, o) + sep + baseLabel(table, kc), '', '');
  }
  if (code < 0x4000) {
    return sized(baseLabel(table, code & 0xFF), '長押し ' + modText((code >> 8) & 0xF, o), 'dual');
  }
  if (code < 0x5000) {
    return sized(baseLabel(table, code & 0xFF), '長押し L' + ((code >> 8) & 0xF), 'dual');
  }
  const act = layerAction(code);
  if (act) {
    return { main: (act.type === 'MO' ? '' : act.type + ' ') + 'L' + act.n, sub: LAYER_SUB[act.type], cls: 'layer' };
  }
  if (code >= TAP_DANCE_BASE && code < TAP_DANCE_BASE + 0x100) return { main: 'TD' + (code - TAP_DANCE_BASE), sub: '', cls: 'layer' };
  if (code >= MACRO_BASE && code < MACRO_BASE + 0x100) return { main: 'M' + (code - MACRO_BASE), sub: '', cls: 'layer' };
  if (code >= 0x7E00 && code < 0x7E20) {
    const n = code - 0x7E00;
    return { main: n < 3 ? 'BT' + n : 'U' + n, sub: '', cls: 'layer' };
  }
  return sized(hex(code), '', '');
}

export interface KeyParts {
  mods: string;
  key: string;
}

export function decodeKeyParts(code: number, o: DecodeOptions): KeyParts {
  if (code >= 0x100 && code < 0x2000) {
    const mods = (code >> 8) & 0xF;
    const kc = code & 0xFF;
    const e = TABLES[o.symbolLayout].get(kc);
    if (mods && !(mods === 2 && e && e.shift)) {
      return { mods: modText(mods, o), key: baseLabel(TABLES[o.symbolLayout], kc) };
    }
  }
  return { mods: '', key: decodeKey(code, o).main };
}

export function nameToCode(s: string | number): number {
  if (s === -1 || s === '-1' || s === 'KC_NO') return 0;
  if (s === 'KC_TRNS') return 1;
  const str = String(s);
  const kc = (n: string): number => {
    const v = NAMES.get(n);
    if (v === undefined) throw new Error('unknown key ' + n);
    return v;
  };
  let m: RegExpExecArray | null;
  if ((m = /^USER(\d+)$/.exec(str))) return 0x7E00 + Number(m[1]);
  if ((m = /^TD\((\d+)\)$/.exec(str))) return TAP_DANCE_BASE + Number(m[1]);
  if ((m = /^MACRO\((\d+)\)$/.exec(str))) return MACRO_BASE + Number(m[1]);
  if ((m = /^MO\((\d+)\)$/.exec(str))) return 0x5220 + Number(m[1]);
  if ((m = /^LT(\d+)\(KC_(\w+)\)$/.exec(str))) return 0x4000 | (Number(m[1]) << 8) | kc(m[2]);
  if ((m = /^([LR])CTL_T\(KC_(\w+)\)$/.exec(str))) return 0x2000 | ((m[1] === 'R' ? 0x11 : 0x01) << 8) | kc(m[2]);
  if ((m = /^LSFT\(KC_(\w+)\)$/.exec(str))) return 0x0200 | kc(m[1]);
  if ((m = /^LCTL\(KC_(\w+)\)$/.exec(str))) return 0x0100 | kc(m[1]);
  if ((m = /^C_S\(KC_(\w+)\)$/.exec(str))) return 0x0300 | kc(m[1]);
  if ((m = /^KC_(\w+)$/.exec(str))) return kc(m[1]);
  throw new Error('unknown keycode ' + str);
}
