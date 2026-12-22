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
import {
  fieldLook as fieldWellLook,
  fieldPadStep,
  type FieldSize,
  fieldSize,
  type FieldVariant,
} from '../../lib/ui/field-look';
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
import {
  inkClass,
  joinClass,
  PLACEHOLDER_ALPHA,
  strokeWidthClass,
} from '../../lib/ui/look';
import { motionClass } from '../../lib/ui/motion';
import { tabularNumerals } from '../../lib/ui/numerals';
import {
  baseChange,
  type ChangeDetails,
  createControllable,
} from '../../lib/ui/state';
import { alpha, colors, control, stroke, terminal } from '../../lib/ui/theme';
import { type Live, pointer, read } from '../../lib/ui/utils';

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
  /** The field's step: `sm`, `md` or `lg`, matching a `Button` of the same size.
   * @default "md"
   */
  size?: FieldSize;
  /** The field's variant, as `Input`'s: `default` the field's fill and edge, `soft` a faint fill
   * without a resting edge, `ghost` neither until the keys are in it.
   * @default "default"
   */
  variant?: FieldVariant;
};

/** A number field with step buttons. */
export function NumberInput(props: NumberInputProps) {
  const [, rest] = split(props, [
    'id',
    'ref',
    'steps',
    'invalid',
    'size',
    'variant',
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
    'controlsStyle',
    'decrementButtonClass',
    'incrementButtonClass',
    'decrementButtonStyle',
    'incrementButtonStyle',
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
    variant: () => props.variant,
    invalid,
    disabled: field.disabled,
    focused: () => focused(),
    size: () => props.size,
  });
  const kind = () => props.steps ?? 'pair';
  // `nsh/base` reads `controlsRight`, and gathers the steppers it draws, when it makes the field,
  // so a `steps` set after mount cannot move them. The two layouts are rows of their own, keyed by
  // the layout: a change retires the old field and makes the one asked for, which starts from the
  // number this component holds (this layer's value, not a base field's own state).
  const pairSteps = numberInputSteps({ kind: () => 'pair' });
  const splitSteps = numberInputSteps({ kind: () => 'split' });
  const fieldNode = (
    buttons: ReturnType<typeof numberInputSteps>,
    pair: boolean,
  ) => {
    const lane = numberInputPairLook(pair);
    return (
      <BaseNumberInput
        {...rest}
        readonly={props.readOnly}
        ref={(view) => {
          fieldRef.set(view);
          if (typeof props.ref === 'function') props.ref(view);
        }}
        disabled={field.disabled()}
        value={number.value()}
        onChange={(event) => {
          // `nsh/base`'s step buttons never take the focus (so a touch brings up no keyboard). With
          // a pointer a step press focuses the field, as a desktop number box's spin buttons do: the
          // well shows its focus edge and the arrow keys go on stepping. Only a step changes the
          // value of a field that is not focused.
          if (pointer && !focused() && !field.disabled()) fieldRef()?.focus();
          number.setValue(event.value, baseChange());
        }}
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
          joinClass(
            look.class,
            invalid() && !field.disabled() ? numberInputInvalidClass() : null,
          ),
          props.class,
        )}
        style={[look.style ?? null, lane.field, props.style ?? null]}
        hoverStyle={[look.hoverStyle ?? null, props.hoverStyle ?? null]}
        focusWithinStyle={[
          look.focusWithinStyle ?? null,
          props.focusWithinStyle ?? null,
        ]}
        disabledStyle={props.disabledStyle ?? null}
        inputClass={joinClass(numberInputTextClass(), props.inputClass)}
        inputStyle={[numberInputText(props.size), props.inputStyle ?? null]}
        controlsRight={props.controlsRight ?? buttons.controlsRight}
        controlsClass={props.controlsClass ?? buttons.controlsClass}
        controlsStyle={[lane.controls, props.controlsStyle ?? null]}
        decrementButtonClass={
          props.decrementButtonClass ?? buttons.decrementButtonClass
        }
        incrementButtonClass={
          props.incrementButtonClass ?? buttons.incrementButtonClass
        }
        decrementButtonStyle={[lane.button, props.decrementButtonStyle ?? null]}
        incrementButtonStyle={[lane.button, props.incrementButtonStyle ?? null]}
        decrementButton={props.decrementButton ?? buttons.decrementButton}
        incrementButton={props.incrementButton ?? buttons.incrementButton}
      />
    );
  };
  return (
    <Each of={[kind()]} key={(step) => step}>
      {(step) =>
        fieldNode(
          step() === 'split' ? splitSteps : pairSteps,
          step() === 'pair',
        )
      }
    </Each>
  );
}

