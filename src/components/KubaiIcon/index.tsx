import {
  cleanup,
  effect,
  inputModality,
  reduceMotion,
  signal,
  split,
  Text,
  untracked,
  View,
} from 'nsh';

import {
  buttonLabel,
  IconButton,
  type IconButtonProps,
} from '@/components/ui/button';
import { Toggle, type ToggleProps } from '@/components/ui/toggle';
import { controlHeight, feedback, font, motion } from '@/lib/ui/theme';

import { Glyph, type KubaiIconProps } from './glyph';

export type { KubaiIconName } from './constants';
export type { KubaiIconProps } from './glyph';

/** 在整个控件上监听，鼠标点击后留下的焦点不应阻止移出复位。 */
function interaction() {
  const hovered = signal(false);
  const focused = signal(false);
  return {
    active: () => hovered() || (focused() && inputModality() !== 'pointer'),
    events: {
      onMouseEnter: () => hovered.set(true),
      onMouseLeave: () => hovered.set(false),
      onFocusIn: () => focused.set(true),
      onFocusOut: () => focused.set(false),
    },
  };
}

function Icon(
  props: KubaiIconProps & { interaction?: ReturnType<typeof interaction> },
) {
  if (props.interaction)
    return <Glyph {...props} active={props.interaction.active} />;
  const state = interaction();
  return (
    <View {...state.events} style={{ verticalAlign: props.verticalAlign }}>
      <Glyph {...props} active={state.active} />
    </View>
  );
}

const glyphKeys = [
  'name',
  'pose',
  'iconSize',
  'controlVariant',
  'primary',
  'secondary',
  'background',
  'rotateDeg',
  'verticalAlign',
] as const;
type ControlProps<T> = Omit<
  T,
  | 'variant'
  | 'name'
  | 'icon'
  | 'iconFill'
  | 'children'
  | keyof ReturnType<typeof interaction>['events']
> &
  Omit<KubaiIconProps, 'size'> & {
    controlVariant?: T extends { variant?: infer V } ? V : never;
    iconSize?: number;
    accessibilityLabel: string;
  };

function Button(
  props: ControlProps<IconButtonProps> & {
    interaction?: ReturnType<typeof interaction>;
  },
) {
  const [glyph, button] = split(props, [...glyphKeys, 'interaction'] as const);
  const state = glyph.interaction ?? interaction();
  return (
    <IconButton
      {...button}
      variant={glyph.controlVariant}
      style={[{ cursor: props.disabled ? 'default' : 'pointer' }, button.style]}
      {...state.events}
    >
      <Glyph
        {...glyph}
        disabled={props.disabled}
        size={glyph.iconSize ?? 16}
        active={state.active}
      />
    </IconButton>
  );
}

function RevealButton(
  props: Pick<
    ControlProps<IconButtonProps>,
    | 'name'
    | 'pose'
    | 'accessibilityLabel'
    | 'accessibilityState'
    | 'background'
    | 'onPress'
    | 'testID'
    | 'hoverStyle'
    | 'disabled'
    | 'class'
    | 'primary'
    | 'controlVariant'
    | 'size'
  > & { label?: string },
) {
  const state = interaction();
  const animated = signal(0);
  const progress = () => (reduceMotion() ? Number(state.active()) : animated());
  const width = signal(0);
  // 宽度参与工具栏布局，反向时从当前展开位置继续。
  effect(() => {
    const target = state.active() ? 1 : 0;
    const from = untracked(animated);
    const duration = motion.base.duration * Math.abs(target - from);
    if (reduceMotion() || !duration) return;
    let start: number | undefined;
    function tick(time: number) {
      start ??= time;
      const t = Math.min(1, (time - start) / duration);
      animated.set(target + (from - target) * (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    let frame = requestAnimationFrame(tick);
    cleanup(() => cancelAnimationFrame(frame));
  });
  const size = () => props.size ?? 'sm';
  const reveal = () => width() * progress();
  return (
    <IconButton
      size={size()}
      variant={props.controlVariant}
      testID={props.testID}
      class={props.class}
      disabled={props.disabled}
      accessibilityLabel={props.accessibilityLabel}
      accessibilityState={props.accessibilityState}
      hoverStyle={props.hoverStyle}
      onPress={props.onPress}
      style={{
        cursor: props.disabled ? 'default' : 'pointer',
        width: controlHeight[size()] + reveal(),
      }}
      {...state.events}
    >
      <View class="flex-row items-center">
        <Glyph
          name={props.name}
          pose={props.pose}
          primary={props.primary}
          disabled={props.disabled}
          background={props.background}
          size={16}
          active={state.active}
        />
        <View
          class="flex-row overflow-hidden"
          style={{ width: reveal(), opacity: progress() }}
        >
          <View
            class={size() === 'sm' ? 'shrink-0 pl-1' : 'shrink-0 pl-1.5'}
            style={{ width: 'max-content' }}
            onLayout={({ bounds }) => width.set(bounds.size.width)}
          >
            <Text
              class="text-foreground"
              style={{
                ...buttonLabel({ size }),
                color:
                  props.disabled && feedback.disabled.replaceFace
                    ? feedback.disabled.ink
                    : undefined,
                fontWeight:
                  props.controlVariant === 'secondary'
                    ? font.weight('label')
                    : undefined,
              }}
            >
              {props.label ?? props.accessibilityLabel}
            </Text>
          </View>
        </View>
      </View>
    </IconButton>
  );
}

function ToggleButton(props: ControlProps<ToggleProps>) {
  const [glyph, toggle] = split(props, glyphKeys);
  const state = interaction();
  return (
    <Toggle
      {...toggle}
      variant={glyph.controlVariant}
      style={[{ cursor: props.disabled ? 'default' : 'pointer' }, toggle.style]}
      {...state.events}
    >
      <Glyph
        {...glyph}
        disabled={props.disabled}
        size={glyph.iconSize ?? 16}
        active={state.active}
      />
    </Toggle>
  );
}

export const KubaiIcon = Object.assign(Icon, {
  Button,
  RevealButton,
  Toggle: ToggleButton,
  interaction,
});
