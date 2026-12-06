import { describe, expect, it } from 'vitest';
import { unlockPercent } from '../src/app/session';
import { defaultSettings } from '../src/settings';
import { keySizeClass, layerName } from '../src/ui/board';
import { glyphOffsetEm } from '../src/ui/glyph';
import { boardOpacity, helpLines, noticeFor, statusFor, unlockTitle } from '../src/ui/notice';
import { TABS, isTabId } from '../src/ui/tabs';
import { themeFromParam } from '../src/ui/theme';
import { detectOs, osLabelOptions, resolveOs } from '../src/ui/os-label';
import { importFromText, patchSettings } from '../src/ui/settings-panel';
import { isAppMode } from '../src/ui/window-size';

describe('os-label', () => {
  it('OS の判定', () => {
    expect(detectOs({ platform: 'MacIntel' })).toBe('mac');
    expect(detectOs({ platform: 'Win32' })).toBe('win');
    expect(detectOs({ userAgent: 'Mozilla (Macintosh; Intel Mac OS X)' })).toBe('mac');
    expect(detectOs({})).toBe('win');
  });
  it('自動のとき判定結果を併記する', () => {
    expect(osLabelOptions('win')).toEqual([
      { value: 'auto', label: '自動（Windows）' },
      { value: 'win', label: 'Windows' },
      { value: 'mac', label: 'Mac' },
    ]);
    expect(osLabelOptions('mac')[0].label).toBe('自動（Mac）');
  });
  it('設定から実際の OS を決める', () => {
    expect(resolveOs('auto', 'mac')).toBe('mac');
    expect(resolveOs('win', 'mac')).toBe('win');
    expect(resolveOs('mac', 'win')).toBe('mac');
  });
});

describe('settings panel logic', () => {
  it('patch は範囲内に丸め、他の項目を保つ', () => {
    const s = patchSettings(defaultSettings(), { tapHoldMs: 99999, windowSize: { w: 1000 } });
    expect(s.tapHoldMs).toBe(1000);
    expect(s.windowSize).toEqual({ w: 1000, h: 400 });
    expect(s.symbolLayout).toBe('jis');
  });
  it('数値が空(NaN)なら元の値に戻る', () => {
    const s = patchSettings(defaultSettings(), { tapHoldMs: NaN });
    expect(s.tapHoldMs).toBe(250);
  });
  it('読み込み: 正常', () => {
    const r = importFromText('{"symbolLayout":"us","swapCtrlCmdOnMac":true}');
    expect(r.ok && r.settings.symbolLayout).toBe('us');
    expect(r.ok && r.settings.swapCtrlCmdOnMac).toBe(true);
  });
  it('読み込み: 壊れた JSON と配列はエラー', () => {
    expect(importFromText('{oops').ok).toBe(false);
    expect(importFromText('[]').ok).toBe(false);
    expect(importFromText('null').ok).toBe(false);
  });
});

describe('表示ロジック', () => {
  it('レイヤー名', () => {
    expect(layerName(0)).toBe('L0');
    expect(layerName(4)).toBe('L4');
  });
  it('解錠の進み具合', () => {
    expect(unlockPercent(0, 0)).toBe(0);
    expect(unlockPercent(5, 10)).toBe(50);
    expect(unlockPercent(0, 10)).toBe(100);
  });
  it('?app の判定', () => {
    expect(isAppMode('?app=1')).toBe(true);
    expect(isAppMode('?mock=1')).toBe(false);
  });
});

describe('状態と知らせのカード', () => {
  const o = { unlockNames: ['A', 'S'], secure: true };
  it('接続中と読み込み中はカードを出さない', () => {
    expect(noticeFor('connected', o)).toBeNull();
    expect(noticeFor('loading', o)).toBeNull();
  });
  it('つながる前', () => {
    const n = noticeFor('idle', o)!;
    expect(n.title).toBe('キーボードに接続します');
    expect(n.lines).toEqual(['ボタンを押すと、機器の一覧が出ます。', '一覧から Cornix を選んでください。']);
    expect(n.button).toBe('接続する');
  });
  it('解錠中は本体から読んだキー名で組み立てる', () => {
    expect(noticeFor('unlock', o)!.title).toBe('A と S を押し続けてください');
    expect(unlockTitle(['Q', 'W'])).toBe('Q と W を押し続けてください');
    expect(unlockTitle([])).toBe('光っているキーを押し続けてください');
    expect(noticeFor('unlock', o)!.progress).toBe(true);
  });
  it('つなぎ直し・引き継ぎ・未対応・エラー', () => {
    expect(noticeFor('reconnecting', o)!.title).toBe('接続が切れました');
    const s = noticeFor('stopped', o)!;
    expect(s.title).toBe('別の窓で表示中です');
    expect(s.button).toBe('この窓で使う');
    expect(noticeFor('unsupported', o)!.lines[1]).toBe('Chrome か Edge で開いてください。');
    expect(helpLines(false)[1]).toContain('https');
    expect(noticeFor('error', { ...o, detail: 'x' })!.lines).toEqual(['x']);
  });
  it('配置図の薄さ', () => {
    expect(boardOpacity('connected')).toBe(1);
    expect(boardOpacity('idle')).toBe(0.55);
    expect(boardOpacity('reconnecting')).toBe(0.3);
  });
  it('上の行の状態表示', () => {
    expect(statusFor('connected', undefined)).toEqual({ text: 'Connected', tone: 'ok' });
    expect(statusFor('idle').text).toBe('Disconnected');
    expect(statusFor('stopped').tone).toBe('quiet');
    expect(statusFor('unsupported').text).toBe('Unsupported');
    expect(statusFor('unlock')).toEqual({ text: 'Unlocking', tone: 'warn' });
    expect(statusFor('reconnecting').text).toBe('Reconnecting');
    expect(statusFor('loading', '40%').text).toBe('Loading 40%');
  });
});

describe('タブと配色と字形', () => {
  it('タブは4つで、配置が先頭', () => {
    expect(TABS.map((t) => t.label)).toEqual(['Layout', 'Tap Dance', 'Combos', 'Macros']);
    expect(isTabId('combo')).toBe(true);
    expect(isTabId('nope')).toBe(false);
    expect(isTabId(null)).toBe(false);
  });
  it('配色の URL 指定', () => {
    expect(themeFromParam('orange')).toBe('orange');
    expect(themeFromParam('pink')).toBeNull();
    expect(themeFromParam(null)).toBeNull();
  });
  it('キーの文字サイズ区分と記号の補正', () => {
    expect(keySizeClass('A')).toBe('');
    expect(keySizeClass('Esc')).toBe(' sm');
    expect(keySizeClass('Space')).toBe(' xs');
    expect(glyphOffsetEm(',')).toBeLessThan(0);
    expect(glyphOffsetEm('A')).toBe(0);
  });
});
