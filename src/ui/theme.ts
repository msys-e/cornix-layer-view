import { THEME_IDS, type ThemeId } from '../settings';

export const THEME_LABELS: Record<ThemeId, string> = {
  black: 'ブラック', silver: 'シルバー', orange: 'オレンジ', white: 'ホワイト', red: 'レッド', purple: 'パープル',
};

export function themeFromParam(value: string | null): ThemeId | null {
  return (THEME_IDS as readonly string[]).includes(value ?? '') ? (value as ThemeId) : null;
}

export function applyTheme(theme: ThemeId, docs: readonly Document[]): void {
  for (const d of docs) d.documentElement.dataset.theme = theme;
}
