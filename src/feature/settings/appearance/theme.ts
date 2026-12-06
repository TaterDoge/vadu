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

const themes = {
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
  const palette = baseTheme.cssVars[scheme];
  return {
    brand: 'var(--primary)',
    primary: palette[`accent-${accent}`],
    'primary-foreground':
      accent === 'amber'
        ? baseTheme.cssVars.theme['accent-amber-foreground']
        : palette['accent-color-foreground'],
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
  const presetVars = preset.theme.cssVars;
  selectTheme({
    ...selected,
    theme: {
      ...selected.theme,
      // 补回应用自定义 token。默认色的色样始终显示预设主色。
      cssVars: {
        theme: { ...baseVars.theme, ...selectedVars.theme },
        light: {
          ...baseVars.light,
          ...selectedVars.light,
          'accent-neutral': presetVars.light.primary,
        },
        dark: {
          ...baseVars.dark,
          ...selectedVars.dark,
          'accent-neutral': presetVars.dark.primary,
        },
      },
    },
  });
  setColorScheme(mode);
}

Scrollbar.setTheme();
