import { WindowOwner } from './app/owner';
import type { Phase } from './app/phase';
import {
  Connection, SUPERSEDED_MESSAGE, createViewState, runSession, type SessionDeps,
} from './app/session';
import { defaultBoard } from './boards';
import { isTargetDevice } from './hid/transport';
import { Link } from './hid/link';
import { decodeKey } from './keymap/keycodes';
import { resolveKey } from './keymap/tracker';
import { MockDevice } from './mock';
import { loadSettings, saveSettings, type Settings } from './settings';
import { createBoardView, layerName } from './ui/board';
import { createHeader } from './ui/header';
import { createListView } from './ui/lists';
import { boardOpacity, noticeFor, statusFor, statusHint } from './ui/notice';
import { detectOs, resolveOs } from './ui/os-label';
import { setupPip } from './ui/pip';
import { createSettingsPanel } from './ui/settings-panel';
import { createTabHost, isTabId, type TabId, type TabView } from './ui/tabs';
import { applyTheme, themeFromParam } from './ui/theme';
import { setupWindowSize } from './ui/window-size';

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
const mockMode = params.get('mock') === '1';
const board = defaultBoard;

// Hidden URL options for design review: `theme` overrides the saved colour scheme without saving it,
// `scene` freezes the connection phase in mock mode.
const themeOverride = themeFromParam(params.get('theme'));
const SCENE_PHASES: Readonly<Record<string, Phase | null>> = {
  first: 'idle', unlock: null, reconnect: 'reconnecting', superseded: 'stopped', unsupported: 'unsupported',
  empty: null, listfail: null,
};
const sceneParam = params.get('scene');
const scene = mockMode && sceneParam !== null && sceneParam in SCENE_PHASES ? sceneParam : null;
const forcedPhase: Phase | null = scene ? SCENE_PHASES[scene] : null;

function safeStorage(): Storage | null {
  try { return localStorage; } catch { return null; }
}
const storage = safeStorage();

let settings: Settings = loadSettings(storage);
const detectedOs = detectOs(navigator);
const state = createViewState();
const hasHid = 'hid' in navigator;
const ui = { phase: (!mockMode && !hasHid ? 'unsupported' : 'idle') as Phase, detail: '', pct: 0 };
let pipDoc: Document | null = null;
const lockedHint = mockMode ? '模擬デバイスのため切り替えられません' : !hasHid ? 'このブラウザでは接続できません' : null;

function refreshTheme(): void {
  applyTheme(themeOverride ?? settings.theme, pipDoc ? [document, pipDoc] : [document]);
}
refreshTheme();

let connectAction: () => void = () => {};
let disconnectAction: () => void = () => {};
const view = createBoardView(board, () => connectAction());
const tabViews: Record<TabId, TabView> = {
  layout: view,
  tapdance: createListView('tapdance', board),
  combo: createListView('combo', board),
  macro: createListView('macro', board),
};

const settingsRoot = byId('settingsView');
const panelsRoot = byId('tabPanels');
function openSettings(open: boolean): void {
  settingsRoot.hidden = !open;
  panelsRoot.hidden = open;
  header.setSettingsOpen(open);
  if (!open) header.setActiveTab(tabs.active());
}

const header = createHeader(byId('topbar'), {
  onTab: (id) => { openSettings(false); tabs.select(id); },
  onStatus: () => (ui.phase === 'connected' ? disconnectAction() : connectAction()),
  onSettings: () => openSettings(Boolean(settingsRoot.hidden)),
});
const tabs = createTabHost(panelsRoot, tabViews, (id) => header.setActiveTab(id));

