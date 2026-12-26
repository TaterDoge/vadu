import { colorScheme, mount, Text, token, View } from 'nsh';
import { Window } from 'nsh/desktop';

import { Button } from '@/components/ui/button';
import {
  buttonCorner,
  controlFace,
  currentTheme,
  feedback,
  parseCssColorToRgba,
  resolveSurface,
  shape,
} from '@/lib/ui/theme';

import { iconColors } from '../../src/components/KubaiIcon/glyph';
import { accentPalettes } from '../../src/feature/settings/appearance/palette';
import {
  themePreferences,
  themes,
} from '../../src/feature/settings/appearance/theme';
import { SettingsWindow } from '../../src/windows/settings/SettingsWindow';
import { openTranslateWindow } from '../../src/windows/translate/open';
import { setupSettingsFixture } from './setup';

function ThemeFixture() {
  setupSettingsFixture();
  // 强调色是应用自己的调色板，风格自身的主色则取自所选主题。
  const scheme = () => (colorScheme() === 'dark' ? 'dark' : 'light');
  // 调色板存的是 CSS 值，和主题 token 一样换算成实际颜色后再比较。
  const palette = () => accentPalettes[scheme()];
  const color = (value: string) => {
    const [r, g, b, a] = parseCssColorToRgba(value, 1);
    const hex = (channel: number) =>
      Math.round(channel * 255)
        .toString(16)
        .padStart(2, '0');
    return `#${hex(r)}${hex(g)}${hex(b)}${hex(a)}`;
  };
  const disabledIcon = (name: 'copy' | 'circle-x') => {
    const palette = iconColors({ name, disabled: true }, scheme() === 'dark');
    return {
      primary: color(palette.primary),
      secondary: color(palette.secondary),
    };
  };
  return (
    <View class="flex-1">
      <SettingsWindow />
      <View class="flex-row gap-2">
        <Button testID="open-translate" onPress={openTranslateWindow}>
          打开翻译窗口
        </Button>
        <Button
          testID="close-translate"
          onPress={() => Window.get('translate')?.close()}
        >
          关闭翻译窗口
        </Button>
      </View>
      <Text class="h-4 text-xs">
        {'主题状态 ' +
          JSON.stringify({
            ...themePreferences(),
            scheme: colorScheme(),
            theme: currentTheme(),
            disabledIcon: disabledIcon('copy'),
            disabledClear: disabledIcon('circle-x'),
            disabledInk: color(feedback.disabled.ink),
            background: token('background'),
            buttonCorner: buttonCorner('md'),
            modalRadius: shape.modal,
            glassOverlay:
              resolveSurface({ layer: 'toast' }).materialMode !== 'opaque',
            primary: token('primary'),
            primaryInk: token('primary-ink'),
            chartPrimary: token('chart-1'),
            primaryForeground: token('primary-foreground'),
            accentSurface: controlFace('primary').style.backgroundColor,
            border: token('border'),
            ring: token('ring'),
            focus: feedback.focusRing(),
            neutral: color(
              themes[themePreferences().style].theme.cssVars[scheme()].primary,
            ),
            blue: color(palette().blue),
            emerald: color(palette().emerald),
            amber: color(palette().amber),
            rose: color(palette().rose),
            violet: color(palette().violet),
          })}
      </Text>
    </View>
  );
}

mount(ThemeFixture);
