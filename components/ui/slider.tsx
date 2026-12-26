// Choosing a number or a range by dragging.

import type { TextStyle, ViewStyle } from 'nsh';
import { context, effect, signal, split, Text, View } from 'nsh';
import {
  Slider as BaseSlider,
  type SliderProps as BaseSliderProps,
  type SliderRef,
  type SliderValue as BaseSliderValue,
} from 'nsh/base';

import { disabledClass, focusRingClass } from '../../lib/ui/feedback';
import { joinFieldState, useFieldControl } from '../../lib/ui/field-state';
import { impactHaptic, selectionHaptic } from '../../lib/ui/haptics';
import { inkClass, joinClass, lookClasses } from '../../lib/ui/look';
import { motionClass } from '../../lib/ui/motion';
import { formatNumber } from '../../lib/ui/number-format';
import {
  baseChange,
  type ChangeDetails,
  createControllable,
} from '../../lib/ui/state';
import {
  alpha,
  colors,
  control,
  EDGE_WIDTH,
  feedback,
  font,
  outerEdge,
  stroke,
  tier,
} from '../../lib/ui/theme';
import { tabularNumerals } from '../../lib/ui/typography';

/** A slider's value: one number, or a range's two (`value`, `onValueChange`), from `nsh/base`. */
export type SliderNumbers = BaseSliderValue;

/**
 * `nsh/base`'s Slider on the theme's slider recipe, with `sliderFill` for a run of your own.
 * Every base prop passes through; the look's classes / styles are defaults the caller can override.
 * Put a {@link SliderValue} among its children to print the value beside the track.
 *
 * `Value` is the shape the app's own value has: `number` for a single slider, `[number, number]` for
 * a range. The shell is generic over it, so `value`, `defaultValue` and both callbacks agree:
 * `onValueChange` hands back the shape the app gave, never a cast.
 */
export type SliderProps<Value extends SliderNumbers = SliderNumbers> = Omit<
  BaseSliderProps,
  'value' | 'defaultValue' | 'onChange' | 'onChangeEnd'
> & {
  /** The id a `Label htmlFor` or a `FieldLabel` uses to focus this slider. */
  id?: string;
  /** The value (controlled): a number, or `[start, end]` for a range with two thumbs. The app
   * owns it and sets the one `onValueChange` reports; without it the slider keeps its own, from
   * `defaultValue`. Shown held to `min` and `max`, a range's ends in order.
   */
  value?: Value | null;
  /** The value at first, while `value` is not set (default `0`). */
  defaultValue?: Value;
  /** Runs while the value changes, with every step of a drag or a key. `details.reason` is `"none"`:
   * `nsh/base` reports the value, not why it moved (a press on the track, a drag, a key or a screen
   * reader's step read alike).
   */
  onValueChange?: (value: Value, details: ChangeDetails) => void;
  /** Runs once an interaction that changed the value ends (the pointer lifts, the key is released),
   * with the value to save. Its `details.reason` is `"none"` too.
   */
  onValueCommit?: (value: Value, details: ChangeDetails) => void;
};

