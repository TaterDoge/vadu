// How far a task has come, or a reading against its limit.

import type {
  AnimatedValue,
  JSX,
  TextProps,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'nsh';
import {
  announce,
  cleanup,
  computed,
  context,
  createAnimatedValue,
  effect,
  reduceMotion,
  signal,
  split,
  Text,
  View,
} from 'nsh';
import {
  Progress as BaseProgress,
  type ProgressProps as BaseProgressProps,
} from 'nsh/base';
import { t } from 'nsh/i18n';

import { CheckboxMark, choiceFaceStyle } from '../../lib/ui/choice';
import { faceEdgeWidth, joinClass, lookClasses } from '../../lib/ui/look';
import { motionClass, motionScale, Roll, Swap } from '../../lib/ui/motion';
import { formatPercent } from '../../lib/ui/number-format';
import { controlSize, grooveRadius } from '../../lib/ui/sizes';
import {
  animate,
  colors,
  control,
  controlFace,
  follow,
  font,
  motion,
  stroke,
  type Tone,
  toneColor,
} from '../../lib/ui/theme';
import { tabularNumerals } from '../../lib/ui/typography';
import { AsText, type Live, read } from '../../lib/ui/utils';

/** An indeterminate bar's sweep (`progressSweep()`), for the `Progress`'s `sweep`. */
export interface ProgressSweep {
  /** Spread on the `Progress` (its `onLayout`): its width is the track's,
   * so keep its padding on a view around it. */
  onLayout: (event: { bounds: { size: { width: number } } }) => void;
  /** Where the sweep is, 0 to 1, times `travel`. */
  readonly sweep: AnimatedValue;
  /** Two thirds of the track: how far the third that sweeps crosses. */
  readonly travel: AnimatedValue;
  /** The two bars a dual sweep moves (`progress.sweep: "dual"`): present only while the active
   * theme sweeps two bars. */
  readonly dual?: {
    readonly lead: AnimatedValue;
    readonly follow: AnimatedValue;
  };
}

/**
 * `nsh/base`'s Progress in this library's look. Every base prop passes through; track / indicator
 * styles go over the look's.
 */
export type ProgressProps = BaseProgressProps & {
  /** Rail and fill height (default the `track` recipe's progress height: 6, 4 or 3). */
  height?: number;
  /** Fill tone; default citrus run. A function is read where the fill is drawn. */
  tone?: Live<Tone>;
  /** Shared sweep for several indeterminate bars moving in lockstep. A single indeterminate
   * bar runs its own sweep without one. */
  sweep?: ProgressSweep;
};

/** Where a step stands: `done` (a check), `current` (a ring with a dot), `upcoming` (empty). */
export type ProgressStepState = 'done' | 'current' | 'upcoming';

/** A step's mark: which step it draws (`state`), and every `nsh` View prop the mark takes. */
export type ProgressStepMarkProps = ViewProps & {
  /** Where the step stands: `done` (a check), `current` (a ring with a dot), `upcoming` (empty). */
  state: Live<ProgressStepState>;
};

/** The steps of a `Progress`, drawn over its bar. */
export type ProgressStepsProps = ViewProps;

/** One step on a bar. */
export type ProgressStepProps = Omit<ViewProps, 'children'> & {
  /** Where the step stands. Default `upcoming`.
   * @default "upcoming"
   */
  state?: ProgressStepState;
  /** The step's label, under its mark. Its name for screen readers too, with its state. */
  children?: string | JSX.Element;
};

/** The heading parts of a `Progress`: the label at the start and the value at the end, one row
 * above the rail. Other children, such as `ProgressSteps`, stay on the bar. */
export type ProgressLabelProps = Omit<TextProps, 'children'> & {
  /** The bar's label; a string child also names the bar for screen readers when the `Progress`
   * has no `accessibilityLabel` of its own. An element child is drawn as given. */
  children?: string | JSX.Element;
};

/** The readout at the trailing end of a `Progress`'s heading row. */
export type ProgressValueProps = Omit<TextProps, 'children'> & {
  /** How the value reads, over the default: a whole percentage in the user's language (`42%`, `42 %`). */
  format?: (value: number) => string;
};

/** A progress bar on the shared `track`: the groove and a fill. Its `class` and `style` dress the
 * whole component, including a `ProgressLabel` / `ProgressValue` heading row above the rail. */
export function Progress(props: ProgressProps) {
  const [, rest] = split(props, [
    'height',
    'tone',
    'sweep',
    'value',
    'indeterminate',
    'accessibilityLabel',
    'class',
    'classList',
    'style',
    'trackClass',
    'trackStyle',
    'indicatorClass',
    'indicatorStyle',
    'onLayout',
    'children',
  ]);
  const labelNode = signal<JSX.Element | null>(null);
  const valueNode = signal<JSX.Element | null>(null);
  const labelString = signal<string | null>(null);
  // With a heading row the app's class and style dress the whole component; without one they
  // stay on the bar, as before. Never both, so a margin or padding is not applied twice.
  const heading = () => labelNode() != null || valueNode() != null;
  // An indeterminate bar with no shared sweep runs its own while it is indeterminate. The loop
  // stops when the bar turns determinate, when an external sweep arrives, and on cleanup.
  const ownSweep = sweepLoop(() => {
    const indeterminate = !!props.indeterminate;
    const shared = props.sweep !== undefined;
    return indeterminate && !shared;
  });
  const sweep = () => props.sweep ?? ownSweep;
  const look = barLook(() => props.value ?? 0, {
    height: props.height,
    tone: () => read(props.tone),
    indeterminate: () => props.indeterminate,
    sweep,
  });
  return (
    <ProgressContext.Provider
      value={{
        height: () => barHeight(props.height),
        value: () => props.value ?? 0,
        indeterminate: () => !!props.indeterminate,
        labelText: () => labelString(),
        setLabelText: (text) => labelString.set(text),
        setLabel: (node) => labelNode.set(node),
        setValue: (node) => valueNode.set(node),
      }}
    >
      <View
        class={heading() ? props.class : undefined}
        classList={heading() ? props.classList : undefined}
        style={[
          {
            flexDirection: 'column',
            alignItems: 'stretch',
            gap: controlSize.padding,
          },
          heading() ? (props.style ?? null) : null,
        ]}
      >
        <If when={heading()}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: controlSize.padding,
            }}
          >
            <View style={{ flexGrow: 1, flexShrink: 1 }}>{labelNode()}</View>
            {valueNode()}
          </View>
        </If>
        <ProgressAnnouncement
          value={() => props.value}
          indeterminate={() => props.indeterminate}
          label={() => props.accessibilityLabel ?? labelString()}
        />
        <BaseProgress
          {...rest}
          class={heading() ? undefined : props.class}
          classList={heading() ? undefined : props.classList}
          style={
            look.secondary
              ? [
                  { position: 'relative' },
                  heading() ? null : (props.style ?? null),
                ]
              : heading()
                ? undefined
                : props.style
          }
          value={props.value}
          indeterminate={props.indeterminate}
          accessibilityLabel={
            props.accessibilityLabel ?? labelString() ?? undefined
          }
          onLayout={(event) => {
            props.onLayout?.(event);
            sweep().onLayout(event);
          }}
          trackClass={joinClass(look.trackClass, props.trackClass)}
          trackStyle={[look.trackStyle, props.trackStyle ?? null]}
          indicatorClass={joinClass(look.indicatorClass, props.indicatorClass)}
          indicatorStyle={[look.indicatorStyle, props.indicatorStyle ?? null]}
        >
          <If when={look.secondary}>
            {(secondary) => (
              <View style={secondary().trackStyle}>
                <View
                  class={secondary().indicatorClass}
                  style={secondary().indicatorStyle}
                />
              </View>
            )}
          </If>
          {props.children}
        </BaseProgress>
      </View>
    </ProgressContext.Provider>
  );
}

