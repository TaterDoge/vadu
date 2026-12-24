import { computed, split, Text, type TextProps, type TextStyle } from 'nsh';

import { joinClass, lookClasses } from '@/lib/ui/look';
import {
  CAPSULE_RADIUS,
  colors,
  control,
  font,
  rounded,
  type Tone,
  toneColor,
  toneTint,
} from '@/lib/ui/theme';

const sizes = {
  sm: { role: 'detail', paddingHorizontal: 8, paddingVertical: 2 },
  md: { role: 'body', paddingHorizontal: 11, paddingVertical: 4 },
  lg: { role: 'label', paddingHorizontal: 12, paddingVertical: 6 },
} as const;

export type TagSize = keyof typeof sizes;

export type TagProps = TextProps & {
  /** 默认使用中性配色。 */
  tone?: Tone;
  /** 默认 md。 */
  size?: TagSize;
  /** 默认跟随主题，传入点数设置圆角，0 为直角，full 为胶囊形。 */
  radius?: number | 'full';
};

export function Tag(props: TagProps) {
  const [, rest] = split(props, [
    'tone',
    'size',
    'radius',
    'class',
    'style',
    'children',
  ]);
  const look = computed(() => {
    const tone = props.tone ?? 'neutral';
    const { role, ...padding } = sizes[props.size ?? 'md'];
    const radius =
      props.radius === 'full'
        ? CAPSULE_RADIUS
        : (props.radius ?? control('badge').corner);
    return lookClasses<TextStyle>({
      ...rounded(radius),
      ...padding,
      backgroundColor: toneTint(tone),
      color: tone === 'neutral' ? colors.foreground : toneColor(tone),
      fontSize: font.size(role),
      fontWeight: font.weight('label'),
      lineHeight: font.lineHeight(role),
      numberOfLines: 1,
      width: 'fit-content',
      flexShrink: 0,
    });
  });
  return (
    <Text
      {...rest}
      class={joinClass(look().class, props.class)}
      style={[look().rest, props.style]}
    >
      {props.children}
    </Text>
  );
}
