// The outline look shared by controls: an edge, over the light fill the theme gives it or none.

import type { ViewStyle } from 'nsh';

import { control, feedback } from './theme';

/** The resting paint of an `outline` variant (`controls.button.outline`). */
export function outlineStyle(): ViewStyle {
  return control('button').outline.style;
}

/** An outline control under the pointer: its own hover fill, or the theme's state layer; the edge stays. */
export function outlineHover(): ViewStyle {
  const { edge, hover } = control('button').outline;
  return {
    ...(hover === null ? feedback.hoverStyle() : { backgroundColor: hover }),
    borderColor: edge,
  };
}

/** A press on an outline control: its own pressed fill, or the theme's state layer; the edge stays. */
export function outlinePress(compact = false): ViewStyle {
  const { edge, press } = control('button').outline;
  return {
    ...feedback.press('ghost', { compact }).activeStyle,
    ...(press === null ? {} : { backgroundColor: press }),
    borderColor: edge,
  };
}