/** A slider on the shared `track` and the primary fill. */
export function Slider<Value extends SliderNumbers = SliderNumbers>(
  props: SliderProps<Value>,
) {
  const [, rest] = split(props, [
    'id',
    'axis',
    'disabled',
    'ref',
    'class',
    'trackClass',
    'indicatorClass',
    'indicatorStyle',
    'rangeClass',
    'rangeStyle',
    'thumbClass',
    'thumbStyle',
    'style',
    'children',
    'value',
    'defaultValue',
    'onValueChange',
    'onValueCommit',
    'renderThumb',
    'accessibilityLabel',
  ]);
  const vertical = () => props.axis === 'vertical';
  const field = joinFieldState({ disabled: () => !!props.disabled });
  const fieldRef = signal<SliderRef | undefined>(undefined);
  // A `FieldLabel` or a `Label htmlFor` names it; the app's own name wins.
  const fieldControl = useFieldControl(props, {
    focus: () => {
      if (!field.disabled()) fieldRef()?.focus();
    },
  });
  const step = () => props.step ?? 1;
  const stepIndex = (value: number) =>
    Math.round((value - (props.min ?? 0)) / step());
  const indices = (value: SliderNumbers): number[] =>
    Array.isArray(value) ? value.map(stepIndex) : [stepIndex(value)];
  const baseline = (): SliderNumbers => props.value ?? props.defaultValue ?? 0;
  // The value the slider holds: the app's, or its own from `defaultValue` while `value` is not set.
  const slider = createControllable<SliderNumbers>({
    get value() {
      // `null` reads as left out; the app's shape comes back through `onValueChange`.
      return (props.value ?? undefined) as SliderNumbers | undefined;
    },
    defaultValue: props.defaultValue ?? 0,
    // The app's callback takes the shape it gave (`Value`); `nsh/base` reports that same shape.
    onValueChange: (value, details) =>
      props.onValueChange?.(value as Value, details),
  });
  const lastIndices = signal<number[]>(indices(baseline()));
  const min = () => props.min ?? 0;
  const max = () => props.max ?? 100;
  const atEnd = (value: SliderNumbers): boolean =>
    Array.isArray(value)
      ? value[0] <= min() || value[value.length - 1] >= max()
      : value <= min() || value >= max();
  const lastAtEnd = signal(atEnd(baseline()));
  // A value the app sets itself, at any time, is only a new baseline: no feedback for it.
  effect(() => {
    lastIndices.set(indices(baseline()));
    lastAtEnd.set(atEnd(baseline()));
  });
  // One tick per step the user crosses; a free slider has no steps, so it ticks when the
  // user's change ends instead of on every pointer move.
  const change: NonNullable<BaseSliderProps['onChange']> = (event) => {
    if (!field.disabled()) {
      if (step() !== 0) {
        const next = indices(event.value);
        let crossed = 0;
        for (let i = 0; i < next.length; i++) {
          crossed = Math.max(
            crossed,
            Math.abs(next[i] - (lastIndices()[i] ?? next[i])),
          );
        }
        if (props.value == null) lastIndices.set(next);
        for (let i = 0; i < crossed; i++) selectionHaptic();
      }
      const end = atEnd(event.value);
      if (end && !lastAtEnd()) impactHaptic('light');
      if (props.value == null) lastAtEnd.set(end);
    }
    slider.setValue(event.value, baseChange());
  };
  const changeEnd: NonNullable<BaseSliderProps['onChangeEnd']> = (event) => {
    if (!field.disabled() && step() === 0) selectionHaptic();
    props.onValueCommit?.(event.value as Value, baseChange());
  };
  // Read once (a child that changes arrives as a function, drawn as given). The value column is
  // there when a child is: a `SliderValue`, or a readout of the app's own. `nsh/base` draws its
  // children outside this component's context — a `SliderValue` there reads none — so the shell
  // is ours and the readout sits beside the base slider, under the `Slider` itself.
  const look = sliderLook({ vertical });
  return (
    <SliderContext.Provider value={{ value: () => slider.value(), vertical }}>
      <View
        class={joinClass(look.class, props.class)}
        style={props.style ?? null}
      >
        <BaseSlider
          {...rest}
          value={slider.value()}
          onChange={change}
          onChangeEnd={changeEnd}
          renderThumb={(thumb) => <>{props.renderThumb?.(thumb)}</>}
          ref={(view) => {
            fieldRef.set(view);
            if (typeof props.ref === 'function') props.ref(view);
          }}
          axis={props.axis}
          disabled={field.disabled()}
          accessibilityLabel={fieldControl.label()}
          accessibilityDescribedBy={fieldControl.describedBy()}
          class={vertical() ? undefined : 'flex-1'}
          trackClass={joinClass(look.trackClass, props.trackClass)}
          indicatorClass={joinClass(look.indicatorClass, props.indicatorClass)}
          indicatorStyle={[look.indicatorStyle, props.indicatorStyle ?? null]}
          rangeClass={joinClass(look.rangeClass, props.rangeClass)}
          // The run's own edges (a span that starts later) are style, so a caller's `rangeStyle`
          // can place a run nsh would otherwise size itself, and it wins where the two name the
          // same edge.
          rangeStyle={[look.rangeStyle, props.rangeStyle ?? null]}
          thumbClass={joinClass(look.thumbClass, props.thumbClass)}
          thumbStyle={[look.thumbStyle, props.thumbStyle ?? null]}
        />
        {props.children}
      </View>
    </SliderContext.Provider>
  );
}

