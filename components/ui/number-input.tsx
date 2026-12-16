// A number input: `NumberInput`. The well, text and steppers are private.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { InputStyle, ViewStyle } from 'nsh';
import { signal, split, Text } from 'nsh';
import {
  NumberInput as BaseNumberInput,
  type NumberInputProps as BaseNumberInputProps,
  type NumberInputRef,
} from 'nsh/base';

import { disabledClass } from '../../lib/ui/feedback';
import {
  fieldCornerClass,
  fieldDrawn,
  fieldEdgeClass,
  wellEdgeClasses,
} from '../../lib/ui/field-edge';
import { fieldLook as fieldWellLook, fieldSize } from '../../lib/ui/field-look';
import {
  controlAccessibilityState,
  joinFieldState,
  useFieldControl,
} from '../../lib/ui/field-state';
import {
  ChevronDown,
  ChevronUp,
  Icon,
  type IconNode,
  Minus,
  Plus,
} from '../../lib/ui/icons';
import { inkClass, joinClass, strokeWidthClass } from '../../lib/ui/look';
import { motionClass } from '../../lib/ui/motion';
import {
  baseChange,
  type ChangeDetails,
  createControllable,
} from '../../lib/ui/state';
import { colors, control, stroke, terminal } from '../../lib/ui/theme';
import { type Live, pointer } from '../../lib/ui/utils';

/**
 * `nsh/base`'s NumberInput in the look of `numberInputClasses` / `numberInputSteps`. Every base
 * prop passes through; `class`, `inputStyle` and the step props go over the look's.
 */
export type NumberInputProps = Omit<
  BaseNumberInputProps,
  'readonly' | 'onChange'
> & {
  /**
   * The number changed: the number now (`null` while the field reads as none), and why —
   * `reason: "none"` for the typing, stepping or leaving `nsh/base` reports without a reason. The
   * app's `value` makes it controlled; without one the field keeps the number itself, from
   * `defaultValue`.
   */
  onValueChange?: (value: number | null, details: ChangeDetails) => void;
  /** The number is not the user's to change: it lies flat, its steps too. */
  readOnly?: boolean;
  /** The id a `Label htmlFor` or a `FieldLabel` uses to focus this number field. */
  id?: string;
  /** Default `pair`: chevrons at the end. `split`: − before the field and + after it. `nsh/base`
   * reads where its step buttons sit when it makes the field, so changing this rebuilds the field:
   * its text and focus start over.
   * @default "pair"
   */
  steps?: 'split' | 'pair';
  /** Edged in the danger tone, its focus edge too. A wrapping `Field` is invalid too.
   * @default false
   */
  invalid?: boolean;
};

