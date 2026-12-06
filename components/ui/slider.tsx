// A slider: `Slider`, wearing the private `sliderLook`, with `sliderFill` for a run of your own.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { TextStyle, ViewRef, ViewStyle } from 'nsh';
import { effect, signal, split, Text } from 'nsh';
import {
  Slider as BaseSlider,
  type SliderProps as BaseSliderProps,
  type SliderValue,
} from 'nsh/base';

/** A slider's value: one number, or a range's two (`value`, `onChange`), from `nsh/base`. */
export type { SliderValue } from 'nsh/base';

import { disabledClass, focusRingClass } from '../../lib/ui/feedback';
import { joinFieldState, useFieldControl } from '../../lib/ui/field-state';
import { selectionHaptic } from '../../lib/ui/haptics';
import { motionClass } from '../../lib/ui/motion';
import {
  alpha,
  colors,
  control,
  EDGE_WIDTH,
  feedback,
  fillStyle,
  outerEdge,
  stroke,
  surface,
  tier,
} from '../../lib/ui/theme';
import { joinClass } from '../../lib/ui/utils';

/**
 * `nsh/base`'s Slider on the theme's slider recipe, with `sliderFill` for a run of your own.
 * Every base prop passes through; the look's classes / styles are defaults the caller can override.
 */
export type SliderProps = BaseSliderProps & {
  /** The id a `Label htmlFor` or a `FieldLabel` uses to focus this slider. */
  id?: string;
  /**
   * Lay the value beside a horizontal rail, or above a vertical one: `true` prints it, a function
   * formats it (`(value) => `${value}%``); a range formats each end and joins them with an en dash.
   *
   * @default false
   */
  showValue?: boolean | ((value: number) => string);
  /** Classes of the value label, over the readout `showValue` lays (`children` replaces it whole). */
  valueClass?: string;
  /** The style of the value label, over the soft text color it takes. */
  valueStyle?: TextStyle;
};

