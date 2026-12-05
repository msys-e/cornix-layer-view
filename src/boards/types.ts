export interface HidFilter {
  vendorId: number;
  productId: number;
  usagePage: number;
  usage: number;
}

export interface KeyPos {
  r: number;
  c: number;
  x: number;
  y: number;
  rot: number;
  thumb: boolean;
  enc: boolean;
}

export interface EncoderPos {
  x: number;
  y: number;
  matrix: { r: number; c: number };
}

export interface BoardDef {
  id: string;
  name: string;
  hidFilters: HidFilter[];
  rows: number;
  cols: number;
  keys: KeyPos[];
  encoders: EncoderPos[];
}
