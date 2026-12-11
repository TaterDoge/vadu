// Shared motion and press feedback: CSS transitions for theme timing roles, reject shakes,
// rolling counters, press sink transforms, and touch hit-target expansion.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type {
  MotionName,
  MotionSpec,
  StyleProp,
  TextStyle,
  ViewStyle,
} from 'nsh';
import {
  createMotion,
  effect,
  reduceMotion,
  ScreenTransition,
  shadersAvailable,
  signal,
  Text,
  untracked,
  View,
} from 'nsh';

import {
  colors,
  motion as themeMotion,
  type MotionSpringSpec,
  press,
  terminal,
  type Timing,
} from './theme';
import { type Live, read } from './utils';

/**
 * A theme's motion role as a CSS transition: the two properties a `transitionProperty` needs, for
 * the feedback the CSS states own — a thumb's `scale` under `hover:` and `active:` — because an
 * animated value and a CSS transition cannot both drive one view's transform.
 *
 * A role gives its own duration and its curve as `cubic-bezier`. A named curve
 * (`Easing.out(Easing.cubic)`) has no CSS spelling, so it falls back to `ease-out`.
 * A spring uses NSH's `spring()` timing, which settles on its own, so it sets no duration.
 */
export function cssMotion(
  m: Timing,
  spring?: MotionSpringSpec,
): {
  transitionDuration?: number;
  transitionTimingFunction: ViewStyle['transitionTimingFunction'];
} {
  if (spring && !reduceMotion()) {
    return { transitionTimingFunction: themeMotion.springCss(spring) };
  }
  const curve = m.timingFunction;
  return {
    transitionDuration: m.duration,
    transitionTimingFunction: Array.isArray(curve)
      ? `cubic-bezier(${curve.join(', ')})`
      : 'ease-out',
  };
}

/**
 * A theme motion role as a class for a node that takes only classes: `transition-<property>
 * duration-[…] ease-…`, off under reduced motion. `property` is the utility's suffix (`colors`,
 * `transform`, `opacity`, `all`). A named curve has no CSS spelling, so it falls back to
 * `ease-out` as `cssMotion` does; a spring is not expressible in a class either.
 */
export function motionClass(
  property = 'all',
  timing: Timing = themeMotion.state,
): string {
  const curve = timing.timingFunction;
  const ease = Array.isArray(curve)
    ? `ease-[cubic-bezier(${curve.join(',')})]`
    : 'ease-out';
  return `transition-${property} duration-[${timing.duration}ms] ${ease} motion-reduce:transition-none`;
}

/**
 * A style that plays `enter` once when the view mounts; spread it into `style`. Call it in a
 * component body, never inside a binding that re-runs: a motion plays when it is created, so one
 * made per render would replay on every change. Reduced motion lands at once.
 */
export function enterStyle(
  enter: MotionName | MotionSpec,
  delay = 0,
): ViewStyle {
  return untracked(() => createMotion({ enter, delay }).style);
}

/**
 * A `style`'s transition for a press's sink: `transform`, and `also` (more
 * of CSS's property names the control's states change, as
 * `"background-color, opacity"`) alike, over the theme's `motion.state`.
 */
export function pressTransition(also?: string): ViewStyle {
  const spring = themeMotion.pressSpring;
  return {
    transitionProperty: also ? `${also}, transform` : 'transform',
    ...cssMotion(
      themeMotion.state,
      spring && !reduceMotion() ? spring : undefined,
    ),
  };
}

/**
 * The transition a button's press and its states share: the properties they change (the fill, the
 * edge, the shadow and the opacity) eased over the theme's `motion.state`, with the press's sink.
 * `Button`, `Toggle` and a `Pagination` item all wear it.
 */
export function buttonStateTransition(): ViewStyle {
  return pressTransition('background-color, border-color, box-shadow, opacity');
}

/** Options of `pressSink`. */
export interface PressSinkOptions {
  /** How far this press sinks, over the theme's: an app's own depth (a big picture at 80%). */
  readonly scale?: Live<number | undefined>;
  /** Use the theme's `press.compactScale`: a small control sinks deeper than a button. */
  readonly compact?: boolean;
  /** More CSS properties the control's states change, eased with the sink. */
  readonly also?: string;
}

/**
 * A press that sinks a control (default: the theme's `press.scale`, 97%; `compact`: its
 * `press.compactScale`, 90%; none with reduced motion). A theme that draws no press
 * (`press.scale` of 1, as shadcn's flat surfaces do) sinks nothing, whichever scale a control
 * asks for. `scale` may be a function (a signal), read where the press is drawn. Spread
 * `activeStyle` into the control's `activeStyle` (after its own pressed shade) and `transition`
 * into its `style` (`pressTransition(also)`).
 */
export function pressSink(o?: PressSinkOptions): {
  readonly activeStyle: ViewStyle;
  readonly transition: ViewStyle;
} {
  return {
    get activeStyle(): ViewStyle {
      if (reduceMotion() || press.scale >= 1) return {};
      const sink =
        o?.scale !== undefined
          ? (read(o.scale) ?? press.scale)
          : o?.compact
            ? press.compactScale
            : press.scale;
      return { transform: [{ scale: sink }] };
    },
    get transition(): ViewStyle {
      return pressTransition(o?.also);
    },
  };
}