/** A slider on the shared rail and citrus fill. */
export function Slider(props: SliderProps) {
  const [, rest] = split(props, [
    'id',
    'showValue',
    'valueClass',
    'valueStyle',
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
    'children',
    'onChange',
    'onChangeEnd',
    'accessibilityLabel',
  ]);
  const vertical = () => props.axis === 'vertical';
  const field = joinFieldState({ disabled: () => !!props.disabled });
  const fieldRef = signal<ViewRef | undefined>(undefined);
  // A `FieldLabel` or a `Label htmlFor` names it; the app's own name wins.
  const control = useFieldControl(props, {
    focus: () => {
      if (!field.disabled()) fieldRef()?.focus();
    },
  });
  const step = () => props.step ?? 1;
  const stepIndex = (value: number) =>
    Math.round((value - (props.min ?? 0)) / step());
  const indices = (value: SliderValue): number[] =>
    Array.isArray(value) ? value.map(stepIndex) : [stepIndex(value)];
  const baseline = (): SliderValue => props.value ?? props.defaultValue ?? 0;
  // A readout on a slider the app does not own follows what the user sets, where `props` cannot.
  const own = signal<SliderValue | undefined>(undefined);
  const lastIndices = signal<number[]>(indices(baseline()));
  // A value the app sets itself, at any time, is only a new baseline: no feedback for it.
  effect(() => {
    lastIndices.set(indices(baseline()));
  });
  // One tick per step the user crosses; a free slider has no steps, so it ticks when the
  // user's change ends instead of on every pointer move.
  const change: NonNullable<SliderProps['onChange']> = (event) => {
    // An uncontrolled slider's readout follows the user, as its value does.
    if (props.value == null) own.set(event.value);
    if (!field.disabled() && step() !== 0) {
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
    props.onChange?.(event);
  };
  const changeEnd: NonNullable<SliderProps['onChangeEnd']> = (event) => {
    if (!field.disabled() && step() === 0) selectionHaptic();
    props.onChangeEnd?.(event);
  };
  const look = sliderLook({ vertical, value: () => !!props.showValue });
  // The horizontal column keeps its 42-point width. A vertical readout is only as wide as
  // its digits and sits centered over the rail.
  const valueClass = () =>
    vertical()
      ? 'text-center font-mono text-[11px] leading-none'
      : sliderValueClass;
  // Read once (a child that changes arrives as a function, drawn as given). The function below
  // reads `showValue` where it draws, so a readout shown after mount appears.
  const kids = props.children;
  const label = () => {
    if (kids !== undefined) return kids;
    if (!props.showValue) return null;
    return (
      <Text
        class={joinClass(valueClass(), props.valueClass)}
        style={[sliderValueStyle(), props.valueStyle ?? null]}
      >
        {/* Read in the binding, so the label follows a value the app changes. */}
        {() => {
          const value = props.value ?? own() ?? props.defaultValue;
          if (value === undefined || value === null) return '';
          const format = props.showValue;
          const one = (n: number) =>
            typeof format === 'function' ? format(n) : String(n);
          return Array.isArray(value) ? value.map(one).join('–') : one(value);
        }}
      </Text>
    );
  };
  return (
    <BaseSlider
      {...rest}
      onChange={change}
      onChangeEnd={changeEnd}
      ref={(slider) => {
        fieldRef.set(slider);
        if (typeof props.ref === 'function') props.ref(slider);
      }}
      axis={props.axis}
      disabled={field.disabled()}
      accessibilityLabel={control.label()}
      accessibilityDescribedBy={control.describedBy()}
      class={joinClass(look.class, props.class)}
      trackClass={joinClass(look.trackClass, props.trackClass)}
      indicatorClass={joinClass(look.indicatorClass, props.indicatorClass)}
      indicatorStyle={[look.indicatorStyle, props.indicatorStyle ?? null]}
      rangeClass={joinClass(look.rangeClass, props.rangeClass)}
      // Color only (`from` is 0): nsh sizes the run to the thumb. A caller's `rangeStyle`
      // can place a run that starts later, and it wins where the two name the same edge.
      rangeStyle={[sliderFill(0, 0, vertical()), props.rangeStyle ?? null]}
      thumbClass={joinClass(look.thumbClass, props.thumbClass)}
      thumbStyle={[look.thumbStyle, props.thumbStyle ?? null]}
    >
      {label}
    </BaseSlider>
  );
}

// The look the shell wears: not exported, as no caller paints a slider of its own. `sliderFill` is
// the one part a caller spreads, for a run that starts past the rail's start.

/** Default vertical slider rail length per tier. */
const VERTICAL_LENGTH = { pointer: 128, touch: 144 } as const;

/** The knob a slider draws: the theme's `slider` recipe. Its groove is `control("rail")`. */
const slots = () => control('slider');

/** Options of `sliderLook`. */
interface SliderLookOptions {
  /** A vertical slider: rotated rail, and a track band as tall as the knob. */
  vertical: () => boolean;
  /** The value column after the track (`children`: a 42-point label). */
  value: () => boolean;
}

/**
 * A `Slider`'s parts: its knob from the theme's `slider` recipe (size and its pressed size), its
 * groove from the shared `rail` (thickness, band, fill and edge).
 */
function sliderLook(o: SliderLookOptions) {
  const fade = () => motionClass('all');
  return {
    // A vertical value sits above the rail (`flex-col-reverse`: the track is the first child).
    // It does not take `flex-1`: the rail keeps the height its band asks for.
    get class(): string | undefined {
      return o.value()
        ? o.vertical()
          ? 'flex-col-reverse items-center gap-1'
          : 'flex-row items-center gap-2'
        : undefined;
    },
    // The band keeps half a knob free at each end, so the knob stays inside.
    get trackClass(): string {
      const h = slots();
      const pad = h.knobWidth / 2;
      const length = VERTICAL_LENGTH[tier];
      const vertical = o.vertical();
      const bandClass = vertical
        ? `w-[${h.band}px] h-[${length}px] items-center py-[${pad}px]`
        : `h-[${h.band}px] justify-center px-[${pad}px]`;
      return [
        bandClass,
        o.value() && !vertical ? 'flex-1' : '',
        'cursor-pointer',
        fade(),
        `${disabledClass()} disabled:cursor-not-allowed`,
      ]
        .filter(Boolean)
        .join(' ');
    },
    get indicatorClass(): string {
      const h = slots();
      const rail = o.vertical() ? `w-[${h.rail}px] h-full` : `h-[${h.rail}px]`;
      return `${rail} rounded-full`;
    },
    get indicatorStyle(): ViewStyle {
      const r = control('rail');
      return {
        backgroundColor: r.face,
        ...(r.shadow === undefined ? {} : { boxShadow: r.shadow }),
      };
    },
    rangeClass: 'rounded-full',
    // The keyboard's ring on the thumb that has the focus (`focus-visible:`:
    // not after a press or a drag).
    get thumbClass(): string {
      const h = slots();
      const ring = focusRingClass();
      // A press swells the knob (a touch screen's 24 points reach 32): as a transform, so the
      // thumb grows around its own middle and nothing re-measures the band. Each axis scales from
      // its own resolved pressed size, so a non-uniform one keeps its shape; a vertical slider
      // draws the knob's height as its width, so the two axes swap with it. `nsh/base` holds
      // `data-dragging` on the thumb from the press (on it or on the track) to the release, which
      // `active:` would miss: a press on the track moves the thumb without touching it.
      const vertical = o.vertical();
      const restW = vertical ? h.knobHeight : h.knobWidth;
      const restH = vertical ? h.knobWidth : h.knobHeight;
      const pressW = vertical ? h.knobPressedHeight : h.knobPressedWidth;
      const pressH = vertical ? h.knobPressedWidth : h.knobPressedHeight;
      const sx = Number((pressW / restW).toFixed(4));
      const sy = Number((pressH / restH).toFixed(4));
      const pressMod =
        sx === 1 && sy === 1
          ? ''
          : sx === sy
            ? `data-dragging:scale-[${sx}]`
            : `data-dragging:scale-x-[${sx}] data-dragging:scale-y-[${sy}]`;
      // A disc with its own dot (WinUI): the disc is the border, the dot is the shared
      // `indicator`'s fill. The border is the shared ring, so hover and a drag change it while the
      // dot grows and shrinks inside a disc that stays put. The resting width is a class too: a
      // style outranks a class, so a width in `thumbStyle` would hold against the hover and drag
      // variants.
      const dot = control('indicator');
      if (dot.color !== null) {
        return [
          `rounded-full border-solid border-[${dot.inset}px]`,
          fade(),
          dot.hover === dot.inset ? '' : `hover:border-[${dot.hover}px]`,
          dot.pressed === dot.inset
            ? ''
            : `data-dragging:border-[${dot.pressed}px]`,
          ring,
        ]
          .filter(Boolean)
          .join(' ');
      }
      // A glass knob turns clear while it is held (`pressedOpacity`), so the rail shows through it.
      const lift =
        h.knobPressedOpacity === 1
          ? ''
          : `data-dragging:opacity-[${h.knobPressedOpacity}]`;
      return ['rounded-full', fade(), pressMod, lift, ring]
        .filter(Boolean)
        .join(' ');
    },
    get thumbStyle(): ViewStyle {
      const h = slots();
      const dot = control('indicator');
      if (dot.color !== null) {
        return {
          width: h.knobWidth,
          height: h.knobHeight,
          backgroundColor: dot.color,
          borderColor: h.knobStyle.backgroundColor,
          boxShadow: outerEdge(
            h.knobEdgeColor ?? undefined,
            h.knobShadow,
            EDGE_WIDTH,
          ),
        };
      }
      const vertical = o.vertical();
      const width = vertical ? h.knobHeight : h.knobWidth;
      const height = vertical ? h.knobWidth : h.knobHeight;
      return {
        width,
        height,
        ...h.knobStyle,
        ...(h.hasKnobEdge
          ? {
              borderWidth: stroke.control,
              borderColor: h.knobEdgeColor ?? 'transparent',
            }
          : { borderWidth: 0 }),
      };
    },
  };
}

/** The value label's color: the soft text color, at `feedback.passive.valueOpacity`. */
const sliderValueStyle = (): TextStyle => ({
  color: alpha(colors.foreground, feedback.passive.valueOpacity),
});

/**
 * A `Slider`'s fill (`rangeStyle`): the accent's run along the rail, a
 * little lighter at the top, edged a shade deeper. `from` and `to` are the
 * two ends, from 0 to 1.
 *
 * When `from` is at or before the rail's start, only the color comes back.
 * nsh then sizes the run itself — a single value from the start, a range
 * between the thumbs — and an inline edge would freeze that while a thumb
 * is dragged. When `from` is past the start, the fill's own edges are set
 * too (an equalizer lit from the middle). The two arguments are ordered by
 * `min` / `max`, so a span that reaches back to the start still places
 * itself when the farther end is passed first (`sliderFill(0.5, 0, true)`
 * lights the bottom half of a vertical rail).
 */
export function sliderFill(
  from: number,
  to: number,
  vertical = false,
): ViewStyle {
  const color = accentFill(vertical);
  if (from <= 0) return color;
  return { ...color, ...fillSpan(from, to, vertical) };
}

// Private helpers

/** The value column's label (`<Text class={sliderValueClass}
 * style={sliderValueStyle()}>`): 42 points, right aligned, monospaced, its
 * line as tall as its type so it centers on the rail. */
const sliderValueClass =
  'w-[42px] text-right font-mono text-[11px] leading-none';

/**
 * The `fill` finish's color and edge. A vertical rail turns the theme's gradient a quarter turn. A
 * groove that is graved in (`rail.shade`) edges its run, so the run sits in the hollow the rail is.
 */
function accentFill(vertical: boolean): ViewStyle {
  const fill = fillStyle();
  const graved = control('rail').hasShade;
  return {
    ...(vertical && fill.backgroundImage
      ? {
          ...fill,
          backgroundImage: fill.backgroundImage.replace('180deg', '90deg'),
        }
      : fill),
    ...(graved
      ? {
          borderWidth: stroke.control,
          borderColor: surface('fill').style.borderColor,
        }
      : { borderWidth: 0 }),
  };
}

function fillSpan(from: number, to: number, vertical: boolean): ViewStyle {
  const lo = Math.min(Math.max(from, 0), Math.max(to, 0));
  const hi = Math.max(Math.min(from, 1), Math.min(to, 1));
  const start = `${lo * 100}%` as const;
  const end = `${(1 - hi) * 100}%` as const;
  return vertical
    ? { bottom: start, top: end, left: 0, right: 0 }
    : {
        // physical: a horizontal rail measures from the left, not the reading direction.
        left: start,
        right: end,
        top: 0,
        bottom: 0,
      };
}