/**
 * Announces meaningful steps (each 10 points and the end), never every animation frame.
 */
function ProgressAnnouncement(props: {
  value: () => number | undefined;
  indeterminate: () => boolean | undefined;
  label: () => string | null | undefined;
}) {
  let announced = false;
  let announcedStep = -1;
  effect(() => {
    if (props.indeterminate()) {
      announced = false;
      announcedStep = -1;
      return;
    }
    const value = Math.max(0, Math.min(100, props.value() ?? 0));
    const step = Math.floor(value / 10);
    if (!announced) {
      announced = true;
      announcedStep = step;
      return;
    }
    if (step === announcedStep) return;
    announcedStep = step;
    const name = props.label();
    const percent = formatPercent(value);
    announce(name ? `${name}: ${percent}` : percent);
  });
  return null;
}

/**
 * The label at the start of a `Progress`'s heading row, above the rail: foreground ink, the
 * control label's size in regular weight. A string also names the bar for screen readers when
 * `Progress` has no `accessibilityLabel`; an element child is drawn as given.
 */
export function ProgressLabel(props: ProgressLabelProps) {
  const ctx = useProgress();
  const [, rest] = split(props, ['children', 'class', 'classList', 'style']);
  const kids = computed(() => props.children);
  const text = typeof kids() === 'string' ? (kids() as string) : null;
  if (ctx.labelText() !== text) ctx.setLabelText(text);
  effect(() => {
    const next = kids();
    ctx.setLabelText(typeof next === 'string' ? next : null);
  });
  cleanup(() => {
    ctx.setLabel(null);
    ctx.setLabelText(null);
  });
  const look = () => progressLabelLook();
  ctx.setLabel(
    <AsText
      {...rest}
      class={joinClass(look().class, props.class)}
      classList={props.classList}
      style={[look().rest, progressLabelStyle(), props.style ?? null]}
    >
      {kids()}
    </AsText>,
  );
  return null;
}

