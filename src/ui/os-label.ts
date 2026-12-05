import type { OsKind } from '../keymap/keycodes';
import type { OsLabelsSetting } from '../settings';

export function detectOs(nav: { platform?: string; userAgent?: string }): OsKind {
  return /Mac|iPhone|iPad/.test(nav.platform || nav.userAgent || '') ? 'mac' : 'win';
}

export function resolveOs(pref: OsLabelsSetting, detected: OsKind): OsKind {
  return pref === 'auto' ? detected : pref;
}

const OS_NAME: Record<OsKind, string> = { win: 'Windows', mac: 'Mac' };

export function osLabelOptions(detected: OsKind): { value: OsLabelsSetting; label: string }[] {
  return [
    { value: 'auto', label: `自動（${OS_NAME[detected]}）` },
    { value: 'win', label: OS_NAME.win },
    { value: 'mac', label: OS_NAME.mac },
  ];
}
