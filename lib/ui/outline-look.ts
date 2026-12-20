// The shared outline control look: the standard button's outline face, edge, shadow and sheen.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import { token, type ViewStyle } from 'nsh';

import { control, terminal } from './theme';

/**
 * The resting paint of the standard outline control (`controls.button.outline`): its resolved face
 * (fill, shadow and sheen) under its whole edge, shared by Button and the Select outline trigger.
 */
export function outlineFaceStyle(): ViewStyle {
  const { face, style } = control('button').outline;
  return {
    backgroundColor: face ?? (terminal ? token('secondary') : 'transparent'),
    ...style,
  };
}
