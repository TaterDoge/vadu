// A slider: `Slider`, wearing the private `sliderLook`, with `sliderFill` for a run of your own.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { TextStyle, ViewRef, ViewStyle } from 'nsh';
import {
  type AnimatedValue,
  context,
  createAnimatedValue,
  effect,
  reduceMotion,
  shadersAvailable,
  signal,
  split,
  Text,
  View,
} from 'nsh';
import {
  Slider as BaseSlider,
  type SliderProps as BaseSliderProps,
  SliderRef,
  type SliderValue as BaseSliderValue,
} from 'nsh/base';

/** A slider's value: one number, or a range's two (`value`, `onValueChange`), from `nsh/base`. */
export type SliderValue = BaseSliderValue;

import { disabledClass, focusRingClass } from '../../lib/ui/feedback';
import { joinFieldState, useFieldControl } from '../../lib/ui/field-state';
import { selectionHaptic } from '../../lib/ui/haptics';
import { inkClass, joinClass, lookClasses } from '../../lib/ui/look';
import { motionClass } from '../../lib/ui/motion';
import { baseChange, type ChangeDetails } from '../../lib/ui/state';
import { classCornerStyle, MaterialLayer } from '../../lib/ui/surface';
import {
  alpha,
  CAPSULE_RADIUS,
  colors,
  control,
  EDGE_WIDTH,
  feedback,
  fillStyle,
  motion,
  outerEdge,
  rounded,
  stroke,
  surface,
  terminal,
  tier,
} from '../../lib/ui/theme';

/**
 * `nsh/base`'s Slider on the theme's slider recipe, with `sliderFill` for a run of your own.
 * Every base prop passes through; the look's classes / styles are defaults the caller can override.
 * Put a {@link SliderValue} among its children to print the value beside the track.
 */
export type SliderProps = Omit<BaseSliderProps, 'onChange' | 'onChangeEnd'> & {
  /** The id a `Label htmlFor` or a `FieldLabel` uses to focus this slider. */
  id?: string;
  /** Runs while the value changes, with every step of a drag or a key. `details.reason` is `"none"`: `nsh/base` reports the value, not why it moved. */
  onValueChange?: (value: SliderValue, details: ChangeDetails) => void;
  /** Runs once an interaction that changed the value ends (the pointer lifts, the key is released), with the value to save. */
  onValueCommit?: (value: SliderValue, details: ChangeDetails) => void;
};

/** A slider on the shared `track` and the primary fill. */
export function Slider(props: SliderProps) {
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
    'onValueChange',
    'onValueCommit',
    'renderThumb',
    'accessibilityLabel',
  ]);
  const vertical = () => props.axis === 'vertical';
  const field = joinFieldState({ disabled: () => !!props.disabled });
  const fieldRef = signal<SliderRef | undefined>(undefined);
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
  const glass = createThumbGlass();
  const change: NonNullable<BaseSliderProps['onChange']> = (event) => {
    if (!field.disabled()) glass.hold(true);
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
    props.onValueChange?.(event.value, baseChange());
  };
  const changeEnd: NonNullable<BaseSliderProps['onChangeEnd']> = (event) => {
    glass.hold(false);
    if (!field.disabled() && step() === 0) selectionHaptic();
    props.onValueCommit?.(event.value, baseChange());
  };
  // Read once (a child that changes arrives as a function, drawn as given). The value column is
  // there when a child is: a `SliderValue`, or a readout of the app's own. `nsh/base` draws its
  // children outside this component's context — a `SliderValue` there reads none — so the shell
  // is ours and the readout sits beside the base slider, under the `Slider` itself.
  const look = sliderLook({ vertical });
  return (
    <SliderContext.Provider
      value={{
        value: () => props.value ?? own() ?? props.defaultValue,
        vertical,
      }}
    >
      <View
        class={joinClass(look.class, props.class)}
        style={props.style ?? null}
      >
        <BaseSlider
          {...rest}
          onChange={change}
          onChangeEnd={changeEnd}
          renderThumb={(thumb) => (
            <>
              <MaterialLayer
                look={glass.material}
                // A capsule unless the app states the thumb's corner: a `rounded-full` class states
                // the same capsule, but in four corners, which the frame draws a pixel off.
                corner={() =>
                  classCornerStyle(props.thumbClass) ?? rounded(CAPSULE_RADIUS)
                }
                uniforms={{ clearMix: glass.clearMix() }}
                // The glass is the thumb: the host paints no fill of its own, so the layer paints the
                // tint wherever it draws no optics (past the lens budget, or inside another material).
                bare
              />
              {props.renderThumb?.(thumb)}
            </>
          )}
          ref={(slider) => {
            fieldRef.set(slider);
            if (typeof props.ref === 'function') props.ref(slider);
          }}
          axis={props.axis}
          disabled={field.disabled()}
          accessibilityLabel={control.label()}
          accessibilityDescribedBy={control.describedBy()}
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
          thumbStyle={[
            look.thumbStyle,
            glass.hostStyle(),
            props.thumbStyle ?? null,
          ]}
        />
        {props.children}
      </View>
    </SliderContext.Provider>
  );
}

