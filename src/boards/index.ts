import { cornix } from './cornix';
import type { BoardDef } from './types';

export type { BoardDef, EncoderPos, HidFilter, KeyPos } from './types';

export const boards: readonly BoardDef[] = [cornix];

export const defaultBoard: BoardDef = cornix;

export function getBoard(id: string): BoardDef | undefined {
  return boards.find((b) => b.id === id);
}