/** What a `SliderValue` reads from its `Slider`. */
type SliderContextValue = {
  value: () => SliderNumbers;
  vertical: () => boolean;
};

const SliderContext = context<SliderContextValue | null>(null);

/**
 * The slider's value, among the `Slider`'s children: beside a horizontal track, or above a vertical
 * one. `format` prints each number (`(value) => `${value}%``); a range formats each end and joins
 * them with an en dash.
 */
export function SliderValue(props: {
  /** How each number reads, over its form in the user's language (`0.5`, `0,5`). */
  format?: (value: number) => string;
  /** The label's classes, after the column's own (a width, an ink). */
  class?: string | null;
  /** The label's style, over the soft text color it takes. */
  style?: TextStyle;
}) {
  const ctx = SliderContext();
  // The horizontal column keeps its 42-point width. A vertical readout is only as wide as
  // its digits and sits centered over the track.
  const column = () =>
    `${
      ctx?.vertical()
        ? `text-center font-mono text-[${font.size('caption')}px] leading-none ${tabularNumerals}`
        : sliderValueClass()
    } ${sliderValueInk()}`;
  return (
    <Text class={joinClass(column(), props.class)} style={props.style ?? null}>
      {/* Read in the binding, so the label follows a value the app changes. */}
      {() => {
        const value = ctx?.value();
        if (value === undefined) return '';
        const one = (n: number) =>
          props.format ? props.format(n) : formatNumber(n);
        return Array.isArray(value) ? value.map(one).join('–') : one(value);
      }}
    </Text>
  );
}

// The look the shell wears: not exported, as no caller paints a slider of its own. `sliderFill` is
// the one part a caller spreads, for a run that starts past the track's start.

/**
 * Default vertical slider track length per tier. The theme's slider recipe states the track's
 * thickness and corners, not its length (a horizontal one takes the width it is given), so a
 * vertical slider stands this tall; an app that wants another length sets the track's
 * `trackStyle={{ height }}`, which goes over this.
 */
const VERTICAL_LENGTH = { pointer: 128, touch: 144 } as const;

/** The thumb a slider draws: the theme's `slider` recipe. Its groove is `control("track")`. */
const slots = () => control('slider');

/** Options of `sliderLook`. */
interface SliderLookOptions {
  /** A vertical slider: rotated track, and a band as tall as the thumb. */
  vertical: () => boolean;
}

/**
 * A `Slider`'s parts: its thumb from the theme's `slider` recipe (size and its pressed size), its
 * groove from the shared `track` (thickness, band, fill and edge).
 */