/**
 * The value at the end of a `Progress`'s heading row, above the rail: muted, tabular figures,
 * right-aligned. It follows the bar's `value` and `indeterminate` from the `Progress`, reading
 * `"—"` while the extent is unknown; `format` prints each determinate value.
 */
export function ProgressValue(props: ProgressValueProps) {
  const ctx = useProgress();
  const [, rest] = split(props, ['format', 'class', 'classList', 'style']);
  cleanup(() => ctx.setValue(null));
  const look = () => progressValueLook();
  const textClass = () =>
    joinClass(joinClass(look().class, tabularNumerals), props.class);
  const textStyle = () => [
    look().rest,
    progressValueStyle(),
    props.style ?? null,
  ];
  const valueText = (value: number) =>
    props.format ? props.format(value) : formatPercent(value);
  ctx.setValue(
    <Swap
      value={ctx.indeterminate() ? 'indeterminate' : 'value'}
      fromScale={1}
      timing={motion.fast}
      items={{
        indeterminate: (
          <Text
            {...rest}
            class={textClass()}
            classList={props.classList}
            style={textStyle()}
          >
            —
          </Text>
        ),
        value: (
          <Roll
            {...rest}
            value={ctx.value()}
            class={textClass()}
            classList={props.classList}
            style={textStyle()}
          >
            {valueText(ctx.value())}
          </Roll>
        ),
      }}
    />,
  );
  return null;
}

/**
 * A step's mark: a ring sunk like a field, citrus with a check once `done` (the check grows in over
 * its own timing, as a checkbox's does), an accent edge and dot while `current`. Becoming current or done
 * pops the ring a little past its size and back; with reduced motion nothing moves. Every `nsh`
 * View prop passes through.
 */
