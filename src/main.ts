import { WindowOwner } from './app/owner';
import {
  Connection, SUPERSEDED_MESSAGE, createViewState, runSession, type SessionDeps,
} from './app/session';
import { defaultBoard } from './boards';
import { isTargetDevice } from './hid/transport';
import { Link } from './hid/link';
import { MockDevice } from './mock';
import { loadSettings, saveSettings, type Settings } from './settings';
import { createBoardView } from './ui/board';
import { detectOs, resolveOs } from './ui/os-label';
import { setupPip } from './ui/pip';
import { createSettingsPanel } from './ui/settings-panel';
import { createStatusUi, helpReason } from './ui/status';
import { setupWindowSize } from './ui/window-size';

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
const mockMode = params.get('mock') === '1';
const board = defaultBoard;

function safeStorage(): Storage | null {
  try { return localStorage; } catch { return null; }
}
const storage = safeStorage();

let settings: Settings = loadSettings(storage);
const detectedOs = detectOs(navigator);
const state = createViewState();
const status = createStatusUi(
  `解錠が必要です。青く点滅しているキー（${board.name} の A と S）を同時に長押ししてください。`,
);
const view = createBoardView(byId('viewHome'), board);

let renderQueued = false;
function scheduleRender(): void {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    view.render(state, {
      os: resolveOs(settings.osLabels, detectedOs),
      swapCtrlCmd: settings.swapCtrlCmdOnMac,
      symbolLayout: settings.symbolLayout,
      kanaLegends: settings.kanaLegends,
      tapHoldMs: settings.tapHoldMs,
    });
  });
}

const panel = createSettingsPanel(byId('settingsPanel'), {
  detectedOs,
  get: () => settings,
  set: (next) => {
    settings = next;
    saveSettings(storage, settings);
    scheduleRender();
  },
});
const settingsBtn = byId<HTMLButtonElement>('btnSettings');
function togglePanel(open?: boolean): void {
  panel.toggle(open);
  settingsBtn.setAttribute('aria-expanded', String(!byId('settingsPanel').hidden));
}
settingsBtn.addEventListener('click', () => togglePanel());
if (params.get('settings') === '1') togglePanel(true);

setupPip(byId('btnPip'), byId('pipNote'), view.el, byId('viewHome'), scheduleRender);
setupWindowSize(() => settings, (windowSize) => {
  settings = { ...settings, windowSize };
  saveSettings(storage, settings);
  panel.sync();
});

const deps: SessionDeps = {
  board,
  state,
  ui: { setStatus: status.setStatus, showUnlock: status.showUnlock, changed: scheduleRender },
  getSettings: () => settings,
};

async function runMock(): Promise<void> {
  const dev = new MockDevice({ unlockPolls: 8 });
  const link = new Link(dev);
  byId<HTMLButtonElement>('btnConnect').disabled = true;
  byId('mockHint').hidden = false;
  for (const [key, el] of view.keyEls) {
    el.addEventListener('pointerdown', () => dev.pressed.add(key));
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => dev.pressed.delete(key));
  }
  try {
    await runSession(link, () => true, deps);
  } catch (e) {
    status.setStatus('模擬デバイスのエラー: ' + (e as Error).message, true);
  }
}

if (mockMode) {
  void runMock();
} else if (!('hid' in navigator)) {
  byId<HTMLButtonElement>('btnConnect').disabled = true;
  status.showHelp(helpReason(false, window.isSecureContext));
  status.setStatus('接続できません', true);
} else {
  let conn: Connection;
  const owner = new WindowOwner(storage, window, () => conn.abort(SUPERSEDED_MESSAGE));
  conn = new Connection(deps, owner);
  const start = (): void => { void conn.start(); };
  byId('btnConnect').addEventListener('click', async () => {
    try {
      await navigator.hid.requestDevice({ filters: board.hidFilters });
      start();
    } catch (e) {
      status.setStatus('接続を開始できませんでした: ' + (e as Error).message, true);
    }
  });
  navigator.hid.addEventListener('disconnect', (e) => {
    if (isTargetDevice(e.device, board)) conn.abort('切断されました');
  });
  navigator.hid.addEventListener('connect', (e) => {
    if (isTargetDevice(e.device, board) && !owner.superseded) start();
  });
  void navigator.hid.getDevices().then((ds) => {
    if (ds.some((d) => isTargetDevice(d, board))) start();
    else status.setStatus(`「接続」を押して ${board.name} を選んでください`);
  });
}
scheduleRender();
