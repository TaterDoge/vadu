import { View } from 'nsh';

import { alpha, type Mode } from '@/lib/ui/theme';

import type { AppearanceSettings } from '../../../../feature/settings/appearance/config';
import {
  accentSwatch,
  themePreferences,
  themes,
} from '../../../../feature/settings/appearance/theme';

const swatches = ['background', 'card', 'primary', 'accent', 'ring'] as const;

export function ThemePreview(props: { preset: AppearanceSettings['style'] }) {
  return (
    <View
      accessibilityElementsHidden
      class="flex-row"
      style={{ pointerEvents: 'none' }}
    >
      <ThemeSample preset={props.preset} scheme="light" />
      <ThemeSample preset={props.preset} scheme="dark" />
    </View>
  );
}

function ThemeSample(props: {
  preset: AppearanceSettings['style'];
  scheme: Mode;
}) {
  const theme = themes[props.preset];
  const palette = theme.theme.cssVars[props.scheme];
  const radius = theme.spec.tokens.radius;
  const control = { borderRadius: radius.control, borderCurve: radius.curve };
  const primary = () =>
    accentSwatch(themePreferences().accent, props.preset, props.scheme);
  const id = `style-${props.preset}-${props.scheme}`;

  return (
    <View
      testID={id}
      class="min-w-0 flex-1 gap-2.5 px-2.5 py-3"
      style={{ backgroundColor: palette.background }}
    >
      <View
        class="flex-row gap-1.5 border p-1.5"
        style={{
          backgroundColor: palette.card,
          borderColor: palette.border,
          borderRadius: radius.container,
          borderCurve: radius.curve,
        }}
      >
        <View
          testID={`${id}-primary`}
          class="h-6 flex-1"
          style={{ ...control, backgroundColor: primary() }}
        />
        <View
          class="h-6 w-6"
          style={{ ...control, backgroundColor: palette.accent }}
        />
      </View>
      <View class="flex-row items-center gap-1">
        {swatches.map((key) => (
          <View
            class="aspect-square w-3 shrink rounded-full border"
            style={{
              backgroundColor: key === 'primary' ? primary() : palette[key],
              borderColor: alpha(palette.foreground, 0.2),
            }}
          />
        ))}
      </View>
    </View>
  );
}
