// Scrollbar: `scrollbarTheme` and the `Scrollbar` that wears it.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import { platform, reduceMotion, split } from 'nsh';
import {
  Scrollbar as BaseScrollbar,
  type ScrollbarProps as BaseScrollbarProps,
  type ScrollbarTheme,
} from 'nsh/base';

/** When the scrollbar shows (`mode`), from `nsh/base`. */
export type { ScrollbarMode } from 'nsh/base';

import { cssMotion } from '../../lib/ui/motion';
import { feedback, motion } from '../../lib/ui/theme';
import { joinClass } from '../../lib/ui/utils';

/** Theme layer on `nsh/base` Scrollbar. Every base prop passes through. */
export type ScrollbarProps = BaseScrollbarProps;

/** The bar itself: `Scrollbar` adds the static `setTheme` to it. */
function Bar(props: ScrollbarProps) {
  // The theme's bar for this axis, read where it is painted: `selectTheme` and a switch of
  // appearance redraw the classes and the thumb's timing.
  const part = () =>
    ((props.axis ?? 'vertical') === 'horizontal'
      ? scrollbarTheme.horizontal
      : scrollbarTheme.vertical) ?? {};
  const [, rest] = split(props, [
    'class',
    'thumbClass',
    'thumbStyle',
    'mode',
    'motion',
    'axis',
  ]);
  return (
    <BaseScrollbar
      {...rest}
      axis={props.axis}
      mode={props.mode ?? scrollbarTheme.mode}
      motion={props.motion ?? scrollbarTheme.motion}
      class={joinClass(part().class ?? '', props.class)}
      thumbClass={joinClass(part().thumbClass ?? '', props.thumbClass)}
      thumbStyle={[part().thumbStyle ?? null, props.thumbStyle ?? null]}
    />
  );
}

/**
 * A scroll bar for the scroll view or list named by `scroll`.
 * `setTheme` paints the same bar on every view that still uses the platform indicator.
 */
export const Scrollbar = Bar as typeof Bar & {
  /**
   * Installs `theme` on every scroll view and list. No argument uses this package's look.
   * `null` gives the views the platform indicator back.
   */
  setTheme(theme?: ScrollbarTheme | null): void;
};

Scrollbar.setTheme = (theme?: ScrollbarTheme | null) => {
  BaseScrollbar.setTheme(theme === undefined ? scrollbarTheme : theme);
};

/** The colors of a scrollbar's parts (`theme`), from `nsh/base`. */
export type { ScrollbarTheme };

// Shared scrollbar primitives

/**
 * The scroll bars every scroll view and list wears, in place of the
 * platform's indicator: gpui-component's design.
 * They show while the content scrolls and while the pointer is over them
 * (pointing at a hidden thumb slides it in from the edge), fade in over
 * 300 ms and out over 500 ms, 2 s after the last scroll, drag or hover.
 * The track is 16 points thick over the view's edge (the widest thumb and
 * an inset of 4 on each side, 2 on a touch screen); the thumb is 6 points
 * at rest (3, the system's indicator, on a touch screen), 8 and darker
 * under the pointer or while dragged, reached by a scale from the edge it sits on, paced by
 * `motion.fast`. Its fill is the muted foreground at `state.rest-opacity`,
 * `state.pressed-opacity` under the pointer or dragged.
 */
export const scrollbarTheme: ScrollbarTheme = {
  mode: 'hover',
  motion: {
    idle: 2000,
    enter: 300,
    exit: 500,
    entrance: 'fade',
    thumbHoverEntrance: 'slideAndFade',
  },
  // The thumb's fill is in its classes: a hover is a class (`hover:`), and the opacities it wears
  // are the theme's `state.rest-opacity` and `state.pressed-opacity`, written into the string.
  get vertical() {
    return {
      // density: the indicator's inset, 4 points with a pointer and 2 on touch; no `metrics` step
      // is 2/4.
      class: `absolute inset-y-0 right-0 w-4 items-end ${touch ? 'p-0.5' : 'p-1'}`,
      // Grows inward from the bar's right edge, the one it sits on: `origin-right`, so a press and
      // a hover widen it toward the content instead of off the view's edge.
      // density: `thickness`, 6 points with a pointer and 3 on touch.
      thumbClass: `${touch ? 'w-[3px]' : 'w-1.5'} rounded-full origin-right hover:scale-x-[${engagement}] active:scale-x-[${engagement}] ${thumbFill()}`,
      thumbStyle: thumbMotion(),
    };
  },
  get horizontal() {
    return {
      // density: the indicator's inset, 4 points with a pointer and 2 on touch (`vertical`'s).
      class: `absolute inset-x-0 bottom-0 h-4 items-end ${touch ? 'p-0.5' : 'p-1'}`,
      // density: `thickness`, 6 points with a pointer and 3 on touch.
      thumbClass: `${touch ? 'h-[3px]' : 'h-1.5'} rounded-full origin-bottom hover:scale-y-[${engagement}] active:scale-y-[${engagement}] ${thumbFill()}`,
      thumbStyle: thumbMotion(),
    };
  },
};

// Private helpers & looks

/** Whether the screen is a finger's, which takes a thinner bar and its smaller inset. */
const touch = !platform.desktop;

/** The thumb's thickness at rest: 6 points, or 3, the system's indicator, on a touch screen.
 *
 * density: the platform's own scroll indicator — 6 points with a pointer, 3 on a touch screen, as
 * macOS, iOS and Android draw them; no `metrics` step is 3/6. */
const thickness = touch ? 3 : 6;

/** The thumb's thickness under the pointer or while dragged: 8 points. It is reached by a scale
 * from the bar's outer edge, so the thumb keeps its place and no layout property moves; the caps
 * grow with the box, rounding 4 × 3 instead of 4 × 4 — a third of a point of anisotropy, at rest
 * again as soon as the pointer leaves. */
const engaged = 8;
const engagement = Number((engaged / thickness).toFixed(4));

/** The thumb's transition: its size and its fill, paced by the theme's `motion.fast`, and none of
 * it when motion is reduced (the thumb then takes the new size and fill at once). */
const thumbMotion = () => ({
  transitionProperty: reduceMotion() ? 'none' : 'transform, background-color',
  ...cssMotion(motion.fast),
});

/** The thumb's fill: the muted foreground at `feedback.passive.restOpacity`, so it sits quiet over
 * the rows, rising to `feedback.passive.pressedOpacity` while the pointer is over it or it is dragged, which is the
 * step an engaged control's content takes: every theme darkens it. Built in the class string
 * because a hover is the classes' (`hover:`), read on each render, so a theme with other opacities
 * repaints, and a role, so a switch of appearance recolours it. */
const thumbFill = (): string => {
  const rest = Math.round(feedback.passive.restOpacity * 100);
  const engaged = Math.round(feedback.passive.pressedOpacity * 100);
  return `bg-muted-foreground/${rest} hover:bg-muted-foreground/${engaged} active:bg-muted-foreground/${engaged}`;
};