function sliderLook(o: SliderLookOptions) {
  const fade = () => motionClass(['opacity', 'transform']);

  /**
   * The thumb's own paint: its fill, edge and radius as classes (`thumbClass`), its size and its
   * shadow as style — the shadow is what a pointer over it and a drag do not change.
   */
  const thumbPaint = (): ViewStyle => {
    const h = slots();
    const dot = control('dot');
    if (dot.color !== null)
      return {
        width: h.thumbWidth,
        height: h.thumbHeight,
        backgroundColor: dot.color,
        borderColor: h.thumbStyle.backgroundColor,
        boxShadow: outerEdge(
          h.thumbEdgeColor ?? undefined,
          h.thumbShadow,
          EDGE_WIDTH,
        ),
      };
    const vertical = o.vertical();
    const width = vertical ? h.thumbHeight : h.thumbWidth;
    const height = vertical ? h.thumbWidth : h.thumbHeight;
    return {
      width,
      height,
      ...h.thumbStyle,
      ...(h.hasThumbEdge
        ? {
            borderWidth: stroke.control,
            borderColor: h.thumbEdgeColor ?? 'transparent',
          }
        : { borderWidth: 0 }),
    };
  };

  return {
    // A vertical value sits above the track (`flex-col-reverse`: the slider is the first child).
    // It does not take `flex-1`: the track keeps the height its band asks for.
    get class(): string | undefined {
      return o.vertical()
        ? 'flex-col-reverse items-center gap-1'
        : 'flex-row items-center gap-2';
    },
    // The band keeps half a thumb free at each end, so the thumb stays inside.
    get trackClass(): string {
      const h = slots();
      const pad = h.thumbWidth / 2;
      const length = VERTICAL_LENGTH[tier];
      const vertical = o.vertical();
      const bandClass = vertical
        ? `w-[${h.band}px] h-[${length}px] items-center py-[${pad}px]`
        : `h-[${h.band}px] justify-center px-[${pad}px]`;
      return [
        bandClass,
        !vertical ? 'flex-1' : '',
        'cursor-pointer',
        fade(),
        `${disabledClass()} disabled:cursor-not-allowed`,
      ]
        .filter(Boolean)
        .join(' ');
    },
    get indicatorClass(): string {
      const h = slots();
      const band = o.vertical()
        ? `w-[${h.height}px] h-full`
        : `h-[${h.height}px]`;
      const r = control('track');
      return [
        `${band} ${grooveCorner()}`,
        lookClasses({ backgroundColor: r.face }).class,
      ]
        .filter(Boolean)
        .join(' ');
    },
    get indicatorStyle(): ViewStyle {
      const r = control('track');
      return r.shadow === undefined ? {} : { boxShadow: r.shadow };
    },
    /** The track's run: the primary along it, edged where the track is graved in. */
    get rangeClass(): string {
      return [grooveCorner(), lookClasses(primaryFill(o.vertical())).class]
        .filter(Boolean)
        .join(' ');
    },
    get rangeStyle(): ViewStyle {
      return lookClasses(primaryFill(o.vertical())).rest ?? {};
    },
    // The keyboard's ring on the thumb that has the focus (`focus-visible:`:
    // not after a press or a drag).
    get thumbClass(): string {
      const h = slots();
      const ring = focusRingClass();
      const corner = `rounded-[${Math.min(h.thumbCorner, h.thumbWidth / 2, h.thumbHeight / 2)}px]`;
      // A press swells the thumb (a touch screen's 24 points reach 32): as a transform, so the
      // thumb grows around its own middle and nothing re-measures the band. Each axis scales from
      // its own resolved pressed size, so a non-uniform one keeps its shape; a vertical slider
      // draws the thumb's height as its width, so the two axes swap with it. `nsh/base` holds
      // `data-dragging` on the thumb from the press (on it or on the track) to the release, which
      // `active:` would miss: a press on the track moves the thumb without touching it.
      const vertical = o.vertical();
      const restW = vertical ? h.thumbHeight : h.thumbWidth;
      const restH = vertical ? h.thumbWidth : h.thumbHeight;
      const pressW = vertical ? h.thumbDraggingHeight : h.thumbDraggingWidth;
      const pressH = vertical ? h.thumbDraggingWidth : h.thumbDraggingHeight;
      const sx = Number((pressW / restW).toFixed(4));
      const sy = Number((pressH / restH).toFixed(4));
      const pressMod =
        sx === 1 && sy === 1
          ? ''
          : sx === sy
            ? `data-dragging:scale-[${sx}]`
            : `data-dragging:scale-x-[${sx}] data-dragging:scale-y-[${sy}]`;
      // A disc with its own dot (WinUI): the disc is the border, the dot is the shared
      // `dot`'s fill. The border is the shared ring, so hover and a drag change it while the
      // dot grows and shrinks inside a disc that stays put. The resting width is a class too: a
      // style outranks a class, so a width in `thumbStyle` would hold against the hover and drag
      // variants.
      const dot = control('dot');
      if (dot.color !== null) {
        return [
          `${corner} border-solid border-[${dot.inset}px]`,
          fade(),
          dot.hover === dot.inset ? '' : `hover:border-[${dot.hover}px]`,
          dot.pressed === dot.inset
            ? ''
            : `data-dragging:border-[${dot.pressed}px]`,
          ring,
          lookClasses(thumbPaint()).class,
        ]
          .filter(Boolean)
          .join(' ');
      }
      // A glass thumb turns clear while it is held (`draggingOpacity`), so the track shows through it.
      const lift =
        h.thumbDraggingOpacity === 1
          ? ''
          : `data-dragging:opacity-[${h.thumbDraggingOpacity}]`;
      return [
        corner,
        fade(),
        pressMod,
        lift,
        ring,
        lookClasses(thumbPaint()).class,
      ]
        .filter(Boolean)
        .join(' ');
    },
    get thumbStyle(): ViewStyle {
      return lookClasses(thumbPaint()).rest ?? {};
    },
  };
}