/** A number field with step buttons. */
export function NumberInput(props: NumberInputProps) {
  const [, rest] = split(props, [
    'id',
    'ref',
    'steps',
    'invalid',
    'readOnly',
    'class',
    'style',
    'hoverStyle',
    'focusWithinStyle',
    'disabledStyle',
    'onFocus',
    'onBlur',
    'value',
    'defaultValue',
    'onValueChange',
    'inputStyle',
    'inputClass',
    'controlsRight',
    'controlsClass',
    'decrementButtonClass',
    'incrementButtonClass',
    'decrementButton',
    'incrementButton',
    'accessibilityLabel',
    'accessibilityDescribedBy',
    'accessibilityState',
  ]);
  const number = createControllable<number | null>({
    get value() {
      return props.value;
    },
    defaultValue: props.defaultValue ?? null,
    onValueChange: (value, details) => props.onValueChange?.(value, details),
  });
  const focused = signal(false);
  const field = joinFieldState({
    invalid: () => !!props.invalid,
    disabled: () => !!props.disabled,
  });
  const fieldRef = signal<NumberInputRef | undefined>(undefined);
  // A `FieldLabel` or a `Label htmlFor` names it; the app's own name wins.
  const control = useFieldControl(props, {
    focus: () => {
      if (!field.disabled()) fieldRef()?.focus();
    },
  });
  const invalid = field.invalid;
  const look = numberInputLook({
    invalid,
    disabled: field.disabled,
    focused: () => focused(),
  });
  const kind = () => props.steps ?? 'pair';
  // `nsh/base` reads `controlsRight`, and gathers the steppers it draws, when it makes the field,
  // so a `steps` set after mount cannot move them. The two layouts are rows of their own, keyed by
  // the layout: a change retires the old field and makes the one asked for, which starts from the
  // number this component holds (this layer's value, not a base field's own state).
  const pairSteps = numberInputSteps({ kind: () => 'pair' });
  const splitSteps = numberInputSteps({ kind: () => 'split' });
  const fieldNode = (buttons: ReturnType<typeof numberInputSteps>) => (
    <BaseNumberInput
      {...rest}
      readonly={props.readOnly}
      ref={(view) => {
        fieldRef.set(view);
        if (typeof props.ref === 'function') props.ref(view);
      }}
      disabled={field.disabled()}
      value={number.value()}
      onChange={(event) => number.setValue(event.value, baseChange())}
      accessibilityLabel={control.label()}
      accessibilityDescribedBy={control.describedBy()}
      accessibilityState={controlAccessibilityState(field, props)}
      onFocus={() => {
        focused.set(true);
        props.onFocus?.();
      }}
      onBlur={() => {
        focused.set(false);
        props.onBlur?.();
      }}
      class={joinClass(
        joinClass(look.class, invalid() ? numberInputInvalidClass() : null),
        props.class,
      )}
      style={[look.style ?? null, props.style ?? null]}
      hoverStyle={[look.hoverStyle ?? null, props.hoverStyle ?? null]}
      focusWithinStyle={[
        look.focusWithinStyle ?? null,
        props.focusWithinStyle ?? null,
      ]}
      disabledStyle={[look.disabledStyle ?? null, props.disabledStyle ?? null]}
      inputClass={joinClass(numberInputTextClass(), props.inputClass)}
      inputStyle={[numberInputText(), props.inputStyle ?? null]}
      controlsRight={props.controlsRight ?? buttons.controlsRight}
      controlsClass={props.controlsClass ?? buttons.controlsClass}
      decrementButtonClass={
        props.decrementButtonClass ?? buttons.decrementButtonClass
      }
      incrementButtonClass={
        props.incrementButtonClass ?? buttons.incrementButtonClass
      }
      decrementButton={props.decrementButton ?? buttons.decrementButton}
      incrementButton={props.incrementButton ?? buttons.incrementButton}
    />
  );
  return (
    <Each of={[kind()]} key={(step) => step}>
      {(step) => fieldNode(step() === 'split' ? splitSteps : pairSteps)}
    </Each>
  );
}

// Private number-input primitives.

/** The step buttons' feedback: lit under the pointer, darker while pressed, faded where a step does nothing.
 * Their wash is the neutral one (`muted`, then the control surface), not the accent: a glyph's ink is
 * a prop (a node strokes on a canvas) and cannot follow a state class, so it keeps the muted ink it
 * is drawn for and the fill behind it stays a ground `muted-foreground` is read on. */
const stepPress = () =>
  terminal
    ? `justify-center ${disabledClass()}`
    : `items-center justify-center ${motionClass('colors')} enabled:hover:bg-muted active:bg-secondary ${disabledClass()}`;

/**
 * A number input's parts as classes (`NumberInput`'s `class` and its
 * buttons'): `frame` the well (32 high with a pointer, 44 on a touch
 * screen; a stronger edge under the pointer, the focus edge while its field
 * edits), `stepBefore` / `stepAfter` − before the field and + after it,
 * `pair` / `pairButton` the increment over the decrement at the well's end.
 * `width` is a button's width class (`w-8`). In a terminal the input is one band
 * a row high, its steppers at the band's end.
 */