export function ProgressStepMark(props: ProgressStepMarkProps) {
  const [, rest] = split(props, [
    'children',
    'class',
    'classList',
    'state',
    'style',
  ]);
  const state = () => read(props.state) ?? 'upcoming';
  const current = follow(() => (state() === 'current' ? 1 : 0));
  const pop = createAnimatedValue(1);
  let shown = state();
  let generation = 0;
  effect(() => {
    const next = state();
    if (next === shown) return;
    shown = next;
    generation++;
    if (reduceMotion()) {
      pop.set(1);
      return;
    }
    // Swell toward the peak from wherever the ring is, then settle; a newer change interrupts
    // the swell/settle from its current scale.
    const mine = generation;
    void (async () => {
      const up = await animate(pop, motionScale.swell, motion.fast);
      if (!up.finished || mine !== generation) return;
      await animate(pop, 1, motion.base);
    })();
  });
  // The ring's ground, edge and corners are classes (`current` picks the accent edge); the dot's
  // too. The scale the ring pops by stays a style.
  const look = progressStepsLook;
  const ring = () => lookClasses(look.mark(state()));
  const dot = () => lookClasses(look.dot);
  return (
    <View
      {...rest}
      class={joinClass(
        joinClass(motionClass('colors'), ring().class),
        props.class,
      )}
      classList={props.classList}
      style={[
        ring().rest,
        { transform: [{ scale: pop }] },
        props.style ?? null,
      ]}
    >
      <CheckboxMark mark={state() === 'done' ? 'check' : null} round />
      <View class={dot().class} style={[dot().rest, { opacity: current }]} />
    </View>
  );
}

/**
 * The step marks on a bar, a `ProgressStep` each, in the bar's frame (a child of `Progress`). The bar
 * runs from the first mark's middle to the last's, so the row hangs half a mark past each end
 * (`progressStepSize()`): give the `Progress` that room at its sides. The bar's `value` is the app's:
 * 0 at the first step, 100 at the last.
 */
export function ProgressSteps(props: ProgressStepsProps) {
  const [, rest] = split(props, ['children', 'class', 'classList', 'style']);
  const height = () => ProgressContext()?.height() ?? barHeight();
  // Each step takes its place in the row as it is made; the count tells which is last.
  const count = signal(0);
  const made = { count: 0 };
  const steps = {
    join: (): number => {
      const index = made.count++;
      count.set(made.count);
      return index;
    },
    count: (): number => count(),
  };
  return (
    <ProgressStepsContext.Provider value={steps}>
      <View
        role="list"
        {...rest}
        class={props.class}
        classList={props.classList}
        style={[progressStepsLook.steps(height()), props.style ?? null]}
      >
        {props.children}
      </View>
    </ProgressStepsContext.Provider>
  );
}

/** What a screen reader says of each state. */
const stateWords = {
  done: 'ui.progress.stepDone',
  current: 'ui.progress.stepCurrent',
  upcoming: 'ui.progress.stepUpcoming',
} as const;

/**
 * A step: its mark, and a label under it when the child is a string. The label names it for screen
 * readers, followed by where it stands.
 */
export function ProgressStep(props: ProgressStepProps) {
  const [, rest] = split(props, [
    'state',
    'children',
    'class',
    'classList',
    'style',
    'accessibilityLabel',
  ]);
  const state = (): ProgressStepState => props.state ?? 'upcoming';
  const look = progressStepsLook;
  // The label's ink is the step's class (the app's `class` after it); its box stays a style.
  const ink = () => lookClasses({ color: look.labelInk(state()) });
  const row = ProgressStepsContext();
  const index = row?.join() ?? 0;
  const place = (): ProgressStepPlace => {
    const n = row?.count() ?? 1;
    return index === 0 ? 'first' : index === n - 1 ? 'last' : 'middle';
  };
  const kids = computed(() => props.children);
  return (
    <View
      role="group"
      accessibilityLabel={
        props.accessibilityLabel ??
        (typeof kids() === 'string'
          ? t('ui.progress.stepLabel', {
              label: kids() as string,
              state: t(stateWords[state()]),
            })
          : undefined)
      }
      {...rest}
      class={joinClass(ink().class, props.class)}
      classList={props.classList}
      style={[look.step, props.style ?? null]}
    >
      <ProgressStepMark state={state} />
      <If when={typeof kids() === 'string'} else={kids()}>
        <View style={look.labelBox(place())}>
          <Text style={look.label(state())}>{kids() as string}</Text>
        </View>
      </If>
    </View>
  );
}

// Shared progress primitives