// Private number-input primitives.

/** The step buttons' feedback: lit under the pointer, darker while pressed, faded where a step does nothing.
 * Their wash is the page's ink thinned over the well's face (`foreground/6`, then `/10`), not the
 * accent and not an opaque fill: the well's own face changes under the pointer (a theme such as WinUI
 * lightens it), so an opaque `muted` could read darker than the face around it. A glyph's ink is a
 * prop (a node strokes on a canvas) and cannot follow a state class, so it keeps the muted ink it
 * is drawn for. */
const stepPress = () =>
  terminal
    ? `justify-center ${disabledClass()}`
    : `items-center justify-center ${motionClass('colors')} enabled:hover:bg-foreground/6 enabled:active:bg-foreground/10 ${disabledClass()}`;

/** The rule between a step and the field: the page's ink thinned, so it reads over the well's face
 * at rest and under the pointer alike (`line` is an opaque grey a lit face can match). */
const DIVIDER = 'border-foreground/10';

/**
 * A number input's parts as classes (`NumberInput`'s `class` and its
 * buttons'): `frame` the well (the theme's field height; a stronger edge under
 * the pointer, the focus edge while its field edits), `stepBefore` / `stepAfter` − before the
 * field and + after it,
 * `pair` / `pairButton` the increment over the decrement at the well's end.
 * `width` is a button's width class (`w-8`). In a terminal the input is one band
 * a row high, its steppers at the band's end.
 */
