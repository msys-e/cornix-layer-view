import type { Phase } from '../app/phase';

export interface NoticeSpec {
  title: string;
  lines: string[];
  detail?: string;
  button?: string;
  progress?: boolean;
  top: number;
}

export interface NoticeInput {
  unlockNames: readonly string[];
  secure: boolean;
  detail?: string;
}

export function unlockTitle(names: readonly string[]): string {
  return names.length ? `${names.join(' と ')} を押し続けてください` : '光っているキーを押し続けてください';
}

export function helpLines(secure: boolean): string[] {
  return secure
    ? ['キーボードと通信する機能がありません。', 'Chrome か Edge で開いてください。']
    : ['このページでは通信機能が使えません。', 'https または localhost で開いてください。'];
}

export function noticeFor(phase: Phase, o: NoticeInput): NoticeSpec | null {
  switch (phase) {
    case 'idle':
      return {
        title: 'キーボードに接続します',
        lines: ['ボタンを押すと、機器の一覧が出ます。', '一覧から Cornix を選んでください。'],
        button: '接続する', top: 1.25,
      };
    case 'unlock':
      return {
        title: unlockTitle(o.unlockNames),
        lines: ['押下中のキーを読むための、キーボード側の確認です。', '数秒で終わります。'],
        progress: true, top: 3.32,
      };
    case 'reconnecting':
      return {
        title: '接続が切れました', lines: ['つなぎ直しています。そのままお待ちください。'],
        detail: o.detail, top: 1.71,
      };
    case 'stopped':
      return {
        title: '別の窓で表示中です',
        lines: ['同時に使える窓は1つです。', 'この窓で表示を続けるには、下のボタンを押します。'],
        button: 'この窓で使う', top: 1.25,
      };
    case 'unsupported':
      return { title: 'このブラウザでは使えません', lines: helpLines(o.secure), top: 1.39 };
    case 'error':
      return { title: 'エラーが発生しました', lines: o.detail ? [o.detail] : [], top: 1.39 };
    default:
      return null;
  }
}

export function boardOpacity(phase: Phase): number {
  switch (phase) {
    case 'idle': case 'loading': return 0.55;
    case 'reconnecting': case 'stopped': case 'unsupported': case 'error': return 0.3;
    default: return 1;
  }
}

export type StatusTone = 'ok' | 'quiet' | 'warn';

export function statusFor(phase: Phase, detail?: string): { text: string; tone: StatusTone } {
  switch (phase) {
    case 'connected': return { text: 'Connected', tone: 'ok' };
    case 'unlock': return { text: 'Unlocking', tone: 'warn' };
    case 'reconnecting': return { text: 'Reconnecting', tone: 'warn' };
    case 'loading': return { text: detail ? `Loading ${detail}` : 'Loading', tone: 'warn' };
    case 'stopped': case 'error': return { text: 'Paused', tone: 'quiet' };
    case 'unsupported': return { text: 'Unsupported', tone: 'quiet' };
    default: return { text: 'Disconnected', tone: 'quiet' };
  }
}

export function statusHint(phase: Phase): string {
  return phase === 'connected' ? '押すと切断します' : '押すと接続します';
}

export interface NoticeView {
  readonly el: HTMLElement;
  render(spec: NoticeSpec | null, pct: number): void;
}

export function createNoticeView(onButton: () => void): NoticeView {
  const el = document.createElement('div');
  el.className = 'notice';
  el.hidden = true;
  const title = document.createElement('span');
  title.className = 'notice-title';
  const lines = document.createElement('div');
  lines.className = 'notice-lines';
  const bar = document.createElement('div');
  bar.className = 'notice-bar';
  bar.setAttribute('role', 'img');
  const fill = document.createElement('div');
  bar.append(fill);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'notice-btn';
  btn.addEventListener('click', onButton);
  el.append(title, lines, bar, btn);
  let sig = '';
  return {
    el,
    render(spec, pct) {
      el.hidden = !spec;
      if (!spec) { sig = ''; return; }
      const next = JSON.stringify(spec);
      if (next !== sig) {
        sig = next;
        title.textContent = spec.title;
        lines.replaceChildren(...[...spec.lines, ...(spec.detail ? [spec.detail] : [])].map((t, i) => {
          const s = document.createElement('span');
          s.textContent = t;
          if (i >= spec.lines.length) s.className = 'notice-detail';
          return s;
        }));
        bar.hidden = !spec.progress;
        btn.hidden = !spec.button;
        btn.textContent = spec.button ?? '';
        el.style.setProperty('--top', String(spec.top));
      }
      if (spec.progress) {
        fill.style.setProperty('--pct', String(pct));
        bar.setAttribute('aria-label', `進み具合 ${pct}%`);
      }
    },
  };
}