/**
 * The sweep of indeterminate bars: a third of the track crossing it and
 * back over `motion.sweep`'s cycle, eased in and out, looped natively, so no JS
 * runs per crossing; it rests in the middle with reduced motion. A single indeterminate
 * `Progress` runs one on its own; make one in a component (it stops with it) to move
 * several bars in lockstep, and pass it to the `Progress` of each such bar.
 */
export function progressSweep(): ProgressSweep {
  return sweepLoop(() => true);
}

/** A sweep that loops while `active` holds; it rests in the middle with reduced motion. */
function sweepLoop(active: () => boolean): ProgressSweep {
  const sweep = createAnimatedValue(0);
  const travel = createAnimatedValue(0);
  let dual:
    | {
        readonly lead: AnimatedValue;
        readonly follow: AnimatedValue;
      }
    | undefined;
  let trackWidth = 0;
  let previous: 'single' | 'dual' | undefined;
  const dualValues = () =>
    (dual ??= {
      lead: createAnimatedValue(0),
      follow: createAnimatedValue(0),
    });
  effect(() => {
    const mode = control('progress').sweep;
    if (!active()) {
      void sweep.stop();
      if (dual) {
        void dual.lead.stop();
        void dual.follow.stop();
      }
      previous = undefined;
      return;
    }
    if (mode === 'dual') {
      const pair = dualValues();
      if (previous === 'single') void sweep.stop();
      if (trackWidth) travel.set(trackWidth);
      if (reduceMotion()) {
        // A 40% and a 60% bar centred in the track.
        pair.lead.set(0.3);
        pair.follow.set(0.2);
      } else {
        const timing = motion.sweep;
        const options = {
          duration: timing.duration,
          easing: timing.timingFunction,
          iterations: 'infinite' as const,
          frameRate: SWEEP_FRAME_RATE,
        };
        // WinUI's indeterminate ProgressBar (ProgressBar.xaml / ProgressBar.cpp): a 40% lead bar
        // moves from -100% to 300% of its own width over the first 75% of the cycle, then holds;
        // a 60% follow bar holds at -150% for the first 37.5%, then moves to 166% of its width.
        void pair.lead.keyframes(
          [-0.4, { offset: 0.75, value: 1.2 }, { offset: 1, value: 1.2 }],
          options,
        );
        void pair.follow.keyframes(
          [{ offset: 0, value: -0.9 }, { offset: 0.375, value: -0.9 }, 0.996],
          options,
        );
      }
      previous = 'dual';
      return;
    }
    if (previous === 'dual' && dual) {
      void dual.lead.stop();
      void dual.follow.stop();
    }
    if (trackWidth) travel.set((trackWidth * 2) / 3);
    if (reduceMotion()) sweep.set(0.5);
    else {
      const timing = motion.sweep;
      void sweep.keyframes([0, 1], {
        duration: timing.duration,
        easing: timing.timingFunction,
        iterations: 'infinite',
        frameRate: SWEEP_FRAME_RATE,
        direction: 'alternate',
      });
    }
    previous = 'single';
  });
  cleanup(() => {
    void sweep.stop();
    if (dual) {
      void dual.lead.stop();
      void dual.follow.stop();
    }
  });
  return {
    onLayout: ({ bounds }) => {
      trackWidth = bounds.size.width;
      travel.set(
        control('progress').sweep === 'dual'
          ? trackWidth
          : (trackWidth * 2) / 3,
      );
    },
    sweep,
    travel,
    get dual() {
      return control('progress').sweep === 'dual' ? dualValues() : undefined;
    },
  };
}

/** A step's mark size: the page's control size (16 points with a pointer, 20 on a touch screen); the dot it centres is the shared `dot`'s dot at `choice.size`. */
export const progressStepSize = (): number => controlSize.control;

// Private helpers & looks

/** The frames a second an indeterminate bar's sweep asks for: it crosses the whole track, so a small loop's 30 would step. */
const SWEEP_FRAME_RATE = 60;

/** What the steps under a `Progress` read: the bar's height, to centre the marks on it. */
const ProgressStepsContext = context<{
  join: () => number;
  count: () => number;
} | null>(null);

