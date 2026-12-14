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
  choiceFaceStyle,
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
import {
  inkClass,
  joinClass,
  lookClasses,
  lookStateClass,
} from '../../lib/ui/look';
import { cssMotion } from '../../lib/ui/motion';
import { baseChange, type ChangeDetails } from '../../lib/ui/state';
import { colors, feedback, motion, surface } from '../../lib/ui/theme';
import { AsText, partTestID, read } from '../../lib/ui/utils';

/**
 * `nsh/base`'s Checkbox in the look of `checkboxLook` (or a choice card when `variant` is `tile`).
 * Every base prop passes through; the indicator props go over the look's. A string child is the
 * label; anything else is drawn as given.
 * A `FieldLabel` names its field's one control, and the field's description and error describe it.
 */
export type CheckboxProps = Omit<
  BaseCheckboxProps,
  'children' | 'checked' | 'indeterminate' | 'onChange'
> & {
  /** The id a `Label htmlFor` or a `FieldLabel` uses to activate this checkbox. */
  id?: string;
  /**
   * Checked, unchecked, or `"indeterminate"` (a "select all" over a partial selection, which a
   * press turns into checked). Leave it out and the checkbox keeps its own state.
   */
  checked?: boolean | 'indeterminate' | null;
  /**
   * Runs when the checkbox wants to change: a press, a form reset or a controller. `details.reason`
   * is `"item-press"` for the label's own press, and `"none"` when only `nsh/base` reported it.
   */
  onCheckedChange?: (
    checked: boolean | 'indeterminate',
    details: ChangeDetails,
  ) => void;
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
    'accessibilityLabel',
    'accessibilityDescribedBy',
  ]);
  const scale = () => choiceScales[props.size ?? 'default'];
  const field = joinFieldState({
    invalid: () => !!props.invalid,
    disabled: () => !!props.disabled,
  });
  /** The dash over `checked` while the app says `"indeterminate"`. */
  const indeterminate = () => props.checked === 'indeterminate';
  const report = (checked: boolean, details: ChangeDetails) => {
    if (!field.disabled()) selectionHaptic();
    props.onCheckedChange?.(checked, details);
  };
  const change: NonNullable<BaseCheckboxProps['onChange']> = (event) => {
    report(event.checked, baseChange());
  };
  const control = useFieldControl(props, {
    press: () => {
      if (field.disabled()) return;
      report(indeterminate() ? true : props.checked !== true, {
        reason: 'item-press',
      });
    },
  });
  const options: ChoiceOptions = {
    scale,
    round: () => Boolean(props.round),
    disabled: field.disabled,
    invalid: field.invalid,
    lit: () => markOf(props) !== null,
  };
  const look = checkboxLook(options);
  const tile = () => props.variant === 'tile';
  const card = choiceTileLook(() => markOf(props) !== null, {
    disabled: field.disabled,
    invalid: field.invalid,
  });
  /** The focus ring as classes (`focus-visible:`), the rest as style. */
  const ring = () => choiceInvalidFocus(field.invalid(), feedback.focusRing());
  return (
    <BaseCheckbox
      {...rest}
      checked={props.checked == null ? undefined : props.checked === true}
      indeterminate={props.checked == null ? undefined : indeterminate()}
      onChange={change}
      disabled={field.disabled()}
      invalid={field.invalid()}
      accessibilityLabel={control.label()}
      accessibilityDescribedBy={control.describedBy()}
      hitSlop={
        props.hitSlop ??
        (kids == null && !tile() ? choiceHitSlop(scale()) : undefined)
      }
      class={joinClass(
        [
          'group',
          inkClass(colors.foreground),
          tile() ? card.class : lookClasses(ring(), 'focus-visible').class,
          tile() ? null : lookClasses(disabledStyle(), 'disabled').class,
        ]
          .filter(Boolean)
          .join(' '),
        props.class,
      )}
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
        tile() ? card.focusVisibleStyle : lookClasses(ring()).rest,
        props.focusVisibleStyle ?? null,
      ]}
      disabledStyle={props.disabledStyle ?? null}
      indicatorClass={joinClass(look.indicatorClass, props.indicatorClass)}
      indicatorStyle={[look.indicatorStyle, props.indicatorStyle ?? null]}
      indicator={
        props.indicator ?? (
          <CheckboxMark
            testID={partTestID(props.testID, 'box')}
            // Read here, where the mark is made, so it follows a value the app changes.
            mark={markOf(props)}
            scale={scale}
            round={() => Boolean(props.round)}
          />
        )
      }
    >
      {/* The page's ink, as a class on the row, so an app's `text-…` restyles it. */}
      <AsText>{kids}</AsText>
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
  readonly indicatorStyle: ViewStyle | undefined;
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
  /** The face a chosen box turns over to; the `primary` surface where the theme states none. */
  const face = (): ViewStyle =>
    choiceLook().checkedStyle ?? surface('primary').style;
  const box = (): ViewStyle => {
    const scale = read(o?.scale);
    const { control: box, height } = choiceDims(scale);
    const look = choiceLook();
    const corner = Math.round(look.corner * (scale ?? 1));
    const glide = motion.indicatorGlide;
    const well = choiceWell({ look });
    // A chosen box wears the chosen face's shadow; its fill covers the empty box's, as the light did.
    const shadow = read(o?.lit) ? face().boxShadow : well.boxShadow;
    return {
      width: box,
      height,
      borderRadius: read(o?.round) ? box / 2 : corner,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: look.edge.width,
      ...well,
      // A chosen face's image is a state class; the empty box's `bg-none` would clear it.
      ...(read(o?.lit) && well.backgroundImage === 'none'
        ? { backgroundImage: undefined }
        : {}),
      boxShadow: shadow,
      ...(glide.spring && !reduceMotion()
        ? {
            transitionProperty: 'background-color, border-color, box-shadow',
            ...cssMotion(glide.timing, glide.spring),
          }
        : {}),
    };
  };
  return {
    get indicatorClass(): string {
      const cls = [
        choiceSink(),
        lookClasses(box()).class,
        // Rejected, the box keeps the danger edge; chosen, the face's own edge covers it.
        lookStateClass({ borderColor: colors.destructive }, !!read(o?.invalid)),
        lookClasses(choiceFaceStyle(face()), 'checked').class,
        // A mixed value is `indeterminate:`, not `checked:`, and wears the same face.
        lookClasses(choiceFaceStyle(face()), 'indeterminate').class,
      ]
        .filter(Boolean)
        .join(' ');
      return cls;
    },
    get indicatorStyle(): ViewStyle | undefined {
      return lookClasses(box()).rest;
    },
  };
}

/** The mark a checkbox's props show: a dash while it is indeterminate, a check when it is checked. */
const markOf = (props: Pick<CheckboxProps, 'checked'>): CheckboxMarkKind =>
  props.checked === 'indeterminate'
    ? 'dash'
    : props.checked === true
      ? 'check'
      : null;
