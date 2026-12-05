import type { IconButton } from './header';

interface PipApi {
  requestWindow(o: { width: number; height: number }): Promise<Window>;
}

export const pipSupported = (): boolean => 'documentPictureInPicture' in window;

export function pipNoteText(secure: boolean): string {
  return secure
    ? '小窓機能（Document Picture-in-Picture）に非対応のブラウザです。Chrome / Edge 116 以降が必要です。'
    : '小窓機能はこのページでは使えません（https または localhost で開いてください）。';
}

export const PIP_TIP = '常に手前に出る小窓で表示する';
export const PIP_CLOSE_TIP = '小窓を閉じる';

export function setupPip(btn: IconButton, stage: HTMLElement, home: HTMLElement,
  onChange: () => void, onDoc: (doc: Document | null) => void): void {
  if (!pipSupported()) {
    btn.setDisabled(true);
    btn.tip.setText(pipNoteText(window.isSecureContext));
    return;
  }
  let pipWin: Window | null = null;
  btn.el.addEventListener('click', async () => {
    if (pipWin) { pipWin.close(); return; }
    try {
      const api = (window as unknown as { documentPictureInPicture: PipApi }).documentPictureInPicture;
      const w = await api.requestWindow({ width: 568, height: 232 });
      pipWin = w;
      for (const l of document.querySelectorAll('link[rel="stylesheet"]')) w.document.head.append(l.cloneNode(true));
      onDoc(w.document);
      w.document.body.classList.add('pip-body');
      stage.classList.add('pip');
      w.document.body.append(stage);
      btn.el.setAttribute('aria-pressed', 'true');
      btn.tip.setText(PIP_CLOSE_TIP);
      w.addEventListener('pagehide', () => {
        stage.classList.remove('pip');
        home.append(stage);
        pipWin = null;
        onDoc(null);
        btn.el.setAttribute('aria-pressed', 'false');
        btn.tip.setText(PIP_TIP);
        onChange();
      });
    } catch (e) {
      btn.tip.setText('小窓を開けませんでした: ' + (e as Error).message);
    }
  });
}