/** What a `Progress` and its parts read and leave: the bar's height and value, and the heading
 * row's label and value slots. */
type ProgressContextValue = {
  height: () => number;
  value: () => number;
  indeterminate: () => boolean;
  labelText: () => string | null;
  setLabelText: (text: string | null) => void;
  setLabel: (node: JSX.Element | null) => void;
  setValue: (node: JSX.Element | null) => void;
};

const ProgressContext = context<ProgressContextValue | null>(null);

function useProgress() {
  const ctx = ProgressContext();
  if (!ctx) throw new Error('Progress parts must be used within <Progress>');
  return ctx;
}

/** The heading label's ink and weight as classes; a caller's `class` follows them. */
function progressLabelLook() {
  return lookClasses({
    color: colors.foreground,
    fontWeight: font.weight('body'),
  });
}

/** The heading label's type, as a style over the caller's. */
function progressLabelStyle(): TextStyle {
  return { fontSize: controlSize.label };
}

/** The heading value's ink and weight as classes; a caller's `class` follows them. */
function progressValueLook() {
  return lookClasses({
    color: colors.mutedForeground,
    fontWeight: font.weight('body'),
  });
}

/** The heading value's type and alignment, as a style over the caller's. */
function progressValueStyle(): TextStyle {
  return {
    fontSize: controlSize.label,
    textAlign: 'right',
  };
}

/** The room a step's label takes under its mark: one line of the label's size and the gap above. */
const stepLabelRoom = 22;

/** The widest a step's label gets. A middle label is centred under its mark; the first starts at its mark's outer edge, the last ends at its. */
const stepLabelWidth = 64;

/** Where a step sits in its row: the ends keep their labels inside the bar's ends. */
type ProgressStepPlace = 'first' | 'middle' | 'last';

/** A `ProgressSteps`' and `ProgressStep`'s parts as the styles they wear (spread each one onto the part
 * that matches its name). `height` is the bar's. */
interface ProgressStepsLook {
  /** The row of marks (`ProgressSteps`): over the bar's length, the first mark's middle at the bar's start and
   * the last's at its end, so it hangs half a mark past each end; centred on the bar; room under it for the
   * labels. Laid out left to right whatever the reading direction, as the bar fills. */
  steps(height: number): ViewStyle;
  /** One step (`ProgressStep`): a mark wide, its label hanging under it. */
  readonly step: ViewStyle;
  /** A step's mark (`ProgressStepMark`): a ring, sunk like a field; the current one's edge is the accent. */
  mark(state: ProgressStepState): ViewStyle;
  /** The dot inside the current step's ring. */
  readonly dot: ViewStyle;
  /** A step's label (`ProgressStep`'s text): a box centred under the mark, its `place` telling the
   * ends (the first starts at its mark's outer edge, the last ends at its) from a step between. */
  labelBox(place: ProgressStepPlace): ViewStyle;
  /** The label's ink: the current step's and the done ones' the page's, the ones to come muted. */
  labelInk(state: ProgressStepState): string;
  /** The label's type: the current step's in medium weight. */
  label(state: ProgressStepState): TextStyle;
}

/** The look of the steps on a bar. */
/** The face a done step turns over to: a checked box's. */
const litFace = (): ViewStyle =>
  control('choice').checkedStyle ?? controlFace('primary').style;

/** A done step's ring: the checked face's fill, edge and shadow. */
const doneFace = (): ViewStyle => {
  const face = litFace();
  return { ...choiceFaceStyle(face), boxShadow: face.boxShadow };
};

