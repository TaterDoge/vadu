// A radio group: the look (`RadioRing`) and the `Radio` / `RadioGroup` that wear it.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { JSX, ViewStyle } from 'nsh';
import { context, reduceMotion, split, View } from 'nsh';
import {
  Radio as BaseRadio,
  RadioGroup as BaseRadioGroup,
  type RadioGroupProps as BaseRadioGroupProps,
  type RadioProps as BaseRadioProps,
} from 'nsh/base';

import {
  choiceEdge,
  choiceInvalidFocus,
  ChoiceLight,
  choiceLook,
  choiceScales,
  choiceSink,
  type ChoiceSize,
  choiceTileLook,
  choiceWell,
} from '../../lib/ui/choice';
import { joinFieldState } from '../../lib/ui/field-state';
import { selectionHaptic } from '../../lib/ui/haptics';
import { useLabelName, useLabelTarget } from '../../lib/ui/label-target';
import { cssMotion } from '../../lib/ui/motion';
import {
  colors,
  feedback,
  follow,
  motion,
  press,
  terminal,
  TERMINAL_ROW,
} from '../../lib/ui/theme';
import { AsText, joinClass, type Live, read } from '../../lib/ui/utils';

/**
 * `nsh/base`'s RadioGroup. Every base prop passes through.
 */
export type RadioGroupProps = BaseRadioGroupProps & {
  /** The group's value does not pass the app's checks: every item takes the danger edge and ring.
   * @default false
   */
  invalid?: boolean;
};

/** A radio's variants: `default` a sunk ring, `tile` the whole surface the control. */
export type RadioVariant = 'default' | 'tile';

/**
 * `nsh/base`'s Radio in the look of `RadioRing` (or `choiceTileLook` when `variant` is `tile`).
 * Every base prop passes through; the style props go over the look's. A string child is the label.
 */
export type RadioProps = Omit<BaseRadioProps, 'children'> & {
  /** The id a `Label htmlFor` or a `FieldLabel` uses to select this radio. */
  id?: string;
  /** Default `default`: a sunk ring beside the label. `tile`: the whole surface is the control.
   * @default "default"
   */
  variant?: RadioVariant;
  /**
   * Its ring ahead of the label (the default). `false` draws only what the radio's props
   * and children give it: a segment of a `tabsLook` track (`tabsLook().tab`
   * for the radio, its `thumbStyle` as the checked style, its `label` for the text), where
   * the track and the thumb are the control.
   */
  indicator?: boolean;
  /** `sm` (0.8), `default` (1) or `lg` (1.25) times the page's control size.
   * @default "default"
   */
  size?: ChoiceSize;
  /** A string is the label; anything else is drawn as given. A string label is also the
   * radio's name for screen readers, unless `accessibilityLabel` says otherwise. */
  children?: string | JSX.Element;
  /** Rejected by the app, or by a wrapping `Field`: the ring and focus ring take the danger tone.
   * @default false
   */
  invalid?: boolean;
};

/** A radio group's root. The app owns which option is checked; a `FieldLabel` names the set. */
export function RadioGroup(props: RadioGroupProps) {
  const [, rest] = split(props, ['invalid', 'children', 'accessibilityLabel']);
  const field = joinFieldState({ invalid: () => !!props.invalid });
  // The set is a field's one control: its label's text is the set's name, and the radios inside
  // keep their own. A label press has nothing to do here, so the registration only names it.
  const key = useLabelTarget(() => undefined, {});
  const name = useLabelName(key);
  return (
    <RadioInvalidContext.Provider value={field.invalid}>
      <BaseRadioGroup
        {...rest}
        accessibilityLabel={props.accessibilityLabel ?? name()}
      >
        {props.children}
      </BaseRadioGroup>
    </RadioInvalidContext.Provider>
  );
}

