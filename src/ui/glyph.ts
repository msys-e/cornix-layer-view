// Punctuation sits low or high inside its em box, so centring the box does not centre the glyph.
// Values are em offsets (negative = up) tuned by eye against the default system fonts.
const GLYPH_DY: Readonly<Record<string, number>> = {
  ',': -0.2, '.': -0.2, '_': -0.12, '、': -0.2, '。': -0.2, '・': 0, '/': 0,
  '^': 0.14, '~': 0.12, '*': 0.18, '"': 0.14, "'": 0.14, '`': 0.14, '-': 0, '=': 0, ':': 0, ';': 0,
};

export function glyphOffsetEm(main: string): number {
  return GLYPH_DY[main] ?? 0;
}