const numberInputClasses = {
  /** The well: its corners and edge are the theme's field, read where it is drawn. */
  frame(size: FieldSize = 'md'): string {
    if (terminal) return numberInputTerminalFrame();
    const field = fieldDrawn(control('field'));
    return [
      `min-h-[${fieldSize(size).height}px]`,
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
  stepBefore: (width: string) =>
    `${width} ${stepPress()} ${strokeWidthClass('right', stroke.hairline)} ${DIVIDER}`,
  stepAfter: (width: string) =>
    `${width} ${stepPress()} ${strokeWidthClass('left', stroke.hairline)} ${DIVIDER}`,
  pair: (width: string) =>
    `min-h-0 ${width} ${strokeWidthClass('left', stroke.hairline)} ${DIVIDER}`,
  pairButton: (top: boolean) =>
    `min-h-0 flex-1 ${stepPress()}${top ? ` ${strokeWidthClass('bottom', stroke.hairline)} ${DIVIDER}` : ''}`,
};

// Private helpers & looks

/** The pair layout's overlay styles: lanes and zero minimums in a non-terminal field, none in the terminal or split. */
function numberInputPairLook(pair: boolean): {
  readonly field: ViewStyle | null;
  readonly controls: ViewStyle | null;
  readonly button: ViewStyle | null;
} {
  const none = { field: null, controls: null, button: null };
  if (terminal || !pair) return none;
  return {
    field: { position: 'relative', paddingEnd: pairLane() },
    controls: { position: 'absolute', top: 0, bottom: 0, end: 0, minHeight: 0 },
    button: { minHeight: 0 },
  };
}

/**
 * A number input's frame props (`style`, `hoverStyle`, `focusWithinStyle`, `disabledStyle`, and
 * `class` in a terminal): aligns the well with the field's recipe so step buttons share the theme's
 * field fill, corners, edge widths, and smooth focus halo.
 */
function numberInputLook(o?: {
  variant?: Live<FieldVariant | undefined>;
  invalid?: Live<boolean>;
  disabled?: Live<boolean>;
  focused?: Live<boolean>;
  size?: Live<FieldSize | undefined>;
}) {
  if (terminal) return terminalNumberLook(o);
  return fieldWellLook({
    variant: o?.variant,
    invalid: o?.invalid,
    disabled: o?.disabled,
    focused: o?.focused,
    style: () => ({
      minHeight: fieldSize(read(o?.size)).height,
      alignItems: 'stretch',
      overflow: 'hidden',
    }),
  });
}

/** A number input's ordinary terminal frame: one band a row high. */
function numberInputTerminalFrame(): string {
  return `h-4 flex-row items-stretch pl-2 ${disabledClass()}`;
}

/** A number input's danger frame: its rest edge in the theme's destructive role, its focus ring destructive too. */
function numberInputInvalidFrame(term: boolean): string {
  return term
    ? `${numberInputTerminalFrame()} border-destructive`
    : wellEdgeClasses({ rest: 'border-destructive', invalid: true });
}

/** The danger frame appended to a number input's own classes (the terminal draws the whole frame). */
function numberInputInvalidClass(): string {
  return numberInputInvalidFrame(terminal);
}

/** A number input's field (`inputStyle`): the label size, tabular figures; at the end of a terminal's band, as a column of numbers reads. Its ink is `numberInputTextClass`. */
function numberInputText(size?: FieldSize): InputStyle {
  const metrics = fieldSize(size);
  return {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 8 + fieldPadStep(size),
    fontSize: metrics.font,
    placeholderColor: alpha(colors.mutedForeground, PLACEHOLDER_ALPHA),
    ...terminalNumberAlign(),
  };
}

/** A number input's ink as a class, on the input's own text (`inputClass`), so an app's class restyles it. */
function numberInputTextClass(): string {
  return joinClass(inkClass(colors.foreground), tabularNumerals);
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
/** The pair's lane, in points: the chevrons' column (`w-6` / `w-9`), which the field's text keeps
 * clear of as the column overlays the field's end. */
const pairLane = () => (pointer ? 24 : 36);

function numberInputSteps(o: { kind: () => 'split' | 'pair' }) {
  // The terminal always draws − and + at the band's end, its own element tree.
  if (terminal) return terminalNumberSteps();
  // Upstream's widths: a pair of chevrons sits in a narrower lane (`w-6` / `w-9`) than a − and
  // + either side of the field (`w-8` / `w-11`).
  // density: NSH's `el-number-input` demo, 24 / 36 for a pair and 32 / 44 for − and +; no
  // `metrics.height` step is 24/36 and the field's own step is 28/40.
  const width = () =>
    o.kind() === 'pair' ? `w-[${pairLane()}px]` : pointer ? 'w-8' : 'w-11';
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

/** The band's frame in the terminal, sharing `fieldLook`'s variants and states. */
function terminalNumberLook(o?: {
  variant?: Live<FieldVariant | undefined>;
  invalid?: Live<boolean>;
  disabled?: Live<boolean>;
  focused?: Live<boolean>;
  size?: Live<FieldSize | undefined>;
}) {
  if ((read(o?.variant) ?? 'default') === 'default') {
    return {
      get class(): string {
        return numberInputClasses.frame(read(o?.size));
      },
      get style(): ViewStyle {
        return { backgroundColor: control('field').face };
      },
      hoverStyle: undefined as ViewStyle | undefined,
      focusWithinStyle: undefined as ViewStyle | undefined,
    };
  }
  const look = fieldWellLook({
    variant: o?.variant,
    invalid: o?.invalid,
    disabled: o?.disabled,
    focused: o?.focused,
    size: o?.size,
    style: () => ({ alignItems: 'stretch', overflow: 'hidden' }),
  });
  return {
    get class(): string {
      return joinClass(numberInputTerminalFrame(), look.class) ?? '';
    },
    get style(): ViewStyle {
      return look.style;
    },
    get hoverStyle(): ViewStyle | undefined {
      return look.hoverStyle;
    },
    get focusWithinStyle(): ViewStyle | undefined {
      return look.focusWithinStyle;
    },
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
  const stepClass = () => `w-6 shrink-0 flex-row items-center ${stepPress()}`;
  return {
    get controlsRight(): boolean {
      return true;
    },
    get controlsClass(): string {
      return 'flex-row';
    },
    get decrementButtonClass(): string {
      return stepClass();
    },
    get incrementButtonClass(): string {
      return stepClass();
    },
    decrementButton: <NumberStep icon={Minus} size={glyphSize} />,
    incrementButton: <NumberStep icon={Plus} size={glyphSize} />,
  };
}
