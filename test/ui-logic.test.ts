import { describe, expect, it } from 'vitest';
import { unlockPercent } from '../src/app/session';
import { defaultSettings } from '../src/settings';
import { layerBadgeText } from '../src/ui/board';
import { detectOs, osLabelOptions, resolveOs } from '../src/ui/os-label';
import { importFromText, patchSettings } from '../src/ui/settings-panel';
import { helpReason } from '../src/ui/status';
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
    expect(s.windowSize).toEqual({ w: 1000, h: 495 });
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
  it('バッジの文言', () => {
    expect(layerBadgeText(0, 10, null)).toBe('L0  /  全10レイヤー');
    expect(layerBadgeText(2, 10, 'kana')).toBe('L2  /  全10レイヤー  /  かな');
    expect(layerBadgeText(0, 10, 'eisu')).toContain('英数');
    expect(layerBadgeText(0, null, null)).toBe('キーマップ未取得');
  });
  it('解錠の進み具合', () => {
    expect(unlockPercent(0, 0)).toBe(0);
    expect(unlockPercent(5, 10)).toBe(50);
    expect(unlockPercent(0, 10)).toBe(100);
  });
  it('WebHID が使えない理由', () => {
    expect(helpReason(true, true)).toBe('');
    expect(helpReason(false, true)).toContain('対応していません');
    expect(helpReason(false, false)).toContain('https');
  });
  it('?app の判定', () => {
    expect(isAppMode('?app=1')).toBe(true);
    expect(isAppMode('?mock=1')).toBe(false);
  });
});
