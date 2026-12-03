// A checkbox: the look (`checkboxLook` and its companions) and the `Checkbox` that wears it.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { JSX, ViewStyle } from 'nsh';
import { reduceMotion, split } from 'nsh';
import {
  Checkbox as BaseCheckbox,
  type CheckboxProps as BaseCheckboxProps,
} from 'nsh/base';

import {
  CheckboxMark,
  type CheckboxMarkKind,
  choiceDims,
  choiceHitSlop,
  choiceInvalidFocus,
  choiceLook,
  type ChoiceOptions,
  choiceScales,
  choiceSink,
  type ChoiceSize,
  choiceTileLook,
  type ChoiceVariant,
  choiceWell,
} from '../../lib/ui/choice';
import { disabledStyle } from '../../lib/ui/feedback';
import { joinFieldState, useFieldControl } from '../../lib/ui/field-state';
import { selectionHaptic } from '../../lib/ui/haptics';
import { cssMotion } from '../../lib/ui/motion';
import { colors, feedback, motion } from '../../lib/ui/theme';
import { AsText, joinClass, read } from '../../lib/ui/utils';

/**
 * `nsh/base`'s Checkbox in the look of `checkboxLook` (or a choice card when `variant` is `tile`).
 * Every base prop passes through; the indicator props go over the look's. A string child is the
 * label; anything else is drawn as given.
 * A `FieldLabel` names its field's one control, and the field's description and error describe it.
 */
export type CheckboxProps = Omit<BaseCheckboxProps, 'children'> & {
  /** The id a `Label htmlFor` or a `FieldLabel` uses to activate this checkbox. */
  id?: string;
  /** Default `default`: a box beside the label. `tile`: the whole surface is the control, the box
   * at its end.
   * @default "default"
   */
  variant?: ChoiceVariant;
  /** `sm` (0.8), `default` (1) or `lg` (1.25) times the page's control size.
   * @default "default"
   */
  size?: ChoiceSize;
  /** A round box (a task's, as reminders draw it). */
  round?: boolean;
  /** A string is the label; anything else is drawn as given. A string label is also the
   * checkbox's name for screen readers, unless `accessibilityLabel` says otherwise. */
  children?: string | JSX.Element;
};

/**
 * A checkbox. The row is the `group` the box sinks with while pressed. Alone (no children, not a
 * tile) it takes `choiceHitSlop`, so a finger gets the theme's hit target.
 */
export function Checkbox(props: CheckboxProps) {
  // One read, here in the component body: the label is the drawn row's child.
  const kids = props.children;
  const [, rest] = split(props, [
    'id',
    'variant',
    'size',
    'round',
    'children',
    'class',
    'focusVisibleStyle',
    'disabledStyle',
    'indicatorClass',
    'indicatorStyle',
    'indicator',
    'hitSlop',
    'onChange',
    'accessibilityLabel',
    'accessibilityDescribedBy',
  ]);
  const scale = () => choiceScales[props.size ?? 'default'];
  const field = joinFieldState({
    invalid: () => !!props.invalid,
    disabled: () => !!props.disabled,
  });
  const change: NonNullable<CheckboxProps['onChange']> = (event) => {
    if (!field.disabled()) selectionHaptic();
    props.onChange?.(event);
  };
  const control = useFieldControl(props, {
    press: () => {
      if (field.disabled()) return;
      change({ checked: props.indeterminate ? true : !props.checked });
    },
  });
  const options: ChoiceOptions = {
    scale,
    round: () => Boolean(props.round),
    disabled: field.disabled,
    lit: () => !!markOf(props),
    invalid: field.invalid,
  };
  const look = checkboxLook(options);
  const tile = () => props.variant === 'tile';
  const card = choiceTileLook(() => markOf(props) !== null, {
    disabled: field.disabled,
    invalid: field.invalid,
  });
  return (
    <BaseCheckbox
      {...rest}
      onChange={change}
      disabled={field.disabled()}
      invalid={field.invalid()}
      accessibilityLabel={control.label()}
      accessibilityDescribedBy={control.describedBy()}
      hitSlop={
        props.hitSlop ??
        (kids == null && !tile() ? choiceHitSlop(scale()) : undefined)
      }
      class={joinClass('group', props.class)}
      style={[
        tile() ? card.style : null,
        tile() ? TILE_ROW : null,
        props.style ?? null,
      ]}
      hoverStyle={[tile() ? card.hoverStyle : null, props.hoverStyle ?? null]}
      activeStyle={[
        tile() ? card.activeStyle : null,
        props.activeStyle ?? null,
      ]}
      focusVisibleStyle={[
        tile()
          ? card.focusVisibleStyle
          : choiceInvalidFocus(field.invalid(), feedback.focusRing()),
        props.focusVisibleStyle ?? null,
      ]}
      disabledStyle={
        tile()
          ? [card.disabledStyle, props.disabledStyle ?? null]
          : [disabledStyle(), props.disabledStyle ?? null]
      }
      indicatorClass={joinClass(look.indicatorClass, props.indicatorClass)}
      indicatorStyle={[look.indicatorStyle, props.indicatorStyle ?? null]}
      indicator={
        props.indicator ?? (
          <CheckboxMark
            // Read here, where the mark is made, so it follows a value the app changes.
            mark={markOf(props)}
            scale={scale}
            round={() => Boolean(props.round)}
          />
        )
      }
    >
      {/* The page's ink, read here so it follows the appearance: a bare Text is nsh's black. */}
      <AsText style={{ color: colors.foreground }}>{kids}</AsText>
    </BaseCheckbox>
  );
}

