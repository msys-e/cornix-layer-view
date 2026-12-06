export const TOOLTIP_DELAY_MS = 300;

export interface Tip {
  setText(text: string): void;
}

let bubble: HTMLElement | null = null;
let owner: HTMLElement | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function hide(): void {
  clearTimeout(timer);
  owner = null;
  bubble?.remove();
  bubble = null;
}

function show(target: HTMLElement, text: string): void {
  hide();
  owner = target;
  const el = document.createElement('div');
  el.className = 'tooltip';
  el.setAttribute('role', 'tooltip');
  el.textContent = text;
  document.body.append(el);
  const r = target.getBoundingClientRect();
  const w = el.offsetWidth;
  const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), document.documentElement.clientWidth - w - 8);
  el.style.setProperty('--x', `${left}px`);
  el.style.setProperty('--y', `${r.bottom + 8}px`);
  bubble = el;
}

export function attachTooltip(target: HTMLElement, text: string): Tip {
  let current = text;
  const schedule = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => show(target, current), TOOLTIP_DELAY_MS);
  };
  target.addEventListener('mouseenter', schedule);
  target.addEventListener('mouseleave', hide);
  target.addEventListener('focus', () => { if (target.matches(':focus-visible')) show(target, current); });
  target.addEventListener('blur', hide);
  target.addEventListener('click', hide);
  target.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  return {
    setText(next) {
      current = next;
      if (owner === target && bubble) bubble.textContent = next;
    },
  };
}