/** What a `SliderValue` reads from its `Slider`. */
type SliderContextValue = {
  value: () => BaseSliderValue | null | undefined;
  vertical: () => boolean;
};

const SliderContext = context<SliderContextValue | null>(null);

/**
 * The slider's value, among the `Slider`'s children: beside a horizontal track, or above a vertical
 * one. `format` prints each number (`(value) => `${value}%``); a range formats each end and joins
 * them with an en dash.
 */
export function SliderValue(props: {
  /** How each number reads, over `String`. */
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
        ? 'text-center font-mono text-[11px] leading-none'
        : sliderValueClass
    } ${sliderValueInk()}`;
  return (
    <Text class={joinClass(column(), props.class)} style={props.style ?? null}>
      {/* Read in the binding, so the label follows a value the app changes. */}
      {() => {
        const value = ctx?.value();
        if (!ctx) return 'noctx';
        if (value == null) return 'noval';
        if (value === undefined || value === null) return '';
        const one = (n: number) => (props.format ? props.format(n) : String(n));
        return Array.isArray(value) ? value.map(one).join('–') : one(value);
      }}
    </Text>
  );
}

// The look the shell wears: not exported, as no caller paints a slider of its own. `sliderFill` is
// the one part a caller spreads, for a run that starts past the track's start.

/** Default vertical slider track length per tier. */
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
  const fade = () => motionClass('all');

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
        `${band} rounded-full`,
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
      return ['rounded-full', lookClasses(primaryFill(o.vertical())).class]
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
          `rounded-full border-solid border-[${dot.inset}px]`,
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
      // A glass thumb turns clear while it is held (`draggingOpacity`), so the track shows through it;
      // one whose material is drawn clears in the shader instead (`createThumbGlass`).
      const lift =
        h.thumbDraggingOpacity === 1 || thumbMaterial()
          ? ''
          : `data-dragging:opacity-[${h.thumbDraggingOpacity}]`;
      return [
        'rounded-full',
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

/** The thumb's material where the theme gives it one and this device can draw it. */
function thumbMaterial() {
  const face = slots().thumbFace;
  if (!face?.effect || terminal || !shadersAvailable()) return null;
  return face.surface;
}

/**
 * A glass thumb's drawing: its material, the `clearMix` that runs to 1 while the user moves the
 * value (a drag, a press on the track) and back as the change ends, and the host's style under a
 * material that paints the thumb's fill itself.
 */
function createThumbGlass() {
  let value: AnimatedValue | undefined;
  let held = false;
  const clearMix = () => (value ??= createAnimatedValue(0));
  return {
    material: thumbMaterial,
    clearMix,
    hold(next: boolean) {
      if (held === next || !thumbMaterial()) return;
      held = next;
      const physics = reduceMotion()
        ? undefined
        : (motion.pressSpring ?? motion.spring);
      if (physics) void clearMix().spring(next ? 1 : 0, physics);
      else clearMix().set(next ? 1 : 0);
    },
    hostStyle(): ViewStyle | null {
      const effect = thumbMaterial()?.effect;
      return effect?.sample === 'backdrop'
        ? { backgroundColor: 'transparent', backgroundImage: 'none' }
        : null;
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

/** The value column's label (`<Text class={sliderValueClass}>`): 42 points, right aligned,
 * monospaced, its line as tall as its type so it centers on the track. */
const sliderValueClass =
  'w-[42px] text-right font-mono text-[11px] leading-none';

/** The value label's ink: the soft text color, at `feedback.passive.valueOpacity`. */
const sliderValueInk = () =>
  inkClass(alpha(colors.foreground, feedback.passive.valueOpacity));

/**
 * The `fill` finish's color and edge. A vertical track turns the theme's gradient a quarter turn. A
 * groove that is graved in (`track.shade`) edges its run, so the run sits in the hollow the track is.
 */
function primaryFill(vertical: boolean): ViewStyle {
  const fill = fillStyle();
  const graved = control('track').hasShade;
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
          borderColor: surface('primary').style.borderColor,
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
        // physical: a horizontal track measures from the left, not the reading direction.
        left: start,
        right: end,
        top: 0,
        bottom: 0,
      };
}
