// The type of a key's name, shared by `Kbd` and controls that show a shortcut in a field.

import type { TextStyle } from 'nsh';

import { font } from './theme';

/** A key's name: the detail role's size, the label role's weight, one line. */
export function kbdKeyText(): TextStyle {
  return {
    fontSize: font.size('detail'),
    fontWeight: font.weight('label'),
    numberOfLines: 1,
  };
}