const numberInputClasses = {
  /** The well: its corners and edge are the theme's field, read where it is drawn. */
  get frame(): string {
    if (terminal) return numberInputInvalidFrame(true);
    const field = fieldDrawn(control('field'));
    return [
      // density: the field's well, 32 points high with a pointer and 44 on touch (`fieldSize`).
      pointer ? 'h-8' : 'h-11',
      fieldCornerClass(field),
      'flex-row items-stretch overflow-hidden',
      fieldEdgeClass(field),
      wellEdgeClasses({
        rest: 'border-input',
        hover: true,
        hoverVariant: 'enabled:hover',
      }),
    ].join(' ');
  },
  /** The well while a `Field` rejects its value: the danger edge and focus ring. */
  get invalidFrame(): string {
    return numberInputInvalidFrame(false);
  },
  get press(): string {
    return stepPress();
  },
  stepBefore: (width: string) =>
    `${width} ${stepPress()} ${strokeWidthClass('right', stroke.hairline)} border-line`,
  stepAfter: (width: string) =>
    `${width} ${stepPress()} ${strokeWidthClass('left', stroke.hairline)} border-line`,
  pair: (width: string) =>
    `${width} ${strokeWidthClass('left', stroke.hairline)} border-line`,
  pairButton: (top: boolean) =>
    `flex-1 ${stepPress()}${top ? ` ${strokeWidthClass('bottom', stroke.hairline)} border-line` : ''}`,
};

// Private helpers & looks

/**
 * A number input's frame props (`style`, `hoverStyle`, `focusWithinStyle`, `disabledStyle`, and
 * `class` in a terminal): aligns the well with the field's recipe so step buttons share the theme's
 * field fill, corners, edge widths, and smooth focus halo.
 */
function numberInputLook(o?: {
  invalid?: Live<boolean>;
  disabled?: Live<boolean>;
  focused?: Live<boolean>;
}) {
  if (terminal) return terminalNumberLook();
  return fieldWellLook({
    invalid: o?.invalid,
    disabled: o?.disabled,
    focused: o?.focused,
    style: () => ({
      height: fieldSize.height,
      alignItems: 'stretch',
      overflow: 'hidden',
    }),
  });
}

/** A number input's danger frame: its rest edge in the theme's destructive role, its focus ring destructive too. */
function numberInputInvalidFrame(term: boolean): string {
  return term
    ? `h-4 flex-row items-stretch pl-2 border-destructive ${disabledClass()}`
    : wellEdgeClasses({ rest: 'border-destructive', invalid: true });
}

/** The danger frame appended to a number input's own classes (the terminal draws the whole frame). */
function numberInputInvalidClass(): string {
  return terminal
    ? numberInputInvalidFrame(true)
    : numberInputInvalidFrame(false);
}

/** A number input's field (`inputStyle`): the label size, tabular figures; at the end of a terminal's band, as a column of numbers reads. Its ink is `numberInputTextClass`. */
function numberInputText(): InputStyle {
  return {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 8,
    fontSize: fieldSize.font,
    placeholderColor: colors.mutedForeground,
    fontVariant: ['tabular-nums'],
    ...terminalNumberAlign(),
  };
}

/** A number input's ink as a class, on the input's own text (`inputClass`), so an app's class restyles it. */
function numberInputTextClass(): string {
  return inkClass(colors.foreground);
}

/** A step glyph's ink as a class, on the text. */
function numberStepGlyphClass(): string {
  return inkClass(colors.mutedForeground);
}

/** A step button's glyph: the icon in the muted text color; a terminal's text glyph. */
function NumberStep(props: { icon: IconNode; size: number }) {
  const glyph = terminalStepGlyph(props.icon);
  if (glyph) return <Text class={numberStepGlyphClass()}>{glyph}</Text>;
  return (
    <Icon icon={props.icon} size={props.size} tint={colors.mutedForeground} />
  );
}

/**
 * A number input's step buttons (spread them on `NumberInput`): − before
 * the field and + after it (`split`), or a pair of chevrons at the well's
 * end (`pair`); in a terminal always − and + at the band's end, each in a
 * slot of three Cells. The getters read the current `kind` and the theme,
 * so a changed `steps` prop or a theme switch redraws the buttons.
 */
