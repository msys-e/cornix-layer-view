export interface StatusUi {
  setStatus(msg: string, isErr?: boolean): void;
  showUnlock(on: boolean, pct?: number, text?: string): void;
  showHelp(reason: string): void;
}

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

export function helpReason(hasHid: boolean, secure: boolean): string {
  if (hasHid) return '';
  return secure
    ? 'このブラウザは WebHID に対応していません。'
    : 'このページでは WebHID が使えません（https または localhost で開く必要があります）。';
}

export function createStatusUi(unlockMessage: string): StatusUi {
  const statusEl = byId('status');
  const box = byId('unlockBox');
  const prog = byId<HTMLProgressElement>('prog');
  const progText = byId('progText');
  const help = byId('help');
  byId('unlockMsg').textContent = unlockMessage;
  return {
    setStatus(msg, isErr) {
      statusEl.textContent = msg;
      statusEl.className = isErr ? 'err' : '';
    },
    showUnlock(on, pct, text) {
      box.hidden = !on;
      prog.value = pct || 0;
      progText.textContent = text || '';
    },
    showHelp(reason) {
      help.hidden = false;
      help.replaceChildren();
      const p = document.createElement('div');
      p.textContent = reason + ' Chrome か Edge で開いてください。';
      help.append(p);
    },
  };
}
