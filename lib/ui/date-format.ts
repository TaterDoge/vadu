// Dates, months and weekdays written in the user's locale.

import { locale, localeSettings } from 'nsh';
import { availableLocales } from 'nsh/i18n';

/**
 * The language the app's text is shown in, as `t()` picks it: the first of the user's preferred
 * languages (`localeSettings().languages`) the app has translations in, a language matching by
 * its tag or a shorter one (`en-GB` by `en`), else `locale()`. Date words (month and weekday
 * names, AM and PM) use it so they read in the language around them; the order and form of a date
 * still follow the user's region (`shortDatePattern`, `hourCycle`). Reactive.
 */
export function textLocale(): string {
  const translated = new Set(availableLocales());
  for (const tag of localeSettings().languages) {
    for (
      let probe = tag;
      probe;
      probe = probe.slice(0, Math.max(0, probe.lastIndexOf('-')))
    ) {
      if (translated.has(probe)) return tag;
    }
  }
  return locale();
}

type DateField = 'year' | 'month' | 'day';
type PatternToken =
  | { kind: 'literal'; text: string }
  | { kind: 'field'; field: DateField; length: number };

const isLetter = (char: string) =>
  (char >= 'a' && char <= 'z') || (char >= 'A' && char <= 'Z');

/** Splits an ICU date pattern into its date fields and literal text. Quoted text is literal; a
 * repeated letter is one field whose length chooses its width (`M` month number, `MM` padded,
 * `MMM` short name, `MMMM` long name; `y` year, `yy` two digits). */
function parsePattern(pattern: string): PatternToken[] {
  const tokens: PatternToken[] = [];
  let literal = '';
  let i = 0;
  const flush = () => {
    if (literal) tokens.push({ kind: 'literal', text: literal });
    literal = '';
  };
  while (i < pattern.length) {
    const char = pattern[i]!;
    if (char === "'") {
      if (pattern[i + 1] === "'") {
        literal += "'";
        i += 2;
        continue;
      }
      i += 1;
      while (i < pattern.length) {
        if (pattern[i] === "'") {
          if (pattern[i + 1] === "'") {
            literal += "'";
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        literal += pattern[i]!;
        i += 1;
      }
      continue;
    }
    if (isLetter(char)) {
      flush();
      const start = i;
      while (i < pattern.length && isLetter(pattern[i]!)) i += 1;
      const field = pattern.slice(start, i);
      if (/^[yMd]+$/.test(field)) {
        tokens.push({
          kind: 'field',
          field: field[0] === 'y' ? 'year' : field[0] === 'M' ? 'month' : 'day',
          length: field.length,
        });
      } else {
        // Other pattern letters (weekday, era) are not part of a short date pattern: keep the
        // text as it was written rather than dropping it.
        literal += field;
      }
      continue;
    }
    literal += char;
    i += 1;
  }
  flush();
  return tokens;
}

/** Formats the date parts of `date` in `shortDatePattern`, in the user's locale and digits. */
function formatDatePattern(date: Date): string {
  const pattern = localeSettings().shortDatePattern || 'y-MM-dd';
  const tokens = parsePattern(pattern);
  const options: Intl.DateTimeFormatOptions = { timeZone: 'UTC' };
  for (const token of tokens) {
    if (token.kind !== 'field') continue;
    if (token.field === 'year')
      options.year = token.length === 2 ? '2-digit' : 'numeric';
    if (token.field === 'month')
      options.month =
        token.length >= 4
          ? 'long'
          : token.length === 3
            ? 'short'
            : token.length === 2
              ? '2-digit'
              : 'numeric';
    if (token.field === 'day')
      options.day = token.length >= 2 ? '2-digit' : 'numeric';
  }
  const formatter = new Intl.DateTimeFormat(textLocale(), options);
  const parts = formatter.formatToParts(date);
  const values: Partial<Record<DateField, string>> = {};
  for (const part of parts) {
    if (part.type === 'year' || part.type === 'month' || part.type === 'day')
      values[part.type] = part.value;
  }
  return tokens
    .map((token) => {
      if (token.kind === 'literal') return token.text;
      return values[token.field] ?? '';
    })
    .join('');
}

/** The clock a time field counts its hours on when the app names none: the user's own, in the two
 * forms `nsh/base` draws. Reactive. */
export function userHourCycle(): 'h12' | 'h23' {
  const cycle = localeSettings().hourCycle;
  return cycle === 'h11' || cycle === 'h12' ? 'h12' : 'h23';
}

/** A date picker value (`YYYY-MM-DD` or `YYYY-MM-DDTHH:mm[:ss]`) as the trigger writes it: its
 * date in the user's `shortDatePattern`, and its time in the locale's clock (`hourCycle`). A
 * value that is not an ISO date is returned as it was given. */
export function formatDateValue(value: string): string {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(value);
  if (!match) return value;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = match[4] === undefined ? undefined : Number(match[4]);
  const minute = match[5] === undefined ? undefined : Number(match[5]);
  const second = match[6] === undefined ? undefined : Number(match[6]);
  const date = new Date(
    Date.UTC(year, month - 1, day, hour ?? 12, minute ?? 0, second ?? 0),
  );
  const dateText = formatDatePattern(date);
  if (hour === undefined || minute === undefined) return dateText;
  const time = new Intl.DateTimeFormat(textLocale(), {
    ...(second === undefined
      ? { timeStyle: 'short' }
      : { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    hourCycle: localeSettings().hourCycle,
    timeZone: 'UTC',
  } as Intl.DateTimeFormatOptions).format(date);
  return `${dateText} ${time}`;
}

/** A month's name (`month` 1 is January) in the app's text language (`textLocale()`), long (`January`) or short
 * (`Jan`). */
export function formatMonthName(
  month: number,
  width: 'long' | 'short' = 'long',
): string {
  const safe = Math.min(12, Math.max(1, Math.round(month)));
  return new Intl.DateTimeFormat(textLocale(), {
    month: width,
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(2024, safe - 1, 15, 12)));
}

/** Whether a language writes its weekdays in Han characters, where the short form (`周日`) repeats the
 * word for "week" and the narrow one (`日`) says the day. */
const isHan = (text: string) => /\p{Script=Han}/u.test(text);

/** A weekday's name (`day` 0 is Sunday) in the app's text language (`textLocale()`), long (`Sunday`)
 * or as a calendar heads its columns: two letters (`Su`), one character in Chinese, Japanese and
 * Korean (`日`, `일`). */
export function formatWeekdayName(
  day: number,
  width: 'long' | 'column' = 'long',
): string {
  // 1 January 2023 is a Sunday.
  const date = new Date(Date.UTC(2023, 0, 1 + (day % 7), 12));
  const name = (weekday: 'long' | 'short' | 'narrow') =>
    new Intl.DateTimeFormat(textLocale(), { weekday, timeZone: 'UTC' }).format(
      date,
    );
  if (width === 'long') return name('long');
  const short = name('short');
  return isHan(short) ? name('narrow') : short.slice(0, 2);
}

/** The twelve month names in the app's text language (`textLocale()`), from January. */
export function monthNames(width: 'long' | 'short' = 'short'): string[] {
  return Array.from({ length: 12 }, (_, index) =>
    formatMonthName(index + 1, width),
  );
}