function numberInputSteps(o: { kind: () => 'split' | 'pair' }) {
  if (terminal) return terminalNumberSteps();
  // Upstream's widths: a pair of chevrons sits in a narrower lane (`w-6` / `w-9`) than a − and
  // + either side of the field (`w-8` / `w-11`).
  // density: NSH's `el-number-input` demo, 24 / 36 for a pair and 32 / 44 for − and +; no
  // `metrics.height` step is 24/36 and the field's own step is 28/40.
  const width = () => {
    const lanes =
      o.kind() === 'pair'
        ? { desktop: 'w-6', touch: 'w-9' }
        : { desktop: 'w-8', touch: 'w-11' };
    return pointer ? lanes.desktop : lanes.touch;
  };
  // density: a step's glyph, 14 with a pointer and 16 on touch; no `iconSize` step is 14.
  const glyphSize = () => (pointer ? 14 : 16);
  // A chevron at a plus's size reads larger: the pair's glyphs are two points smaller.
  const chevron = () => glyphSize() - 2;
  return {
    get controlsRight(): boolean | undefined {
      return o.kind() === 'pair' ? true : undefined;
    },
    get controlsClass(): string | undefined {
      return o.kind() === 'pair' ? numberInputClasses.pair(width()) : undefined;
    },
    get decrementButtonClass(): string {
      return o.kind() === 'pair'
        ? numberInputClasses.pairButton(false)
        : numberInputClasses.stepBefore(width());
    },
    get incrementButtonClass(): string {
      return o.kind() === 'pair'
        ? numberInputClasses.pairButton(true)
        : numberInputClasses.stepAfter(width());
    },
    get decrementButton() {
      return (
        <If
          when={o.kind() === 'pair'}
          else={<NumberStep icon={Minus} size={glyphSize()} />}
        >
          <NumberStep icon={ChevronDown} size={chevron()} />
        </If>
      );
    },
    get incrementButton() {
      return (
        <If
          when={o.kind() === 'pair'}
          else={<NumberStep icon={Plus} size={glyphSize()} />}
        >
          <NumberStep icon={ChevronUp} size={chevron()} />
        </If>
      );
    },
  };
}

// Terminal

/** A step button's text glyph in a terminal, which draws no icons. */
const stepGlyphs = new Map<IconNode, string>([
  [Plus, '+'],
  [Minus, '−'],
]);

/** A step button's text glyph in a terminal, which draws no icons. */
function terminalStepGlyph(icon: IconNode): string | undefined {
  return terminal ? stepGlyphs.get(icon) : undefined;
}

/** The band's ground, which a class cannot name (`colors.field` became the field's recipe). */
function terminalNumberLook() {
  return {
    get class(): string {
      return numberInputClasses.frame;
    },
    get style(): ViewStyle {
      return { backgroundColor: control('field').face };
    },
    hoverStyle: undefined as ViewStyle | undefined,
    focusWithinStyle: undefined as ViewStyle | undefined,
    disabledStyle: undefined as ViewStyle | undefined,
  };
}

/** At the end of a terminal's band, as a column of numbers reads. */
function terminalNumberAlign(): InputStyle {
  return terminal ? { textAlign: 'right' as const } : {};
}

/** In a terminal, − and + at the band's end, each in a slot of three Cells. */
function terminalNumberSteps() {
  // density: a step's glyph, 14 with a pointer and 16 on touch; no `iconSize` step is 14.
  const glyphSize = pointer ? 14 : 16;
  return {
    get controlsRight(): boolean {
      return true;
    },
    get controlsClass(): string {
      return 'flex-row';
    },
    get decrementButtonClass(): string {
      return `w-6 shrink-0 flex-row items-center ${stepPress()}`;
    },
    get incrementButtonClass(): string {
      return `w-6 shrink-0 flex-row items-center ${stepPress()}`;
    },
    decrementButton: <NumberStep icon={Minus} size={glyphSize} />,
    incrementButton: <NumberStep icon={Plus} size={glyphSize} />,
  };
}