/**
 * The compact press sink as a class, for a node that takes only classes (an editor's task box,
 * a choice mark inside a pressed row): `group-active:scale-[…]` over `press.compactScale`, and
 * nothing at all when the theme does not press. Pair it with `motionClass("transform")`.
 */
export function compactSinkClass(
  state: 'active' | 'group-active' = 'active',
): string {
  if (press.scale >= 1) return '';
  return `${state}:scale-[${press.compactScale}]`;
}

/**
 * A shake that plays when `tick` changes to a new number (a second submit, a second wrong code).
 * The first value does not play, and a return to `undefined` does not either, so a field that
 * becomes valid stays still. `play("shake")` already does nothing when the user asks for less
 * motion.
 *
 * The shake is `nsh`'s own preset: how hard and how long a rejected field shakes is the platform's
 * feedback, not a theme's.
 *
 * It returns the style to call where the field draws it (`style={shake.style()}`): a component's
 * body runs once, so only the style an expression builds is read again when the shake starts and
 * ends. At rest it is `null`, so a quiet field has no transform at all. `playing()` says whether
 * it is under way, for a control that holds its press until the field has answered. `plays()` is
 * how many shakes the tick has started: the shake can begin and end inside the step that pressed,
 * so a control that reports the rejection reads the count rather than the transform.
 */
export function createRejectShake(tick: () => number | undefined): {
  style: () => ViewStyle | null;
  playing: () => boolean;
  plays: () => number;
} {
  const motion = createMotion();
  const shaking = signal(false);
  const played = signal(0);
  let seen: number | undefined;
  let ready = false;
  // Each shake owns the flag until a newer one starts: a fast second rejection must not be
  // cleared by the first shake finishing.
  let generation = 0;
  effect(() => {
    const next = tick();
    if (!ready) {
      ready = true;
      seen = next;
      return;
    }
    if (next === undefined || next === seen) {
      seen = next;
      return;
    }
    seen = next;
    if (reduceMotion()) return;
    const current = ++generation;
    shaking.set(true);
    played.update((count) => count + 1);
    void Promise.resolve(motion.play('shake')).then(
      () => {
        if (current === generation) shaking.set(false);
      },
      () => {
        if (current === generation) shaking.set(false);
      },
    );
  });
  return {
    style: () => (shaking() ? { transform: motion.transform } : null),
    playing: () => shaking(),
    plays: () => played(),
  };
}

/**
 * A figure that rolls to its next value: up when `value` grows, down when it shrinks, over the
 * theme's `motion.fast`. The native number field keeps its own glyphs and caret, so the
 * roll is the text beside it (upstream's ticker), not the field. The first value is already there.
 * With reduced motion the next value replaces this one in place.
 */
export function Roll(props: {
  value: number;
  style?: StyleProp<TextStyle>;
  children: string;
}) {
  const motion = createMotion({ initial: { translateY: 0, opacity: 1 } });
  const shown = signal(props.value);
  effect(() => {
    const next = props.value;
    const at = shown();
    if (next === at) return;
    shown.set(next);
    if (reduceMotion()) {
      motion.translateY.set(0);
      motion.opacity.set(1);
      return;
    }
    const away = next > at ? 10 : -10;
    motion.translateY.set(away);
    motion.opacity.set(0);
    void motion.play({
      keyframes: { translateY: [away, 0], opacity: [0, 1] },
      duration: themeMotion.fast.duration,
      easing: themeMotion.fast.timingFunction,
    });
  });
  return (
    <Text
      style={[
        { color: colors.foreground },
        props.style ?? null,
        { transform: motion.transform, opacity: motion.opacity },
      ]}
    >
      {props.children}
    </Text>
  );
}

/** The easing of `BlurText`'s pieces, ReactBits' `EASE_OUT`. */
const BLUR_EASE = 'cubic-bezier(0.33, 1, 0.68, 1)';

/** A character of a script written without spaces: each is a piece of its own. */
const UNSPACED = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/;

/** One drawn piece of `BlurText`: a word, a character, or the whitespace between them. */
export interface BlurPieceValue {
  readonly text: string;
  /** Its turn in the stagger, or `-1` for whitespace, which is not animated. */
  readonly rank: number;
}

/**
 * The text as pieces: each word, or each character of Chinese, Japanese, Korean and the like
 * (which have no spaces to split at), with the whitespace between them kept as it is.
 */
export function blurPieces(text: string): BlurPieceValue[] {
  let rank = 0;
  return text.split(/(\s+)/).flatMap((part) => {
    if (!part) return [];
    if (!part.trim()) return [{ text: part, rank: -1 }];
    const chars = Array.from(part);
    return (chars.some((char) => UNSPACED.test(char)) ? chars : [part]).map(
      (text) => ({ text, rank: rank++ }),
    );
  });
}

/**
 * Props of `BlurText`.
 */
