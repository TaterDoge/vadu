import { token } from 'nsh';

import { isDark } from '@/lib/ui/theme';

import type { AppearanceSettings } from './config';

/** 强调色覆盖主色时的调色板：深浅各一套，默认色沿用所选风格自己的主色。 */
export const accentPalettes = {
  light: {
    blue: 'oklch(0.546 0.245 262.881)',
    emerald: 'oklch(0.596 0.145 163.225)',
    amber: 'oklch(0.666 0.179 58.318)',
    rose: 'oklch(0.586 0.253 17.585)',
    violet: 'oklch(0.541 0.281 293.009)',
    foreground: 'oklch(0.985 0 0)',
  },
  dark: {
    blue: 'oklch(0.623 0.214 259.815)',
    emerald: 'oklch(0.696 0.17 162.48)',
    amber: 'oklch(0.769 0.188 70.08)',
    rose: 'oklch(0.702 0.194 13.428)',
    violet: 'oklch(0.702 0.183 293.541)',
    foreground: 'oklch(0.145 0 0)',
  },
} as const;

/** 琥珀色在两种显示模式下都够浅，前景固定用深色。 */
export const amberForeground = 'oklch(0.145 0 0)';

/** 主题色列表上的色样：默认色显示所选风格的主色，其余显示对应的强调色。 */
export function accentSwatch(accent: AppearanceSettings['accent']): string {
  if (accent === 'neutral') return token('primary');
  return accentPalettes[isDark() ? 'dark' : 'light'][accent];
}
