import type { BoardDef } from './boards/types';
import { cornix } from './boards/cornix';
import type { Transport } from './hid/transport';
import { nameToCode } from './keymap/keycodes';

const MOCK_LAYERS: string[][] = [
  ["KC_ESCAPE KC_Q KC_W KC_E KC_R KC_T -1", "LT3(KC_TAB) KC_A KC_S KC_D KC_F KC_G -1", "KC_LSHIFT KC_Z KC_X KC_C KC_V KC_B KC_MUTE", "KC_LCTRL KC_LGUI KC_LALT LCTL_T(KC_LANG2) KC_SPACE MO(1) -1", "KC_BSPACE KC_P KC_O KC_I KC_U KC_Y -1", "KC_ENTER KC_SCOLON KC_L KC_K KC_J KC_H KC_BTN3", "KC_SLASH KC_UP KC_DOT KC_COMMA KC_M KC_N -1", "KC_RIGHT KC_DOWN KC_LEFT RCTL_T(KC_LANG1) KC_ENTER LT2(KC_BSPACE) -1"],
  ["KC_ESCAPE KC_1 KC_2 KC_3 KC_4 KC_5 -1", "LSFT(KC_QUOTE) LSFT(KC_1) LSFT(KC_2) LSFT(KC_3) LSFT(KC_4) LSFT(KC_5) -1", "KC_TRNS LSFT(KC_EQUAL) LSFT(KC_JYEN) LSFT(KC_LBRACKET) KC_LBRACKET KC_EQUAL KC_MUTE", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_MINUS KC_0 KC_9 KC_8 KC_7 KC_6 -1", "KC_QUOTE LSFT(KC_MINUS) LSFT(KC_9) LSFT(KC_8) LSFT(KC_7) LSFT(KC_6) KC_BTN3", "KC_RO LSFT(KC_RO) KC_NONUS_HASH KC_RBRACKET LSFT(KC_NONUS_HASH) LSFT(KC_RBRACKET) -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS MO(3) -1"],
  ["KC_TRNS KC_F6 KC_F7 KC_F8 KC_F9 KC_F10 -1", "KC_F11 KC_LCTRL KC_LALT KC_LGUI KC_LSHIFT KC_F12 -1", "KC_TRNS KC_F1 KC_F2 KC_F3 KC_F4 KC_F5 KC_MUTE", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS MO(4) -1", "KC_TRNS KC_PSCREEN KC_END KC_PGUP KC_PGDOWN KC_HOME -1", "KC_TRNS KC_TRNS KC_RIGHT KC_UP KC_DOWN KC_LEFT KC_BTN3", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1"],
  ["KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_MUTE", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_BSPACE KC_KP_MINUS KC_9 KC_8 KC_7 KC_KP_SLASH -1", "KC_ENTER KC_KP_PLUS KC_6 KC_5 KC_4 KC_KP_ASTERISK KC_BTN3", "KC_TRNS KC_DOT KC_3 KC_2 KC_1 KC_COMMA -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_0 KC_TRNS -1"],
  ["KC_TRNS KC_F1 KC_F2 KC_F3 KC_F4 KC_F5 -1", "KC_CAPSLOCK KC_F11 KC_F12 KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS USER00 USER01 USER02 KC_NUMLOCK KC_TRNS KC_MUTE", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_F10 KC_F9 KC_F8 KC_F7 KC_F6 -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_PSCREEN KC_BTN3", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1"],
  ["KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1"],
  ["KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1"],
  ["KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1"],
  ["KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1"],
  ["KC_TRNS TD(0) TD(1) MACRO(0) MACRO(1) KC_TRNS -1", "KC_TRNS KC_F13 KC_F14 KC_F15 KC_F16 KC_F17 -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1", "KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS KC_TRNS -1"]
];
const MOCK_ENCODERS: string[][][] = [[["LCTL(KC_PGUP)", "LCTL(KC_PGDOWN)"], ["C_S(KC_UP)", "C_S(KC_DOWN)"]], [["KC_WH_L", "KC_WH_R"], ["KC_WH_U", "KC_WH_D"]], [["KC_VOLD", "KC_VOLU"], ["KC_WH_U", "KC_WH_D"]], [["KC_VOLD", "KC_VOLU"], ["KC_WH_U", "KC_WH_D"]], [["KC_VOLD", "KC_VOLU"], ["KC_WH_U", "KC_WH_D"]], [["KC_TRNS", "KC_TRNS"], ["KC_TRNS", "KC_TRNS"]], [["KC_TRNS", "KC_TRNS"], ["KC_TRNS", "KC_TRNS"]], [["KC_TRNS", "KC_TRNS"], ["KC_TRNS", "KC_TRNS"]], [["KC_TRNS", "KC_TRNS"], ["KC_TRNS", "KC_TRNS"]], [["KC_TRNS", "KC_TRNS"], ["KC_TRNS", "KC_TRNS"]]];

const SAMPLE_TAP_DANCES: string[][] = [
  ['KC_A', 'KC_LCTRL', 'KC_ESCAPE', 'MO(2)'],
  ['KC_SCOLON', 'KC_LSHIFT', 'LSFT(KC_SCOLON)', '-1'],
  ['KC_TAB', 'LCTL(KC_TAB)', 'LSFT(KC_TAB)', 'KC_LALT'],
];
// TD0/TD1, M0/M1 and C0/C1 sit on layer 9; TD2, M2 and C2 are deliberately placed nowhere.
const SAMPLE_COMBOS: { keys: string[]; out: string }[] = [
  { keys: ['KC_F13', 'KC_F14'], out: 'KC_ESCAPE' },
  { keys: ['KC_F15', 'KC_F16', 'KC_F17'], out: 'LCTL(KC_Z)' },
  { keys: ['KC_F20', 'KC_F21'], out: 'KC_LBRACKET' },
];

const macroDelay = (ms: number): number[] => [1, 4, (ms % 255) + 1, Math.floor(ms / 255) + 1];
const macroText = (t: string): number[] => Array.from(t, (c) => c.charCodeAt(0));
const SAMPLE_MACROS: number[][] = [
  [...macroText('Thanks!'), 1, 1, 0x28],
  [1, 2, 0xE0, 1, 1, 0x06, 1, 3, 0xE0, ...macroDelay(300), 1, 2, 0xE0, 1, 1, 0x19, 1, 3, 0xE0],
  [1, 5, 0x04, 0x02, 1, 9, 5],
];

export type MockLists = 'sample' | 'empty' | 'fail';

export interface MockOptions {
  lists?: MockLists;
  unlocked?: boolean;
  unlockPolls?: number;
  delay?: number;
  board?: BoardDef;
}

export class MockDevice implements Transport {
  onReport: ((data: Uint8Array) => void) | null = null;
  readonly sent: Uint8Array[] = [];
  readonly pressed = new Set<string>();
  readonly layers: number[][][];
  readonly encoders: number[][][];
  readonly listMode: MockLists;
  private readonly macroBuf: Uint8Array;
  unlocked: boolean;
  inProgress = false;
  private readonly unlockPolls: number;
  private counter = 0;
  private readonly delay: number;
  private readonly board: BoardDef;

  constructor(opts?: MockOptions) {
    this.board = opts?.board ?? cornix;
    this.unlocked = !!opts?.unlocked;
    this.listMode = opts?.lists ?? 'sample';
    this.macroBuf = new Uint8Array(1024);
    if (this.listMode === 'sample') {
      const bytes = SAMPLE_MACROS.flatMap((m) => [...m, 0]);
      this.macroBuf.set(bytes);
    }
    this.unlockPolls = opts?.unlockPolls || 3;
    this.delay = opts?.delay ?? 20;
    this.layers = MOCK_LAYERS.map((l) => l.map((row) => row.split(' ').map(nameToCode)));
    this.encoders = MOCK_ENCODERS.map((l) => l.map((e) => e.map(nameToCode)));
  }

  write(buf: Uint8Array): void {
    this.sent.push(Uint8Array.from(buf));
    const out = new Uint8Array(32);
    const c = buf[0];
    if (c === 0x01) {
      out[0] = 1;
      out[2] = 9;
    } else if (c === 0x11) {
      out[0] = 0x11;
      out[1] = this.layers.length;
    } else if (c === 0x12) {
      const off = (buf[1] << 8) | buf[2];
      const size = buf[3];
      out.set(buf.subarray(0, 4));
      const all = new Uint8Array(this.layers.length * this.board.rows * this.board.cols * 2);
      let o = 0;
      for (const l of this.layers) for (const row of l) for (const k of row) { all[o++] = k >> 8; all[o++] = k & 0xFF; }
      out.set(all.subarray(off, off + size), 4);
    } else if (c === 0x02) {
      out[0] = 2;
      out[1] = 3;
      if (this.unlocked) {
        for (const k of this.pressed) {
          const [r, col] = k.split(',').map(Number);
          out[2 + r] |= 1 << col;
        }
      }
    } else if (c === 0x0C || c === 0x0D || c === 0x0E || (c === 0xFE && buf[1] === 0x0D)) {
      if (this.listMode === 'fail') return;
      this.answerList(buf, out);
    } else if (c === 0xFE && buf[1] === 0x00) {
      out[0] = 6;
    } else if (c === 0xFE && buf[1] === 0x03) {
      const e = this.encoders[buf[2]][buf[3]];
      out[0] = e[0] >> 8; out[1] = e[0] & 0xFF; out[2] = e[1] >> 8; out[3] = e[1] & 0xFF;
    } else if (c === 0xFE && buf[1] === 0x05) {
      out.fill(0xFF);
      out[0] = this.unlocked ? 1 : 0;
      out[1] = this.inProgress ? 1 : 0;
      out[2] = 1; out[3] = 1; out[4] = 1; out[5] = 2;
    } else if (c === 0xFE && buf[1] === 0x06) {
      this.inProgress = true;
      this.counter = this.unlockPolls;
    } else if (c === 0xFE && buf[1] === 0x07) {
      if (this.inProgress && --this.counter <= 0) {
        this.unlocked = true;
        this.inProgress = false;
      }
      out[0] = this.unlocked ? 1 : 0;
      out[1] = this.inProgress ? 1 : 0;
      out[2] = this.counter;
    } else {
      throw new Error('mock: unexpected command ' + c);
    }
    setTimeout(() => { if (this.onReport) this.onReport(out); }, this.delay);
  }

  private answerList(buf: Uint8Array, out: Uint8Array): void {
    const sample = this.listMode === 'sample';
    const put = (o: number, name: string): void => {
      const v = name === '-1' ? 0 : nameToCode(name);
      out[o] = v & 0xFF;
      out[o + 1] = v >> 8;
    };
    if (buf[0] === 0x0C) {
      out[0] = 0x0C;
      out[1] = 32;
    } else if (buf[0] === 0x0D) {
      out[0] = 0x0D;
      out[1] = this.macroBuf.length >> 8;
      out[2] = this.macroBuf.length & 0xFF;
    } else if (buf[0] === 0x0E) {
      const off = (buf[1] << 8) | buf[2];
      out.set(buf.subarray(0, 4));
      out.set(this.macroBuf.subarray(off, off + buf[3]), 4);
    } else if (buf[2] === 0x00) {
      out[0] = 32;
      out[1] = 32;
    } else if (buf[2] === 0x01) {
      const td = sample ? SAMPLE_TAP_DANCES[buf[3]] : undefined;
      td?.forEach((n, i) => put(1 + i * 2, n));
      out[9] = 0xFA;
    } else {
      const cb = sample ? SAMPLE_COMBOS[buf[3]] : undefined;
      cb?.keys.forEach((n, i) => put(1 + i * 2, n));
      if (cb) put(9, cb.out);
    }
  }

  dispose(): void {
    this.onReport = null;
  }
}
