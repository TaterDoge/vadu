import { computed, effect, setColorScheme } from 'nsh';

import { Scrollbar } from '@/components/ui/scrollbar';
import { presetTheme } from '@/lib/ui/preset';
import { type AppTheme, defineTheme } from '@/lib/ui/schema';
import { selectTheme } from '@/lib/ui/theme';
import baseTheme from '@/theme.json';
import apple from '@/themes/apple';
import material from '@/themes/material';
import shadcn from '@/themes/shadcn';
import solidGlass from '@/themes/solid-glass';
import winui from '@/themes/winui';

import { currentSettings } from '../store';
import { type AppearanceSettings, defaultAppearance } from './config';
import { accentPalettes, amberForeground } from './palette';

/** 所选风格的主题；导出给测试读取风格自身的主色。 */
export const themes = {
  'nsh-gallery': presetTheme,
  shadcn,
  'solid-glass': solidGlass,
  apple,
  material,
  winui,
} satisfies Record<AppearanceSettings['style'], AppTheme>;

type CustomAccent = Exclude<AppearanceSettings['accent'], 'neutral'>;

export const themePreferences = () =>
  currentSettings()?.appearance ?? defaultAppearance;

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
    brand: 'var(--primary)',
    primary: palette[accent],
    'primary-foreground':
      accent === 'amber' ? amberForeground : palette.foreground,
  };
}

function applyTheme({ style, accent, mode }: AppearanceSettings) {
  const preset = themes[style];
  const selected =
    accent === 'neutral'
      ? preset
      : defineTheme({
          id: preset.id,
          label: preset.label,
          extends: preset.spec,
          tokens: {
            light: accentPalette(accent, 'light'),
            dark: accentPalette(accent, 'dark'),
          },
        });
  const baseVars = baseTheme.cssVars;
  const selectedVars = selected.theme.cssVars;
  selectTheme({
    ...selected,
    theme: {
      ...selected.theme,
      // 补回构建时主题的共用 token；品牌色跟随主色，切换强调色时一起变。
      cssVars: {
        theme: { ...baseVars.theme, ...selectedVars.theme },
        light: {
          ...baseVars.light,
          ...selectedVars.light,
          brand: 'var(--primary)',
        },
        dark: {
          ...baseVars.dark,
          ...selectedVars.dark,
          brand: 'var(--primary)',
        },
      },
    },
  });
  setColorScheme(mode);
}

Scrollbar.setTheme();