let renderQueued = false;
function scheduleRender(): void {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    const os = resolveOs(settings.osLabels, detectedOs);
    const opts = {
      os,
      swapCtrlCmd: settings.swapCtrlCmdOnMac,
      symbolLayout: settings.symbolLayout,
      kanaLegends: settings.kanaLegends,
      tapHoldMs: settings.tapHoldMs,
    };
    tabs.render({ state, opts });
    header.setLayer(layerName(state.layer));
    header.setKana(state.ime === 'kana');
    const st = statusFor(ui.phase, ui.detail);
    header.setStatus(st.text, st.tone, lockedHint ?? statusHint(ui.phase));
    const unlockNames = state.km
      ? [...state.unlockKeys]
        .map((k) => {
          const [r, c] = k.split(',').map(Number);
          return decodeKey(resolveKey(state.km!, [0], r, c).code, { ...opts }).main;
        })
        .filter(Boolean)
      : [];
    view.setNotice(
      noticeFor(ui.phase, { unlockNames, secure: window.isSecureContext, detail: ui.detail || undefined }),
      ui.pct, boardOpacity(ui.phase),
    );
  });
}

const panel = createSettingsPanel(settingsRoot, {
  detectedOs,
  get: () => settings,
  set: (next) => {
    settings = next;
    saveSettings(storage, settings);
    refreshTheme();
    scheduleRender();
  },
});
if (params.get('settings') === '1') openSettings(true);
const tabParam = params.get('tab');
if (isTabId(tabParam)) tabs.select(tabParam);
else header.setActiveTab('layout');

setupPip(header.pip, view.el, byId('panel-layout'), scheduleRender, (doc) => {
  pipDoc = doc;
  refreshTheme();
});
setupWindowSize(() => settings, (windowSize) => {
  settings = { ...settings, windowSize };
  saveSettings(storage, settings);
  panel.sync();
});

const deps: SessionDeps = {
  board,
  state,
  ui: {
    setPhase(phase, detail) {
      if (forcedPhase) return;
      ui.phase = phase;
      ui.detail = detail ?? '';
      scheduleRender();
    },
    showUnlock(on, pct) {
      ui.pct = on ? pct || 0 : 0;
    },
    changed: scheduleRender,
  },
  getSettings: () => settings,
};

async function runMock(): Promise<void> {
  const lists = scene === 'empty' ? 'empty' : scene === 'listfail' ? 'fail' : 'sample';
  const dev = new MockDevice({ unlockPolls: scene === 'unlock' ? 100 : 8, unlocked: !!scene && scene !== 'unlock', lists });
  const link = new Link(dev);
  header.status.setDisabled(true);
  const hint = document.createElement('p');
  hint.className = 'mockhint';
  hint.textContent = '模擬デバイスで動作中: キーをクリックしている間が押下状態になります。';
  view.el.append(hint);
  for (const [key, el] of view.keyEls) {
    el.addEventListener('pointerdown', () => dev.pressed.add(key));
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => dev.pressed.delete(key));
  }
  try {
    await runSession(link, () => true, deps);
  } catch (e) {
    ui.phase = 'error';
    ui.detail = '模擬デバイスのエラー: ' + (e as Error).message;
    scheduleRender();
  }
}

if (forcedPhase) {
  ui.phase = forcedPhase;
}

if (mockMode) {
  if (scene !== 'first') void runMock();
} else if (!hasHid) {
  header.status.setDisabled(true);
} else {
  let conn: Connection;
  const owner = new WindowOwner(storage, window, () => conn.abort(SUPERSEDED_MESSAGE));
  conn = new Connection(deps, owner);
  const start = (): void => { void conn.start(); };
  disconnectAction = () => { void conn.stop(); };
  connectAction = async () => {
    try {
      const known = (await navigator.hid.getDevices()).some((d) => isTargetDevice(d, board));
      if (!known) await navigator.hid.requestDevice({ filters: board.hidFilters });
      start();
    } catch (e) {
      deps.ui.setPhase('error', '接続を開始できませんでした: ' + (e as Error).message);
    }
  };
  navigator.hid.addEventListener('disconnect', (e) => {
    if (isTargetDevice(e.device, board)) conn.abort('切断されました');
  });
  navigator.hid.addEventListener('connect', (e) => {
    if (isTargetDevice(e.device, board) && !owner.superseded && !conn.stoppedByUser) start();
  });
  void navigator.hid.getDevices().then((ds) => {
    if (ds.some((d) => isTargetDevice(d, board))) start();
  });
}
scheduleRender();