export interface BlurTextProps {
  /** The text to draw. */
  readonly text: string;
  readonly class?: string;
  readonly style?: StyleProp<TextStyle>;
  readonly testID?: string;
  /** Milliseconds between two pieces' starts (200). */
  readonly delay?: number;
  /** Milliseconds each piece takes to settle (350). */
  readonly duration?: number;
  /** Blur radius in points each piece starts from (10). */
  readonly blur?: number;
  /** Points each piece starts above its place (50). */
  readonly distance?: number;
}

/**
 * Text that comes in a piece at a time, as ReactBits' BlurText does: each word starts blurred and
 * above its place, then sharpens and settles into it, one after the next over `delay`. A span of
 * text takes no filter or transform, so each piece is a view of its own (an inline attachment,
 * which wraps like a word does). Reduced motion draws the text in place at once.
 */
export function BlurText(props: BlurTextProps) {
  return (
    <Text class={props.class} style={props.style} testID={props.testID}>
      <Each
        of={blurPieces(props.text)}
        key={(piece, index) => `${index}:${piece.text}`}
      >
        {(piece) => (
          <BlurPiece
            text={piece().text}
            rank={piece().rank}
            delay={props.delay ?? 200}
            duration={props.duration ?? 350}
            blur={props.blur ?? 10}
            distance={props.distance ?? 50}
          />
        )}
      </Each>
    </Text>
  );
}

/**
 * One `BlurText` piece: its own view, blurred and above its place until the first frame is drawn,
 * then a transition into it. Its delay is its rank in the stagger. Whitespace is plain text.
 *
 * The text is keyed by its content, so new text in place makes a new piece and plays again.
 */
function BlurPiece(props: {
  readonly text: string;
  readonly rank: number;
  readonly delay: number;
  readonly duration: number;
  readonly blur: number;
  readonly distance: number;
}) {
  if (props.rank < 0) return <Text>{props.text}</Text>;
  const shown = signal(reduceMotion());
  effect(() => {
    if (shown()) return;
    // Two frames: the first draws the blurred, transparent piece, the second starts it.
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => shown.set(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  });
  return (
    <View
      copyText={props.text}
      style={{
        filter: shown() ? 'blur(0px)' : `blur(${props.blur}px)`,
        opacity: shown() ? 1 : 0,
        transform: [{ translateY: shown() ? 0 : -props.distance }],
        transitionProperty: 'filter, opacity, transform',
        transitionDuration: props.duration,
        transitionTimingFunction: BLUR_EASE,
        transitionDelay: props.rank * props.delay,
      }}
    >
      <Text>{props.text}</Text>
    </View>
  );
}

/**
 * Props of `ThemeTransition`. `value` is what `ScreenTransition` watches: a string, a number or a
 * boolean, because that is the identity a screen transition compares.
 */
export interface ThemeTransitionProps {
  /** Identity of the screen being shown. A change runs the active theme's switch. */
  readonly value: string | number | boolean;
  /** Length of the transition in milliseconds. Defaults to the theme's `themeSwitch.duration`. */
  readonly duration?: number;
}

/**
 * The active theme's screen transition when `value` changes. A theme that switches with `"none"`,
 * and the terminal, draw nothing. Where a GPU shader is available the theme's WGSL runs; otherwise
 * the platform cross-fades.
 */
export function ThemeTransition(props: ThemeTransitionProps) {
  return (
    <>
      {() => {
        const sw = themeMotion.themeSwitch;
        if (sw.kind === 'none' || terminal) return null;
        if (sw.shader && shadersAvailable()) {
          return (
            <ScreenTransition
              value={props.value}
              source={sw.shader}
              duration={props.duration ?? sw.duration}
              fallback="fade"
            />
          );
        }
        return (
          <ScreenTransition
            value={props.value}
            duration={props.duration ?? sw.duration}
            fallback="fade"
          />
        );
      }}
    </>
  );
}

/** A theme enter preset's blur on one surface. */
export interface BlurEnter {
  /** Starts the entrance over: blurred at once, sharp over the preset's timing. */
  readonly play: () => void;
  /** The `filter` and its transition, to lay on the surface; empty where the preset has no blur. */
  readonly style: ViewStyle;
}

/**
 * The blur a theme's enter preset starts from (`fromBlur`). A motion has no blur channel, so it
 * is a `filter` that a transition sharpens once the first, blurred frame is up. The terminal and
 * reduced motion draw none.
 */
export function createBlurEnter(
  name: Parameters<typeof themeMotion.preset>[0],
): BlurEnter {
  const radius = signal<number | null>(null);
  return {
    play() {
      const { fromBlur } = themeMotion.preset(name);
      if (terminal || reduceMotion() || fromBlur <= 0) {
        radius.set(null);
        return;
      }
      radius.set(fromBlur);
      requestAnimationFrame(() => requestAnimationFrame(() => radius.set(0)));
    },
    get style(): ViewStyle {
      const now = radius();
      if (now === null) return {};
      const preset = themeMotion.preset(name);
      return {
        filter: `blur(${now}px)`,
        ...(now === 0
          ? themeMotion.transition('filter', preset.role)
          : { transitionProperty: 'none' }),
      };
    },
  };
}