const progressStepsLook: ProgressStepsLook = {
  steps: (height: number): ViewStyle => ({
    alignSelf: 'stretch',
    direction: 'ltr',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginHorizontal: -progressStepSize() / 2,
    marginTop: -(progressStepSize() + height) / 2,
    paddingBottom: stepLabelRoom,
  }),
  get step(): ViewStyle {
    return { width: progressStepSize(), height: progressStepSize() };
  },
  mark: (state: ProgressStepState): ViewStyle => {
    const choiceW = control('choice');
    return {
      width: progressStepSize(),
      height: progressStepSize(),
      borderRadius: progressStepSize() / 2,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth:
        state === 'done'
          ? faceEdgeWidth(litFace(), stroke.control)
          : stroke.control,
      // Sunk like a choice's well: the `choice` recipe's face, an edge in the colour the theme
      // gives it, and the shade its face hangs off.
      backgroundColor: choiceW.face ?? 'transparent',
      backgroundImage: 'none',
      borderColor: choiceW.edge.color ?? 'transparent',
      boxShadow: choiceW.shadow,
      // The step's state is the app's (`done` / `current` / `upcoming`), not a press or hover `nsh`
      // draws, so it is read here rather than said in a state style.
      ...(state === 'current' ? { borderColor: colors.primaryLine } : {}),
      // Done, the ring turns over to a checked box's face (the `primary` surface where the theme
      // states none), so the steps behind the reader are lit as a checkbox that is ticked.
      ...(state === 'done' ? doneFace() : {}),
    };
  },
  get dot(): ViewStyle {
    // The dot the shared `dot` leaves inside a step as wide as the radio's ring.
    const size = control('dot').dot(control('choice').size).size;
    return {
      position: 'absolute',
      width: size,
      height: size,
      borderRadius: size / 2,
      backgroundColor: colors.primary,
    };
  },
  labelBox: (place: ProgressStepPlace): ViewStyle => ({
    position: 'absolute',
    top: progressStepSize() + 6,
    start:
      place === 'first'
        ? 0
        : place === 'last'
          ? progressStepSize() - stepLabelWidth
          : (progressStepSize() - stepLabelWidth) / 2,
    width: stepLabelWidth,
    alignItems:
      place === 'first'
        ? 'flex-start'
        : place === 'last'
          ? 'flex-end'
          : 'center',
  }),
  labelInk: (state: ProgressStepState): string =>
    state === 'upcoming' ? colors.mutedForeground : colors.foreground,
  label: (state: ProgressStepState): TextStyle => ({
    fontSize: controlSize.detail,
    fontWeight: state === 'current' ? '600' : '400',
  }),
};

/** The sweep an indeterminate bar's third follows: the two values a `ProgressSweep` holds. */
interface BarSweep {
  readonly sweep: AnimatedValue;
  readonly travel: AnimatedValue;
  /** The two channels of a dual sweep (`progress.sweep: "dual"`), when a shared or own sweep has them. */
  readonly dual?: {
    readonly lead: AnimatedValue;
    readonly follow: AnimatedValue;
  };
}

/** Options of a bar's look. */
interface BarLookOptions {
  /** The track's and the fill's height, default the `track` recipe's progress height (6, 4 or 3). */
  height?: number;
  /** The fill's tone: the citrus run by default, or the app's own. */
  tone?: Live<Tone | undefined>;
  /** The bar has no value yet (pass the same to the `Progress`'s `indeterminate`). */
  indeterminate?: Live<boolean | undefined>;
  /** The sweep an indeterminate bar's third follows, read where the fill is drawn. */
  sweep?: Live<BarSweep | undefined>;
}

/** A bar's parts as the classes and styles they wear. */
interface BarLook {
  /** The track's ground, shade and corners: a class on the track, the app's `trackClass` after. */
  readonly trackClass: string;
  /** The track's style: its height and corners, over its class. */
  readonly trackStyle: ViewStyle;
  /** The fill's ground or run and its corners, and the width it glides from. */
  readonly indicatorClass: string;
  /** The fill's style: its height, corners and paint, and where it stands. */
  readonly indicatorStyle: ViewStyle;
  /** The second bar of a dual sweep (`progress.sweep: "dual"`): its clip and moving fill. */
  readonly secondary?: {
    readonly trackStyle: ViewStyle;
    readonly indicatorClass: string;
    readonly indicatorStyle: ViewStyle;
  };
}

/** The `progress` recipe's track height (points), unless a caller states one. */
function barHeight(height?: number): number {
  return height ?? control('progress').height;
}

