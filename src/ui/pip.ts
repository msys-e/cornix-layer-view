interface PipApi {
  requestWindow(o: { width: number; height: number }): Promise<Window>;
}

export const pipSupported = (): boolean => 'documentPictureInPicture' in window;

export function pipNoteText(secure: boolean): string {
  return secure
    ? '小窓機能（Document Picture-in-Picture）に非対応のブラウザです。Chrome / Edge 116 以降が必要です。'
    : '小窓機能はこのページでは使えません（https または localhost で開いてください）。';
}

export function setupPip(btn: HTMLButtonElement, note: HTMLElement, stage: HTMLElement, home: HTMLElement,
  onChange: () => void): void {
  if (!pipSupported()) {
    btn.disabled = true;
    note.textContent = pipNoteText(window.isSecureContext);
    return;
  }
  let pipWin: Window | null = null;
  btn.addEventListener('click', async () => {
    if (pipWin) { pipWin.close(); return; }
    try {
      const api = (window as unknown as { documentPictureInPicture: PipApi }).documentPictureInPicture;
      const w = await api.requestWindow({ width: 840, height: 400 });
      pipWin = w;
      for (const l of document.querySelectorAll('link[rel="stylesheet"]')) w.document.head.append(l.cloneNode(true));
      w.document.body.append(stage);
      btn.textContent = '小窓を閉じる';
      w.addEventListener('pagehide', () => {
        home.append(stage);
        pipWin = null;
        btn.textContent = '最前面の小窓';
        onChange();
      });
    } catch (e) {
      note.textContent = '小窓を開けませんでした: ' + (e as Error).message;
    }
  });
}
