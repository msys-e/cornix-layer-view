import type { ViewState } from '../app/session';
import type { RenderOptions } from './board';

export type TabId = 'layout' | 'tapdance' | 'combo' | 'macro';

export const TABS: readonly { id: TabId; label: string }[] = [
  { id: 'layout', label: '配置' },
  { id: 'tapdance', label: 'タップダンス' },
  { id: 'combo', label: 'コンボ' },
  { id: 'macro', label: 'マクロ' },
];

export function isTabId(v: string | null): v is TabId {
  return TABS.some((t) => t.id === v);
}

export interface TabRenderContext {
  state: ViewState;
  opts: RenderOptions;
}

export interface TabView {
  readonly el: HTMLElement;
  render(ctx: TabRenderContext): void;
}

export function createPlaceholderView(): TabView {
  const el = document.createElement('div');
  el.className = 'placeholder';
  el.textContent = '準備中';
  return { el, render() {} };
}

// The layout view always renders because it can live in the picture-in-picture window while another tab is shown.
// Each tab owns one panel; only the active one is visible. Tabs that are not implemented yet get a
// placeholder, so a later implementation only has to replace its entry in `views`.
export interface TabHost {
  select(id: TabId): void;
  readonly active: () => TabId;
  render(ctx: TabRenderContext): void;
}

export function createTabHost(
  root: HTMLElement, views: Readonly<Record<TabId, TabView>>, onSelect: (id: TabId) => void,
): TabHost {
  const panels = new Map<TabId, HTMLElement>();
  for (const t of TABS) {
    const panel = document.createElement('div');
    panel.className = 'tab-panel';
    panel.id = `panel-${t.id}`;
    panel.setAttribute('role', 'tabpanel');
    panel.append(views[t.id].el);
    panel.hidden = true;
    panels.set(t.id, panel);
    root.append(panel);
  }
  let current: TabId = 'layout';
  let last: TabRenderContext | null = null;
  const show = (): void => {
    for (const [id, panel] of panels) panel.hidden = id !== current;
  };
  show();
  return {
    active: () => current,
    select(id) {
      current = id;
      show();
      if (last) views[id].render(last);
      onSelect(id);
    },
    render(ctx) {
      last = ctx;
      views.layout.render(ctx);
      if (current !== 'layout') views[current].render(ctx);
    },
  };
}
