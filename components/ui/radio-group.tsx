// One choice among a few options that all stay visible.

import type { JSX, ViewStyle } from 'nsh';
import { computed, context, reduceMotion, split, View } from 'nsh';
import {
  Radio as BaseRadioGroupItem,
  RadioGroup as BaseRadioGroup,
  type RadioGroupProps as BaseRadioGroupProps,
  type RadioProps as BaseRadioGroupItemProps,
} from 'nsh/base';

import {
  CHOICE_LABEL,
  choiceDims,
  choiceFaceStyle,
  choiceHitSlop,
  choiceInvalidFocus,
  choiceLook,
  choiceRow,
  choiceScales,
  choiceSink,
  type ChoiceSize,
  choiceStep,
  choiceTileLook,
  type ChoiceVariant,
  choiceWell,
} from '../../lib/ui/choice';
import { disabledClass } from '../../lib/ui/feedback';
import {
  joinFieldState,
  useFieldControl,
  useLabelTarget,
} from '../../lib/ui/field-state';
import { selectionHaptic } from '../../lib/ui/haptics';
import {
  faceEdgeWidth,
  inkClass,
  joinClass,
  lookClasses,
  lookStateClass,
  stateProps,
} from '../../lib/ui/look';
import { cssMotion } from '../../lib/ui/motion';
import { RowLeadingContext } from '../../lib/ui/rows';
import { controlSize } from '../../lib/ui/sizes';
import {
  baseChange,
  type ChangeDetails,
  type ChangeReport,
  createControllable,
  inputSource,
} from '../../lib/ui/state';
import { colors, control, feedback, follow, motion } from '../../lib/ui/theme';
import { AsText, type Live, partTestID, read } from '../../lib/ui/utils';

/** Why a set's value changed: a press on a radio or on its label, or an arrow key that reached it. */
export type RadioGroupChangeReason = 'itemPress';

/**
 * `nsh/base`'s RadioGroup, which owns which of its radios is checked: every base prop passes
 * through. Its layout and look are the app's `class` and `style`.
 */
export type RadioGroupProps = BaseRadioGroupProps & {
  /** The selected radio's `value` (controlled), or `null` for none. Leave it out and the group
   * keeps the value, from `defaultValue`. */
  value?: string | null;
  /** The radio selected at first, while `value` is not set. */
  defaultValue?: string;
  /** The selected radio changed: its `value`. The group sets it when `value` is not set, and
   * reports before it does, so `details.cancel()` keeps the old one.
   * `details.reason` is `"itemPress"` when a radio's label is pressed, and `"none"` when only
   * `nsh/base` reported the change (the row's own press, an arrow key). */
  onValueChange?: (
    value: string,
    details: ChangeDetails<RadioGroupChangeReason>,
  ) => void;
  /** The group's value does not pass the app's checks: every radio takes the danger edge and ring.
   * @default false
   */
  invalid?: boolean;
};

/**
 * One option of a `RadioGroup`, in the look of `RadioRing` (or a choice card when `variant` is
 * `tile`). Every base prop passes through; the style props go over the look's. A string child is
 * the label. The group owns which radio is checked. `testID` names the row; its ring is
 * `<testID>-ring` and the ring's dot `<testID>-ring-dot`.
 */
export type RadioGroupItemProps = Omit<
  BaseRadioGroupItemProps,
  'children' | 'checked' | 'onChange'
