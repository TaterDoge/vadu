// The one outline look: an edge with no fill, in every theme.

import type { ViewStyle } from 'nsh';

import { control } from './theme';

/**
 * The resting paint of an `outline` variant, shared by `Button`, `Toggle` and `Bubble`: the theme's
 * edge (`controls.button.outline.edge`) round no fill and no shadow.
 */
export function outlineStyle(): ViewStyle {
  return {
    backgroundColor: 'transparent',
    borderColor: control('button').outlineEdge,
    boxShadow: 'none',
  };
}