/** A bar's track, `height` points tall (default the `progress` recipe's height): the groove the
 * shared `track` states — its fill, edge and shade — so one recipe settles a slider's and a bar's
 * track instead of a per-theme table. */
function barTrack(height?: number): ViewStyle {
  const h = barHeight(height);
  const r = control('track');
  return {
    height: h,
    borderRadius: grooveRadius(h),
    overflow: 'hidden',
    backgroundColor: r.face,
    ...(r.shadow === undefined ? {} : { boxShadow: r.shadow }),
  };
}

/** A bar's fill, `height` points tall (default the theme's `progress.height` slot): the `fill`
 * finish's gradient (the run a slider's range draws too), or a tone's color (`up` for done,
 * `warn`, `destructive`; `accent` is the run). Neither has an edge, so a tone's bar and the run
 * read as one kind of bar. */
function barFill(height?: number, tone?: Tone): ViewStyle {
  const h = barHeight(height);
  const gradient = control('fill').gradient;
  const fill =
    tone && tone !== 'primary'
      ? { backgroundColor: toneColor(tone) }
      : gradient === null
        ? {}
        : { backgroundImage: gradient };
  return { height: h, borderRadius: grooveRadius(h), ...fill };
}

/**
 * A bar's parts: the track on the shared `track` at the recipe's height, and a fill that
 * glides to each new value, or, indeterminate, a third of the track following `sweep`.
 */
function barLook(value: Live<number>, o?: BarLookOptions): BarLook {
  const height = () => barHeight(o?.height);
  const indeterminate = () => !!read(o?.indeterminate);
  const track = () => lookClasses(barTrack(height()));
  const fill = () => lookClasses(barFill(height(), read(o?.tone)));
  const dual = () => {
    if (!indeterminate() || control('progress').sweep !== 'dual')
      return undefined;
    const sweep = read(o?.sweep);
    return sweep?.dual ? { sweep, branch: sweep.dual } : undefined;
  };
  return {
    get trackClass(): string {
      return track().class ?? '';
    },
    get trackStyle(): ViewStyle {
      return track().rest ?? {};
    },
    get indicatorClass(): string {
      const width = dual() ? 'w-2/5' : 'w-1/3';
      return joinClass(indeterminate() ? width : glide(), fill().class) ?? '';
    },
    get indicatorStyle(): ViewStyle {
      const body = fill().rest ?? {};
      if (!indeterminate())
        return { ...body, translate: remaining(read(value) ?? 0) };
      const useDual = dual();
      if (useDual) {
        return {
          ...body,
          transform: [
            { translateX: useDual.branch.lead.mul(useDual.sweep.travel) },
          ],
        };
      }
      const sweep = read(o?.sweep);
      return sweep
        ? {
            ...body,
            transform: [{ translateX: sweep.sweep.mul(sweep.travel) }],
          }
        : { ...body, translate: '100% 0' };
    },
    get secondary(): BarLook['secondary'] {
      const useDual = dual();
      if (!useDual) return undefined;
      const h = height();
      const body = fill().rest ?? {};
      return {
        trackStyle: {
          position: 'absolute',
          top: 0,
          start: 0,
          end: 0,
          height: h,
          borderRadius: grooveRadius(h),
          overflow: 'hidden',
          pointerEvents: 'none',
        },
        indicatorClass: joinClass('w-3/5', fill().class) ?? '',
        indicatorStyle: {
          ...body,
          transform: [
            { translateX: useDual.branch.follow.mul(useDual.sweep.travel) },
          ],
        },
      };
    },
  };
}

/**
 * A determinate fill's classes: the whole track's width, slid back by what
 * is left to do (`barRemaining`), so a new value glides there over the theme's
 * `motion.instant` (and a new tone fades in); the track clips it. At once with reduced motion.
 */
const glide = (): string => `w-full ${motionClass(['transform', 'colors'])}`;

/** A determinate fill's `translate` for `value` percent (0 to 100). */
const remaining = (value: number): string => `${clamp(value) - 100}% 0`;

/** A percentage held between 0 and 100. */
const clamp = (value: number): number => Math.max(0, Math.min(100, value));
