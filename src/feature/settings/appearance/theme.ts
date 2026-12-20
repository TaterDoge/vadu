import { computed, effect, setColorScheme } from 'nsh';

import { Scrollbar } from '@/components/ui/scrollbar';
import { presetTheme } from '@/lib/ui/preset';
import { type AppTheme, defineTheme } from '@/lib/ui/schema';
import { isDark, selectTheme } from '@/lib/ui/theme';
import apple from '@/themes/apple';
import material from '@/themes/material';
import shadcn from '@/themes/shadcn';
import winui from '@/themes/winui';

import { currentSettings } from '../store';
import { type AppearanceSettings, defaultAppearance } from './config';
import { accentPalettes, amberForeground } from './palette';

/** 所选风格的主题；导出给测试读取风格自身的主色。 */
export const themes = {
  'nsh-gallery': presetTheme,
  shadcn,
  apple,
  material,
  winui,
} satisfies Record<AppearanceSettings['style'], AppTheme>;

type CustomAccent = Exclude<AppearanceSettings['accent'], 'neutral'>;

export const themePreferences = () =>
  currentSettings()?.appearance ?? defaultAppearance;

/** 主题色列表上的色样：默认色显示所选风格自己的主色，其余显示对应的强调色。 */
export function accentSwatch(
  accent: AppearanceSettings['accent'],
  style: AppearanceSettings['style'],
): string {
  if (accent === 'neutral') {
    return themes[style].theme.cssVars[isDark() ? 'dark' : 'light'].primary;
  }
  return accentPalettes[isDark() ? 'dark' : 'light'][accent];
}

export function setupTheme() {
  const preferences = computed(themePreferences, {
    equals: (a, b) =>
      a.mode === b.mode && a.accent === b.accent && a.style === b.style,
  });
  effect(() => applyTheme(preferences()));
}

function accentPalette(accent: CustomAccent, scheme: 'light' | 'dark') {
  const palette = accentPalettes[scheme];
  return {
    primary: palette[accent],
    'primary-ink': palette[accent],
    'primary-foreground':
      accent === 'amber' ? amberForeground : palette.foreground,
  };
}

function applyTheme({ style, accent, mode }: AppearanceSettings) {
  const preset = themes[style];
  const selected = defineTheme({
    id: preset.id,
    label: preset.label,
    extends: preset.spec,
    // 默认色与色样一致，保留风格自己的主色，不随系统强调色变化。
    accent: 'theme',
    tokens:
      accent === 'neutral'
        ? undefined
        : {
            light: accentPalette(accent, 'light'),
            dark: accentPalette(accent, 'dark'),
          },
  });
  selectTheme(selected);
  setColorScheme(mode);
}

Scrollbar.setTheme();