> & {
  /** Its value in the group: the radio is checked while the group's value is this one. */
  value: string;
  /** The id a `Label htmlFor` or a `FieldLabel` uses to select this radio. */
  id?: string;
  /** Checked, for a radio with no group around it (a lone ring, a look specimen). In a
   * `RadioGroup` the group's `value` decides and this is ignored. */
  checked?: boolean;
  /** Default `default`: a sunk ring beside the label. `tile`: the whole surface is the control.
   * @default "default"
   */
  variant?: ChoiceVariant;
  /**
   * Its ring ahead of the label (the default). `false` draws only what the radio's props and
   * children give it, for a row that places its own `RadioRing`.
   */
  indicator?: boolean;
  /** `sm` (0.8), `md` (1) or `lg` (1.25) times the page's control size.
   * @default "md"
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

/** What a `RadioGroupItem` takes from its group: the checked one, and how to ask to be it. */
interface RadioGroupValue {
  value: () => string | null;
  change: (
    value: string,
    details: ChangeReport<RadioGroupChangeReason>,
  ) => void;
  invalid: () => boolean;
}

const RadioGroupContext = context<RadioGroupValue | null>(null);

/** A radio group's root: it owns which option is checked; a `FieldLabel` names the set. */
export function RadioGroup(props: RadioGroupProps) {
  const [, rest] = split(props, [
    'value',
    'defaultValue',
    'onValueChange',
    'invalid',
    'children',
    'accessibilityLabel',
  ]);
  const field = joinFieldState({ invalid: () => !!props.invalid });
  const state = createControllable<string | null, RadioGroupChangeReason>({
    get value() {
      return props.value;
    },
    defaultValue: props.defaultValue ?? null,
    // Every change of the group's picks a radio; `null` is only ever the app's value.
    get onValueChange() {
      return (
        next: string | null,
        details: ChangeDetails<RadioGroupChangeReason>,
      ) => {
        if (next !== null) props.onValueChange?.(next, details);
      };
    },
  });
  // The set is a field's one control: its label's text is the set's name, and the radios inside
  // keep their own. A label press has nothing to do here, so the registration only names it.
  const fieldControl = useFieldControl(props, {}, () => undefined);
  const change: RadioGroupValue['change'] = (value, details) =>
    state.setValue(value, details);
  return (
    <RadioGroupContext.Provider
      value={{ value: state.value, change, invalid: field.invalid }}
    >
      <BaseRadioGroup
        {...rest}
        invalid={field.invalid()}
        accessibilityLabel={fieldControl.label()}
        accessibilityDescribedBy={fieldControl.describedBy()}
      >
        {props.children}
      </BaseRadioGroup>
    </RadioGroupContext.Provider>
  );
}

/** One option in a `RadioGroup`. The ring sits ahead of the label. */
export function RadioGroupItem(props: RadioGroupItemProps) {
  const [, rest] = split(props, [
    'id',
    'value',
    'checked',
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
    'hitSlop',
    'testID',
  ]);
  const tile = () => props.variant === 'tile';
  const scale = () => choiceScales[props.size ?? 'md'];
  // Read once, in the component body: a press reports outside any render, where a context read
  // finds nothing.
  const owner = RadioGroupContext();
  const checked = () =>
    owner ? owner.value() === props.value : !!props.checked;
  const groupInvalid = () => !!owner?.invalid();
  const field = joinFieldState({
    invalid: () => !!read(props.invalid) || groupInvalid(),
    disabled: () => !!props.disabled,
  });
  const invalid = field.invalid;
  /** Asks the group for this radio; a radio outside one has no set to tell. */
  const select = (details: ChangeReport<RadioGroupChangeReason>) => {
    if (!owner || field.disabled() || checked()) return;
    selectionHaptic();
    owner.change(props.value, details);
  };
  // A press on the radio, or an arrow key of its group's that reached it.
  const change: NonNullable<BaseRadioGroupItemProps['onChange']> = () =>
    select(baseChange());
  useLabelTarget(() => props.id, {
    press: () => select({ reason: 'itemPress', source: inputSource() }),
  });
  const look = choiceTileLook(checked, {
    disabled: field.disabled,
    invalid,
  });
  const ring = () =>
    choiceInvalidFocus(invalid() && !field.disabled(), feedback.focusRing());
  const outerLeading = RowLeadingContext();
  /** The ring's width plus the row's gap, while it leads the label. */
  const leading = (): number => {
    if (props.indicator === false) return 0;
    return choiceDims(scale()).control + controlSize.gap;
  };
  return (
    <RowLeadingContext.Provider value={() => outerLeading() + leading()}>
      {(() => {
        const kids = computed(() => props.children);
        return (
          <BaseRadioGroupItem
            {...rest}
            testID={props.testID}
            checked={checked()}
            onChange={change}
            disabled={field.disabled()}
            invalid={invalid()}
            // Alone (a ring with no label, not a tile or a segment) a finger gets the theme's hit target.
            hitSlop={
              props.hitSlop ??
              (kids() == null && !tile() && props.indicator !== false
                ? choiceHitSlop(scale())
                : undefined)
            }
            class={joinClass(
              [
                'group',
                inkClass(colors.foreground),
                tile()
                  ? look.class
                  : lookClasses(ring(), 'focus-visible').class,
                tile() ? null : disabledClass(),
              ]
                .filter(Boolean)
                .join(' '),
              props.class,
            )}
            style={[tile() ? look.style : choiceRow(), props.style ?? null]}
            hoverStyle={[
              tile() ? look.hoverStyle : null,
              props.hoverStyle ?? null,
            ]}
            activeStyle={[
              tile() ? look.activeStyle : null,
              props.activeStyle ?? null,
            ]}
            focusVisibleStyle={[
              tile() ? look.focusVisibleStyle : lookClasses(ring()).rest,
              props.focusVisibleStyle ?? null,
            ]}
            disabledStyle={props.disabledStyle ?? null}
          >
            <If when={props.indicator ?? true}>
              <RadioRing
                on={checked()}
                scale={scale}
                disabled={field.disabled()}
                invalid={invalid()}
                testID={partTestID(props.testID, 'ring')}
              />
            </If>
            {/* The page's ink, as a class on the row, so an app's `text-…` restyles it. */}
            <AsText style={CHOICE_LABEL}>{kids()}</AsText>
          </BaseRadioGroupItem>
        );
      })()}
    </RowLeadingContext.Provider>
  );
}

/**
 * A radio's ring, among the `RadioGroupItem`'s children (give the item `class="group"`, so the ring
 * responds to row hover/press): outer diameter, dot diameter, stroke, interior well, whether the
 * face turns over or the ring stays a ring, and its mark all come from the theme's choice recipe
 * (`control("choice")`), read here so the ring follows `selectTheme`. `testID` names the ring,
 * and `<testID>-dot` the dot inside it.
 */
export function RadioRing(props: {
  on: boolean;
  scale?: Live<number>;
  disabled?: boolean;
  invalid?: boolean;
  /** The ring's classes, after the look's (a corner, a fill). */
  class?: string;
  /** Names the ring it paints; the dot inside it is `<testID>-dot`. */
  testID?: string;
}) {
  const scale = () => read(props.scale) ?? 1;
  const look = () => choiceLook();
  const size = () => choiceDims(scale()).control;
  const border = () => {
    const lit = face();
    return lit ? faceEdgeWidth(lit, look().edge.width) : look().edge.width;
  };
  /** A theme that leaves the box empty draws its mark as the ring itself, and keeps the edge while on. */
  const ringOnly = () => look().radioStyle === null;
  const wellStyle = () => {
    const well = choiceWell({ look: look(), disabled: props.disabled });
    // A chosen ring's face is a state class; the empty ring's `bg-none` would clear its image.
    return props.on && well.backgroundImage === 'none'
      ? { ...well, backgroundImage: undefined }
      : well;
  };
  /** The face the ring turns over to while on, where the theme states one. */
  const face = () => (props.on ? look().radioStyle : null);
  const on = follow(() => (props.on ? 1 : 0));
  const ringMotion = (): ViewStyle => {
    const glide = motion.indicatorGlide;
    return glide.spring && !reduceMotion()
      ? {
          // motion: box-shadow is elevation; droplet's indicator glide is a spring.
          transitionProperty: 'background-color, border-color, box-shadow',
          ...cssMotion(glide.timing, glide.spring),
        }
      : {};
  };
  const ringStyle = (): ViewStyle => {
    const well = wellStyle();
    return {
      width: size(),
      height: size(),
      borderRadius: size() / 2,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: border(),
      ...well,
      // The chosen face brings its own shadow; it covers the empty ring's, as the light did.
      boxShadow: face()?.boxShadow ?? well.boxShadow,
      ...ringMotion(),
    };
  };
  /** The dot's edge and face as classes; its size classes and one of each edge stay in
   * `radioDotClass`, its opacity and the growth stay style. */
  const dotClass = (): string =>
    [
      lookClasses({
        backgroundColor:
          look().radioInk ??
          (ringOnly() ? colors.primary : colors.primaryForeground),
      }).class,
      lookClasses(radioDotEdge()).class,
    ]
      .filter(Boolean)
      .join(' ');
  const dotStyle = (): ViewStyle => ({
    opacity: on,
    transform: [
      { scale: on.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) },
    ],
  });
  const ringLook = computed(() => lookClasses(ringStyle()));
  const ring = computed(() =>
    joinClass(
      [
        choiceSink(),
        ringLook().class,
        // A ring-only theme's mark is its own edge, unless the app rejects it.
        lookStateClass(
          { borderColor: colors.primaryLine },
          props.on && ringOnly() && !props.invalid,
        ),
        // Rejected, the ring takes the danger edge; chosen, its face's edge covers it.
        lookStateClass({ borderColor: colors.destructive }, !!props.invalid),
        lookClasses(choiceFaceStyle(look().radioStyle), 'checked').class,
      ]
        .filter(Boolean)
        .join(' '),
      props.class,
    ),
  );
  return (
    <View
      testID={props.testID}
      // The ring is drawn inside the item, which owns the radio's semantics: give this layer the
      // same checked state so `checked:` classes apply, and `stateProps` keeps it out of the
      // accessibility tree.
      {...stateProps(() => ({ checked: props.on }), { decorative: true })}
      class={ring()}
      style={ringLook().rest}
    >
      <View
        testID={partTestID(props.testID, 'dot')}
        class={[radioDotClass(scale()), dotClass()].filter(Boolean).join(' ')}
        style={dotStyle()}
      />
    </View>
  );
}

/**
 * The checked dot's size classes: the dot the shared `dot` leaves inside the radio's ring
 * (`choice.box`, the same base as the ring), at rest, and its pointer-over and pressed sizes under
 * the radio's row (`group`), so hovering the label grows the dot as hovering the ring does. A
 * theme whose three rings are equal (`hover` and `pressed` omitted) gets one size.
 */
function radioDotClass(scale = 1): string {
  const dot = control('dot').dot(control('choice').box);
  const step = choiceStep(scale);
  const size = (n: number) => Math.max(0, n + 2 * step);
  const box = (state: string, n: number) =>
    `${state}w-[${size(n)}px] ${state}h-[${size(n)}px]`;
  return [
    'rounded-full',
    box('', dot.size),
    dot.hover === dot.size ? '' : box('group-hover:', dot.hover),
    dot.pressed === dot.size ? '' : box('group-active:', dot.pressed),
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * The checked dot's stroke: the shared `dot`'s edge, drawn inside the dot in one color all
 * round (WinUI's glyph border), so the dot keeps its size. None where the theme sets none.
 */
function radioDotEdge(): ViewStyle {
  const edge = control('dot').edge;
  return edge === null
    ? {}
    : { borderWidth: edge.width, borderColor: edge.color };
}
