import type { BoardDef } from '../boards/types';
import type { EncoderMap, Keymap } from '../keymap/keycodes';
import type { Pos } from '../keymap/tracker';
import type { Link } from './link';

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
