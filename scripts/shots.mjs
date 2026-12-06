import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';

const OUT = 'docs/images';
const PORT = 5199;
const DEBUG_PORT = 9335;
const SIZE = { width: 872, height: 400 };
const THEMES = ['black', 'silver', 'orange', 'white', 'red', 'purple'];

const CHROME = process.env.CHROME ?? [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((p) => existsSync(p));
if (!CHROME) throw new Error('Chrome が見つかりません。環境変数 CHROME に実行ファイルの場所を指定してください。');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await build({ logLevel: 'warn' });
const server = await preview({ logLevel: 'warn', preview: { port: PORT, strictPort: true } });
const profile = mkdtempSync(join(tmpdir(), 'clv-shots-'));
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore' });

try {
  await sleep(2500);
  const targets = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json();
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result ?? m.error); pending.delete(m.id); }
  };
  const send = (method, params = {}) => new Promise((r) => {
    const i = ++id;
    pending.set(i, r);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const evaluate = async (expression) =>
    (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value;

  await send('Emulation.setDeviceMetricsOverride', { ...SIZE, deviceScaleFactor: 2, mobile: false });

  async function capture(query, wait, after) {
    await send('Page.navigate', { url: `http://localhost:${PORT}/${query}` });
    await sleep(wait);
    await evaluate(`document.querySelector('.mockhint')?.remove()`);
    if (after) {
      const result = await after();
      if (result !== 'ok') throw new Error(`${query}: ${result}`);
      await sleep(700);
    }
    return (await send('Page.captureScreenshot', { format: 'png' })).data;
  }
  const save = (name, base64) => {
    writeFileSync(join(OUT, `${name}.png`), Buffer.from(base64, 'base64'));
    console.log(`${OUT}/${name}.png`);
  };
  const press = (label) => evaluate(`(() => {
    const k = [...document.querySelectorAll('.k')].find((e) => e.textContent.trim().startsWith(${JSON.stringify(label)}));
    if (!k) return 'キーが見つかりません: ${label}';
    k.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    return 'ok';
  })()`);
  const clickRow = (index) => evaluate(`(() => {
    const r = document.querySelectorAll('.list-row.placed')[${index}];
    if (!r) return '一覧の行が見つかりません';
    r.click();
    return 'ok';
  })()`);

  // The mock device answers list reads slowly on purpose, so the list tabs need a long wait.
  const BOARD_WAIT = 4500;
  const LIST_WAIT = 14000;

  save('layout', await capture('?mock=1', BOARD_WAIT, () => press('F')));
  save('layer1', await capture('?mock=1', BOARD_WAIT, () => press('L1')));
  save('tapdance', await capture('?mock=1&tab=tapdance', LIST_WAIT));
  save('combos', await capture('?mock=1&tab=combo', LIST_WAIT));
  save('locate', await capture('?mock=1&tab=combo', LIST_WAIT, () => clickRow(1)));
  save('macros', await capture('?mock=1&tab=macro', LIST_WAIT));
  save('settings', await capture('?mock=1&settings=1', BOARD_WAIT));

  const themeShots = [];
  for (const t of THEMES) themeShots.push(await capture(`?mock=1&theme=${t}`, BOARD_WAIT));
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(300);
  const sheet = await evaluate(`(async () => {
    const shots = ${JSON.stringify(themeShots)};
    const cols = 3, w = 584, h = 270;
    const c = document.createElement('canvas');
    c.width = cols * w;
    c.height = Math.ceil(shots.length / cols) * h;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    for (let i = 0; i < shots.length; i++) {
      const img = new Image();
      img.src = 'data:image/png;base64,' + shots[i];
      await img.decode();
      g.drawImage(img, (i % cols) * w, Math.floor(i / cols) * h, w, h);
    }
    return c.toDataURL('image/png').split(',')[1];
  })()`);
  save('themes', sheet);

  ws.close();
} finally {
  chrome.kill();
  await new Promise((r) => server.httpServer.close(r));
  await sleep(500);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