// Private helpers

/** A tile card's row: the box at its end, the content from its start, the content taking the room. */
const TILE_ROW: ViewStyle = {
  flexDirection: 'row-reverse',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: 8,
};

/** The props `checkboxLook` gives a `Checkbox`'s indicator. */
interface CheckboxLook {
  readonly indicatorClass: string;
  readonly indicatorStyle: ViewStyle;
}

/**
 * A checkbox's box, as the props of `Checkbox`'s indicator (spread them:
 * `<Checkbox class="group" {...checkboxLook()} indicator={<CheckboxMark mark={..} />}>`):
 * the theme's choice slots (`choiceLook()`), its box `choice.box` (16 points
 * with a pointer, 20 on a touch screen, unless the theme states its own), its
 * corner the recipe's (`round`: a circle),
 * sinking by `press.compactScale` while its row (the `group`) is pressed. `CheckboxMark` fills it.
 */
function checkboxLook(o?: ChoiceOptions): CheckboxLook {
  /** A box whose chosen face is a palette colour turns its edge to that colour as it is chosen
   * (`choice.checked.face`, an edge equal to the fill): the fill sits inside the edge, so an edge
   * left in the empty box's colour would ring it. A class, so the indicator's `checked` state drives it. */
  const lit = () => read(o?.lit);
  return {
    get indicatorClass(): string {
      return choiceSink();
    },
    get indicatorStyle(): ViewStyle {
      const scale = read(o?.scale);
      const { control: box, height } = choiceDims(scale);
      const look = choiceLook();
      const corner = Math.round(look.corner * (scale ?? 1));
      const glide = motion.indicatorGlide;
      return {
        width: box,
        height,
        borderRadius: read(o?.round) ? box / 2 : corner,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: look.edge.width,
        ...choiceWell({ look, disabled: !!read(o?.disabled) }),
        ...(read(o?.invalid) ? { borderColor: colors.destructive } : {}),
        ...(lit() && !read(o?.disabled) && look.checkedStyle !== null
          ? { borderColor: 'transparent' }
          : {}),
        ...(glide.spring && !reduceMotion()
          ? {
              transitionProperty: 'background-color, border-color, box-shadow',
              ...cssMotion(glide.timing, glide.spring),
            }
          : {}),
      };
    },
  };
}

/** The mark a checkbox's props show: a dash while it is indeterminate, a check when it is checked. */
const markOf = (
  props: Pick<BaseCheckboxProps, 'checked' | 'indeterminate'>,
): CheckboxMarkKind =>
  props.indeterminate ? 'dash' : props.checked ? 'check' : null;
