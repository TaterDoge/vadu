// Numbers and percentages written in the user's locale.

import { textLocale } from './date-format';

const formats = new Map<string, Intl.NumberFormat>();

/** One formatter per language and form: a value that moves writes itself every frame. */
function formatter(
  key: string,
  options: Intl.NumberFormatOptions,
): Intl.NumberFormat {
  const tag = textLocale();
  const id = `${tag} ${key}`;
  let format = formats.get(id);
  if (!format) {
    format = new Intl.NumberFormat(tag, options);
    formats.set(id, format);
  }
  return format;
}

/** A number in the language of the app's text (`textLocale()`): `1,234.5`, `1.234,5`. `fraction`
 * fixes how many decimals it has; without it the number keeps its own. Reactive. */
export function formatNumber(value: number, fraction?: number): string {
  return formatter(`number ${fraction ?? ''}`, {
    minimumFractionDigits: fraction ?? 0,
    maximumFractionDigits: fraction ?? 20,
  }).format(value);
}

/** A share out of 100 as a whole percentage in the language of the app's text: `42%`, `42 %`.
 * Reactive. */
export function formatPercent(value: number): string {
  return formatter('percent', {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(Math.round(value) / 100);
}
