import { computed, effect, setColorScheme, untracked } from 'nsh';

import { Scrollbar } from '@/components/ui/scrollbar';
import {
  type AppTheme,
  defineTheme,
  isDark,
  type Mode,
  selectTheme,
} from '@/lib/ui/theme';
import apple from '@/themes/apple';
import shadcn from '@/themes/shadcn';
import winui from '@/themes/winui';

import { currentSettings } from '../store';
import { type AppearanceSettings, defaultAppearance } from './config';
import { accentPalettes, amberForeground } from './palette';

/** 各风格的原始色板与形状，预览时无需切换全局主题。 */
export const themes = {
  shadcn,
  apple,
  winui,
} satisfies Record<AppearanceSettings['style'], AppTheme>;

type CustomAccent = Exclude<AppearanceSettings['accent'], 'neutral'>;

export const themePreferences = () =>
  currentSettings()?.appearance ?? defaultAppearance;

/** 主题色选项跟随当前模式，风格预览分别指定浅色和深色。 */
export function accentSwatch(
  accent: AppearanceSettings['accent'],
  style: AppearanceSettings['style'],
  scheme: Mode = isDark() ? 'dark' : 'light',
): string {
  return accent === 'neutral'
    ? themes[style].theme.cssVars[scheme].primary
    : accentPalettes[scheme][accent];
}

export function setupTheme() {
  // 深浅模式由宿主切换，不需要重编译已包含两套色板的主题。
  const style = computed(() => themePreferences().style);
  const accent = computed(() => themePreferences().accent);
  const mode = computed(() => themePreferences().mode);
  effect(() => {
    const selected = buildTheme(style(), accent());
    // 主题运行时自行跟踪系统强调色，这里只订阅保存的外观偏好。
    untracked(() => selectTheme(selected));
  });
  effect(() => {
    const scheme = mode();
    untracked(() => setColorScheme(scheme));
  });
}

function accentPalette(accent: CustomAccent, scheme: Mode) {
  const palette = accentPalettes[scheme];
  return {
    primary: palette[accent],
    'primary-ink': palette[accent],
    'primary-foreground':
      accent === 'amber' ? amberForeground : palette.foreground,
    'chart-1': palette[accent],
  };
}

function buildTheme(
  style: AppearanceSettings['style'],
  accent: AppearanceSettings['accent'],
) {
  const preset = themes[style];
  return defineTheme({
    id: preset.id,
    label: preset.label,
    extends: preset.spec,
    // 默认色与色样一致，保留风格自己的主色，不随系统强调色变化。
    accent: 'theme',
    tokens: {
      light: accent === 'neutral' ? undefined : accentPalette(accent, 'light'),
      dark: accent === 'neutral' ? undefined : accentPalette(accent, 'dark'),
    },
  });
}

Scrollbar.setTheme();