/**
 * A `Slider`'s fill (`rangeStyle`): the primary's run along the track, a
 * little lighter at the top, edged a shade deeper. `from` and `to` are the
 * two ends, from 0 to 1.
 *
 * When `from` is at or before the track's start, only the color comes back.
 * nsh then sizes the run itself — a single value from the start, a range
 * between the thumbs — and an inline edge would freeze that while a thumb
 * is dragged. When `from` is past the start, the fill's own edges are set
 * too (an equalizer lit from the middle). The two arguments are ordered by
 * `min` / `max`, so a span that reaches back to the start still places
 * itself when the farther end is passed first (`sliderFill(0.5, 0, true)`
 * lights the bottom half of a vertical track).
 */
export function sliderFill(
  from: number,
  to: number,
  vertical = false,
): ViewStyle {
  const color = primaryFill(vertical);
  if (from <= 0) return color;
  return { ...color, ...fillSpan(from, to, vertical) };
}

// Private helpers

/** The value column's label (`<Text class={sliderValueClass()}>`): 42 points, right aligned,
 * monospaced, the caption role's size, its line as tall as its type so it centers on the track. */
const sliderValueClass = () =>
  `w-[42px] text-right font-mono text-[${font.size('caption')}px] leading-none ${tabularNumerals}`;

/** The value label's ink: the soft text color, at the theme's `feedback.passive.valueOpacity`. */
const sliderValueInk = () =>
  inkClass(alpha(colors.foreground, feedback.passive.valueOpacity));

/**
 * The run's paint: the flat color `slider.range` states, else the `fill` recipe's gradient and edge. A vertical track turns the theme's gradient a quarter turn;
 * an edge is drawn at the control stroke width, and no edge sets the width to zero.
 */
function primaryFill(vertical: boolean): ViewStyle {
  const range = control('slider').range;
  if (range !== null) return { backgroundColor: range, borderWidth: 0 };
  const fill = control('fill');
  return {
    ...(fill.gradient === null
      ? {}
      : {
          backgroundImage: vertical
            ? fill.gradient.replace('180deg', '90deg')
            : fill.gradient,
        }),
    ...(fill.edge === null
      ? { borderWidth: 0 }
      : { borderWidth: stroke.control, borderColor: fill.edge }),
  };
}

/** The groove's corner (`track.corner`), at most half its thickness; its run takes the same. */
function grooveCorner(): string {
  return `rounded-[${Math.min(control('track').corner, control('slider').height / 2)}px]`;
}

function fillSpan(from: number, to: number, vertical: boolean): ViewStyle {
  const lo = Math.min(Math.max(from, 0), Math.max(to, 0));
  const hi = Math.max(Math.min(from, 1), Math.min(to, 1));
  const start = `${lo * 100}%` as const;
  const end = `${(1 - hi) * 100}%` as const;
  return vertical
    ? { bottom: start, top: end, left: 0, right: 0 }
    : {
        // physical: a horizontal track measures from the left, not the reading direction.
        left: start,
        right: end,
        top: 0,
        bottom: 0,
      };
}
