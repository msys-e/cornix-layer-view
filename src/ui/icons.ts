const NS = 'http://www.w3.org/2000/svg';

type Shape = readonly [tag: 'path' | 'rect' | 'circle', attrs: Readonly<Record<string, string | number>>];

const p = (d: string): Shape => ['path', { d }];

export const ICONS = {
  plug: [p('M9 7V3'), p('M15 7V3'), p('M6 7h12v5a6 6 0 0 1-12 0z'), p('M12 18v3')],
  pip: [
    ['rect', { x: 3, y: 5, width: 18, height: 14, rx: 2 }],
    ['rect', { x: 12, y: 11, width: 7, height: 6, rx: 1 }],
  ],
  sliders: [
    p('M4 6h10'), p('M18 6h2'), ['circle', { cx: 16, cy: 6, r: 2 }],
    p('M4 12h2'), p('M10 12h10'), ['circle', { cx: 8, cy: 12, r: 2 }],
    p('M4 18h10'), p('M18 18h2'), ['circle', { cx: 16, cy: 18, r: 2 }],
  ],
  back: [p('M15 6l-6 6 6 6')],
  turnLeft: [p('M3 12a9 9 0 1 0 3-6.7'), p('M3 4v5h5')],
  turnRight: [p('M21 12a9 9 0 1 1-3-6.7'), p('M21 4v5h-5')],
} as const satisfies Record<string, readonly Shape[]>;

export function svgIcon(shapes: readonly Shape[], size: number, strokeWidth = 2): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': strokeWidth, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
  })) svg.setAttribute(k, String(v));
  for (const [tag, attrs] of shapes) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    svg.append(el);
  }
  return svg;
}
