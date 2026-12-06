import type { BoardDef } from '../boards/types';
import type { EncoderMap, Keymap } from '../keymap/keycodes';
import type { Pos } from '../keymap/tracker';
import type { Link } from './link';
import {
  countTerminators, parseCombo, parseCounts, parseTapDance, splitMacros,
  type Combo, type Counts, type Lists, type ListSlot, type Macro, type TapDance,
} from './lists';

const LENIENT = { lenient: true } as const;
const MAX_ENTRIES = 128;
const MAX_MACRO_BUFFER = 16384;

export interface UnlockStatus {
  unlocked: boolean;
  inProgress: boolean;
  keys: [number, number][];
}

export interface UnlockPoll {
  unlocked: boolean;
  inProgress: boolean;
  remaining: number;
}

export async function hello(link: Link): Promise<void> {
  await link.request([0x01]);
}

export async function readLayerCount(link: Link): Promise<number> {
  const layers = (await link.request([0x11]))[1];
  if (!(layers >= 1 && layers <= 32)) throw new Error('レイヤー数が不正です: ' + layers);
  return layers;
}

export function parseKeymap(buf: Uint8Array, layers: number, board: BoardDef): Keymap {
  const km: Keymap = [];
  let o = 0;
  for (let l = 0; l < layers; l++) {
    const rows: number[][] = [];
    for (let r = 0; r < board.rows; r++) {
      const row: number[] = [];
      for (let c = 0; c < board.cols; c++) {
        row.push((buf[o] << 8) | buf[o + 1]);
        o += 2;
      }
      rows.push(row);
    }
    km.push(rows);
  }
  return km;
}

export async function readKeymap(
  link: Link, board: BoardDef, onProgress?: (done: number, total: number) => void,
): Promise<Keymap> {
  const layers = await readLayerCount(link);
  const total = layers * board.rows * board.cols * 2;
  const buf = new Uint8Array(total);
  for (let off = 0; off < total;) {
    const size = Math.min(28, total - off);
    const r = await link.request([0x12, off >> 8, off & 0xFF, size]);
    buf.set(r.subarray(4, 4 + size), off);
    off += size;
    if (onProgress) onProgress(off, total);
  }
  return parseKeymap(buf, layers, board);
}

export async function readEncoders(link: Link, layers: number, board: BoardDef): Promise<EncoderMap> {
  const out: EncoderMap = [];
  for (let l = 0; l < layers; l++) {
    const row = [];
    for (let idx = 0; idx < board.encoders.length; idx++) {
      const r = await link.request([0xFE, 0x03, l, idx]);
      row.push({ ccw: (r[0] << 8) | r[1], cw: (r[2] << 8) | r[3] });
    }
    out.push(row);
  }
  return out;
}

export async function readUnlock(link: Link): Promise<UnlockStatus> {
  const r = await link.request([0xFE, 0x05]);
  const keys: [number, number][] = [];
  for (let i = 2; i + 1 < 32 && r[i] !== 0xFF; i += 2) keys.push([r[i], r[i + 1]]);
  return { unlocked: !!r[0], inProgress: !!r[1], keys };
}

export async function startUnlock(link: Link): Promise<void> {
  await link.request([0xFE, 0x06]);
}

export async function pollUnlock(link: Link): Promise<UnlockPoll> {
  const r = await link.request([0xFE, 0x07]);
  return { unlocked: !!r[0], inProgress: !!r[1], remaining: r[2] };
}

export function parsePressed(r: Uint8Array, board: BoardDef): Pos[] {
  const out: Pos[] = [];
  for (let row = 0; row < board.rows; row++) {
    for (let c = 0; c < board.cols; c++) if (r[2 + row] & (1 << c)) out.push([row, c]);
  }
  return out;
}

export async function readPressed(link: Link, board: BoardDef): Promise<Pos[]> {
  return parsePressed(await link.request([0x02, 0x03]), board);
}

export async function readCounts(link: Link): Promise<Counts> {
  const c = parseCounts(await link.request([0xFE, 0x0D, 0x00], LENIENT));
  if (c.tapDance > MAX_ENTRIES || c.combo > MAX_ENTRIES) throw new Error('登録数が不正です');
  return c;
}

export async function readTapDances(link: Link, count: number): Promise<TapDance[]> {
  const out: TapDance[] = [];
  for (let i = 0; i < count; i++) {
    const td = parseTapDance(i, await link.request([0xFE, 0x0D, 0x01, i], LENIENT));
    if (td) out.push(td);
  }
  return out;
}

export async function readCombos(link: Link, count: number): Promise<Combo[]> {
  const out: Combo[] = [];
  for (let i = 0; i < count; i++) {
    const c = parseCombo(i, await link.request([0xFE, 0x0D, 0x03, i], LENIENT));
    if (c) out.push(c);
  }
  return out;
}

export async function readMacros(link: Link): Promise<Macro[]> {
  const count = (await link.request([0x0C], LENIENT))[1];
  if (count === 0) return [];
  const sizeReply = await link.request([0x0D], LENIENT);
  const size = (sizeReply[1] << 8) | sizeReply[2];
  if (size > MAX_MACRO_BUFFER) throw new Error('マクロ領域の大きさが不正です: ' + size);
  const buf = new Uint8Array(size);
  for (let off = 0; off < size;) {
    const n = Math.min(28, size - off);
    const r = await link.request([0x0E, off >> 8, off & 0xFF, n], LENIENT);
    buf.set(r.subarray(4, 4 + n), off);
    off += n;
    if (countTerminators(buf.subarray(0, off)) >= count) break;
  }
  return splitMacros(buf, count);
}

// Runs alongside the key-state polling so the layout goes live without waiting for about 70 extra round trips.
// Draining here would swallow the polling replies, so after an unanswered read this only waits for the late
// reply to pass before the next kind is read.
export async function readLists(link: Link, lists: Lists, onChange: () => void): Promise<void> {
  const attempt = async <T>(slot: ListSlot<T>, run: () => Promise<T[]>): Promise<void> => {
    try {
      slot.items = await run();
      slot.state = 'ok';
    } catch {
      slot.state = 'error';
      await new Promise((res) => setTimeout(res, 400));
    }
    onChange();
  };
  let counts: Counts | null = null;
  try {
    counts = await readCounts(link);
  } catch {
    lists.tapDance.state = 'error';
    lists.combo.state = 'error';
    onChange();
    await new Promise((res) => setTimeout(res, 400));
  }
  if (counts) {
    const c = counts;
    await attempt(lists.tapDance, () => readTapDances(link, c.tapDance));
    await attempt(lists.combo, () => readCombos(link, c.combo));
  }
  await attempt(lists.macro, () => readMacros(link));
}