/** One option in a `RadioGroup` (shadcn `RadioGroupItem`). The ring sits ahead of the label. */
export function Radio(props: RadioProps) {
  const [, rest] = split(props, [
    'id',
    'variant',
    'invalid',
    'indicator',
    'size',
    'children',
    'class',
    'style',
    'hoverStyle',
    'activeStyle',
    'focusVisibleStyle',
    'disabledStyle',
    'onChange',
  ]);
  const tile = props.variant === 'tile';
  const scale = choiceScales[props.size ?? 'default'];
  const groupInvalid = () => !!read(RadioInvalidContext());
  const field = joinFieldState({
    invalid: () => !!read(props.invalid) || groupInvalid(),
    disabled: () => !!read(props.disabled),
  });
  const invalid = field.invalid;
  const change: NonNullable<RadioProps['onChange']> = (event) => {
    if (!field.disabled() && !props.checked) selectionHaptic();
    props.onChange?.(event);
  };
  useLabelTarget(() => props.id, {
    press: () => {
      if (field.disabled() || props.checked) return;
      change({ checked: true });
    },
  });
  const look = tile
    ? choiceTileLook(() => !!props.checked, {
        disabled: field.disabled,
        invalid,
      })
    : undefined;
  return (
    <BaseRadio
      {...rest}
      onChange={change}
      disabled={field.disabled()}
      class={joinClass('group', props.class)}
      style={[look?.style ?? null, props.style ?? null]}
      hoverStyle={[look?.hoverStyle ?? null, props.hoverStyle ?? null]}
      activeStyle={[look?.activeStyle ?? null, props.activeStyle ?? null]}
      focusVisibleStyle={[
        look
          ? look.focusVisibleStyle
          : choiceInvalidFocus(invalid(), feedback.focusRing()),
        props.focusVisibleStyle ?? null,
      ]}
      disabledStyle={
        look
          ? [look.disabledStyle, props.disabledStyle ?? null]
          : (props.disabledStyle ?? {
              opacity: feedback.disabled.contentOpacity,
            })
      }
    >
      <If when={props.indicator ?? true}>
        <RadioRing
          on={!!props.checked}
          scale={scale}
          disabled={field.disabled()}
          invalid={invalid()}
        />
      </If>
      {/* The page's ink, read here so it follows the appearance: a bare Text is nsh's black. */}
      <AsText style={{ color: colors.foreground }}>{props.children}</AsText>
    </BaseRadio>
  );
}

/** shadcn name for {@link Radio}. */
export const RadioGroupItem = Radio;

/**
 * A radio's ring, among the `Radio`'s children (give the radio `class="group"`, so the ring
 * responds to row hover/press): outer diameter, dot diameter, stroke, interior well, whether the
 * face turns over or the ring stays a ring, and its mark all come from the theme's choice recipe
 * (`control("choice")`), read here so the ring follows `selectTheme`.
 */
export function RadioRing(props: {
  on: boolean;
  scale?: number;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const scale = props.scale ?? 1;
  const look = () => choiceLook();
  const size = () => Math.round(look().box * scale);
  const height = () => terminalRingHeight(size());
  const border = () => choiceEdge(look());
  /** A theme that leaves the box empty draws its mark as the ring itself, and keeps the edge while on. */
  const ringOnly = () => look().radioCheckedStyle === null;
  const wellStyle = () =>
    choiceWell({ look: look(), disabled: props.disabled });
  const ringBorderColor = () => {
    if (props.invalid) return colors.destructive;
    if (props.on && !ringOnly() && !props.disabled) return 'transparent';
    if (ringOnly() && props.on) return colors.primary;
    return wellStyle().borderColor ?? colors.border;
  };
  const on = follow(() => (props.on ? 1 : 0));
  const glide = motion.indicatorGlide;
  const ringMotion: ViewStyle =
    glide.spring && !reduceMotion()
      ? {
          transitionProperty: 'background-color, border-color, box-shadow',
          ...cssMotion(glide.timing, glide.spring),
        }
      : {};
  const dotStyle = (): ViewStyle => ({
    backgroundColor: ringOnly() ? colors.primary : colors.primaryForeground,
    opacity: on,
    transform: [
      { scale: on.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) },
    ],
  });
  return (
    <View
      class={press.scale < 1 ? choiceSink : undefined}
      style={{
        width: size(),
        height: height(),
        borderRadius: size() / 2,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: border(),
        ...wellStyle(),
        borderColor: ringBorderColor(),
        ...ringMotion,
      }}
    >
      {look().radioCheckedStyle === null ? null : (
        <ChoiceLight
          on={on}
          radius={size() / 2}
          border={border()}
          fill={look().radioCheckedStyle}
        />
      )}
      <View class={radioDotClass(scale)} style={dotStyle()} />
    </View>
  );
}

/**
 * The checked dot's size classes: the theme's mark at rest, and its pointer-over and pressed sizes
 * under the radio's row (`group`), so hovering the label grows the dot as hovering the ring does.
 * A theme that sets no hover or pressed size (`mark` again) gets one size.
 */
export function radioDotClass(scale = 1): string {
  const look = choiceLook();
  const size = (n: number) => Math.round(n * scale);
  const box = (state: string, n: number) =>
    `${state}w-[${size(n)}px] ${state}h-[${size(n)}px]`;
  return [
    'rounded-full',
    box('', look.mark),
    look.markHover === look.mark ? '' : box('group-hover:', look.markHover),
    look.markPressed === look.mark
      ? ''
      : box('group-active:', look.markPressed),
  ]
    .filter(Boolean)
    .join(' ');
}

const RadioInvalidContext = context<Live<boolean> | null>(null);

// Terminal

/** A ring is one character row tall in the terminal. Elsewhere it is the choice box. */
function terminalRingHeight(box: number): number {
  return terminal ? TERMINAL_ROW : box;
}
