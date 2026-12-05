import type { BoardDef, KeyPos } from './types';

function buildKeys(): KeyPos[] {
  const LCOL_Y = [0.5, 0.5, 0.25, 0, 0.25, 0.5];
  const RCOL_X = [13.5, 12.5, 11.5, 10.5, 9.5, 8.5];
  const LEFT_THUMB: [number, number, number][] = [[3.5, 3.6, 0], [4.57, 3.7, 10], [5.65, 4.0, 20]];
  const RIGHT_THUMB: [number, number, number][] = [[10.0, 3.6, 0], [8.93, 3.7, -10], [7.85, 4.0, -20]];
  const out: KeyPos[] = [];
  for (let r = 0; r < 8; r++) {
    const right = r >= 4;
    const rr = right ? r - 4 : r;
    for (let c = 0; c < 6; c++) {
      const thumb = rr === 3 && c >= 3;
      let x: number;
      let y: number;
      let rot = 0;
      if (thumb) {
        [x, y, rot] = (right ? RIGHT_THUMB : LEFT_THUMB)[c - 3];
      } else {
        x = right ? RCOL_X[c] : c;
        y = LCOL_Y[c] + rr;
      }
      out.push({ r, c, x, y, rot, thumb, enc: false });
    }
  }
  out.push({ r: 2, c: 6, x: 6.0, y: 2.0, rot: 0, thumb: false, enc: true });
  out.push({ r: 5, c: 6, x: 7.5, y: 2.0, rot: 0, thumb: false, enc: true });
  return out;
}

export const cornix: BoardDef = {
  id: 'cornix',
  name: 'Cornix',
  hidFilters: [{ vendorId: 0xE118, productId: 0x0001, usagePage: 0xFF60, usage: 0x61 }],
  rows: 8,
  cols: 7,
  keys: buildKeys(),
  encoders: [
    { x: 6.0, y: 0.7, matrix: { r: 2, c: 6 } },
    { x: 7.27, y: 0.7, matrix: { r: 5, c: 6 } },
  ],
};
