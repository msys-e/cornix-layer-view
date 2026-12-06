import { ICONS, svgIcon } from './icons';
import type { StatusTone } from './notice';
import { TABS, type TabId } from './tabs';
import { attachTooltip, type Tip } from './tooltip';

export interface HeaderHandlers {
  onTab(id: TabId): void;
  onStatus(): void;
  onSettings(): void;
}

export interface IconButton {
  readonly el: HTMLButtonElement;
  readonly tip: Tip;
  setDisabled(disabled: boolean): void;
}

export interface Header {
  readonly status: IconButton;
  readonly pip: IconButton;
  readonly settings: IconButton;
  setLayer(name: string): void;
  setKana(on: boolean): void;
  setStatus(text: string, tone: StatusTone, hint: string): void;
  setActiveTab(id: TabId): void;
  setSettingsOpen(open: boolean): void;
}

function iconButton(
  icon: keyof typeof ICONS, label: string, tip: string, onClick: () => void,
): IconButton {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'icon-btn';
  el.setAttribute('aria-label', label);
  el.append(svgIcon(ICONS[icon], 18));
  const t = attachTooltip(el, tip);
  el.addEventListener('click', () => { if (el.getAttribute('aria-disabled') !== 'true') onClick(); });
  return {
    el, tip: t,
    // aria-disabled instead of disabled: a disabled button gets no hover, so its tooltip could not explain why.
    setDisabled(d) { el.setAttribute('aria-disabled', String(d)); },
  };
}

export function createHeader(root: HTMLElement, h: HeaderHandlers): Header {
  const left = document.createElement('div');
  left.className = 'hd-left';
  const layer = document.createElement('span');
  layer.className = 'layer-name';
  const kana = document.createElement('span');
  kana.className = 'kana-mark';
  kana.textContent = 'かな';
  kana.style.visibility = 'hidden';
  left.append(layer, kana);

  const mid = document.createElement('div');
  mid.className = 'hd-tabs';
  mid.setAttribute('role', 'tablist');
  const tabEls = new Map<TabId, HTMLButtonElement>();
  for (const t of TABS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tab';
    b.id = `tab-${t.id}`;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', `panel-${t.id}`);
    b.textContent = t.label;
    b.addEventListener('click', () => h.onTab(t.id));
    tabEls.set(t.id, b);
    mid.append(b);
  }

  const right = document.createElement('div');
  right.className = 'hd-right';
  const statusEl = document.createElement('button');
  statusEl.type = 'button';
  statusEl.className = 'status-btn';
  const dot = document.createElement('span');
  dot.className = 'dot';
  dot.setAttribute('aria-hidden', 'true');
  const statusText = document.createElement('span');
  statusEl.append(dot, statusText);
  const statusTip = attachTooltip(statusEl, '');
  statusEl.addEventListener('click', () => { if (statusEl.getAttribute('aria-disabled') !== 'true') h.onStatus(); });
  const status: IconButton = {
    el: statusEl, tip: statusTip,
    setDisabled(d) { statusEl.setAttribute('aria-disabled', String(d)); },
  };
  const sep = document.createElement('span');
  sep.className = 'hd-sep';
  sep.setAttribute('aria-hidden', 'true');
  const pip = iconButton('pip', '最前面の小窓', '常に手前に出る小窓で表示する', () => {});
  const settings = iconButton('sliders', '設定', '設定を開く', h.onSettings);
  right.append(statusEl, sep, pip.el, settings.el);

  root.append(left, mid, right);

  return {
    status, pip, settings,
    setLayer(name) { if (layer.textContent !== name) layer.textContent = name; },
    setKana(on) { kana.style.visibility = on ? 'visible' : 'hidden'; },
    setStatus(text, tone, hint) {
      statusText.textContent = text;
      statusEl.dataset.tone = tone;
      statusTip.setText(hint);
    },
    setActiveTab(id) {
      for (const [k, b] of tabEls) {
        b.setAttribute('aria-selected', String(k === id));
      }
    },
    setSettingsOpen(open) {
      settings.el.setAttribute('aria-pressed', String(open));
      for (const b of tabEls.values()) if (open) b.setAttribute('aria-selected', 'false');
    },
  };
}
