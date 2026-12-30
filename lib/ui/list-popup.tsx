// The list look shared by the select, the combobox and the pickers.

import type { JSX, ViewStyle } from 'nsh';
import { Text, View } from 'nsh';
import type { SelectEntry, SelectGroup } from 'nsh/base';

import {
  currentRowInk,
  disabledClass,
  fillInkClass,
  popupRowGroup,
  pressedClass,
} from './feedback';
import { type FieldSize, fieldSize } from './field-look';
import { Check, ChevronRight, Icon, X } from './icons';
import { popupHost } from './layer';
import {
  inkClass,
  joinClass,
  lookClasses,
  strokeWidthClass,
  weightClass,
} from './look';
import { motionClass } from './motion';
import {
  backdrop,
  itemRadius,
  itemSpacing,
  listPadding,
  type MenuPresentation,
  menuPresentsPopup,
  popInStyles,
  popupSurface,
  rowVerticalPad,
  sheetTopBand,
} from './popup';
import { controlSize } from './sizes';
import {
  colors,
  control,
  cornerCurve,
  font,
  resolveSurface,
  rounded,
  shape,
  stroke,
  surfaceBorderWidth,
  terminal,
} from './theme';
import { tabularNumerals } from './typography';
import { type Live, pointer, read } from './utils';

/** Options of `listPopup` and `listPopupProps`. */
interface ListboxPopupOptions {
  /** How the list presents itself; `"auto"` follows the platform and the window. */
  presentation?: MenuPresentation;
  /** With a pointer, at least this wide (the titles whole); a sheet spans the window anyway. */
  minWidth?: number;
  /** The room around what the popup holds, in place of a list's (`listPadding`): a calendar's. */
  padding?: number;
  /** Whether a highlighted row paints the theme's tint (the default). A touch list opened by a
   * press has no pointer to move the highlight, so its initial one is left quiet until the user
   * moves through it; the selected row's check still shows what is chosen. */
  highlight?: Live<boolean>;
}

/**
 * The list's surface: with a pointer a popup at the trigger that extends
 * it (the floating finish every popup wears, the theme's container corners, the
 * list's padding: `listPadding`) and comes in as a menu does (`popInStyles`: the theme's
 * `popoverEnter` preset); on a touch screen a sheet
 * at the bottom, its top corners rounded, at most 70% of the window high,
 * which slides up on its own. Not the raised finish: that is a control's,
 * and a theme may make it a tint over what is behind it, which a list floating over the page cannot be.
 */
export function listPopup(o?: ListboxPopupOptions): ViewStyle {
  if (menuPresentsPopup(o?.presentation)) {
    return {
      ...popupSurface(),
      ...(o?.padding === undefined ? listPadding() : { padding: o.padding }),
      ...(o?.minWidth ? { minWidth: o.minWidth } : {}),
      ...popInStyles().style,
    };
  }
  const modal = popupHost(
    resolveSurface({ layer: 'modal', host: 'popup' }),
  ).style;
  return {
    ...modal,
    borderTopWidth: surfaceBorderWidth(modal.borderColor as string | undefined),
    borderTopLeftRadius: shape.modal,
    borderTopRightRadius: shape.modal,
    ...cornerCurve,
    ...(o?.padding === undefined ? listPadding() : { padding: o.padding }),
    // The list's panel takes a style, not a grabber: its top padding still keeps the first
    // row out of the sheet's rounded corners, at least the modal corner radius.
    paddingTop: sheetTopBand().paddingTop,
    // The sheet's last row clears the home indicator: the window's safe area, 12 points over.
    paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)',
    maxHeight: '70%',
  };
}

/** The list's popup in its first frame (its `popupStartingStyle`), from which `listPopup`'s transition brings it in; none on a touch screen. */
export function listPopupStarting(
  o?: ListboxPopupOptions,
): ViewStyle | undefined {
  return menuPresentsPopup(o?.presentation)
    ? popInStyles().starting
    : undefined;
}

/** The list's popup while it leaves (its `popupEndingStyle`), with the theme's exit timing; none on a touch screen. */
function listPopupEnding(): ViewStyle | undefined {
  return pointer ? popInStyles().ending : undefined;
}

/**
 * A row of the list, its look on the row (`itemClass`; its corners are
 * `listPopupProps`'s `itemStyle`, concentric with the popup's): the theme's
 * highlight wash while highlighted (`focus:`, the keys or the pointer on it),
 * the fill and edge fading between rows as the highlight moves, a quieter wash while chosen in a popup, dimmed
 * while disabled. Every state is the row's class (`group`), so the list draws a
 * row's content once per item and the highlight moves without drawing.
 *
 * The row's ink is the ink of the face it lies on: the popup's with a pointer (`popover-foreground`),
 * the card's where a touch screen turns the list into a sheet.
 */
const optionBase = (o?: ListboxPopupOptions) =>
  `${popupRowGroup} ${strokeWidthClass('all', stroke.hairline)} border-transparent ${menuPresentsPopup(o?.presentation) ? 'text-popover-foreground' : 'text-card-foreground'} ${motionClass('colors')} ${pressedClass()} ${disabledClass()}`;

/**
 * What a select's or combobox's list takes besides its items (spread it):
 * 4 points from the trigger, 8 from the window's edges, the popup or sheet,
 * the scrim behind a sheet, the rows' look and corners (`itemRadius`).
 */
/** The material of a list popup: the popup on a pointer, the sheet's modal surface on touch. */
export function listPopupMaterial(o?: ListboxPopupOptions) {
  return popupHost(
    resolveSurface({
      layer: menuPresentsPopup(o?.presentation) ? 'popover' : 'modal',
      host: 'popup',
    }),
  );
}
/**
 * Base listbox popup props for selects and comboboxes: placement, the popup material
 * from `listPopupMaterial()`, rows, and the empty state.
 */
export function listPopupProps(o?: ListboxPopupOptions) {
  return {
    offset: 4,
    margin: 8,
    get popupMacos() {
      return listPopupMaterial(o).popupMacos;
    },
    get popupWindows() {
      return listPopupMaterial(o).popupWindows;
    },
    get popupClass(): string {
      return lookClasses(listPopup(o)).class;
    },
    get popupStyle(): ViewStyle {
      return lookClasses(listPopup(o)).rest ?? {};
    },
    get popupStartingStyle() {
      return listPopupStarting(o);
    },
    get popupEndingStyle() {
      return listPopupEnding();
    },
    get backdropClass(): string {
      return lookClasses(backdrop()).class;
    },
    get backdropStyle(): ViewStyle {
      return lookClasses(backdrop()).rest ?? {};
    },
    get itemClass(): string {
      const option = control('list').option;
      // A sheet marks the chosen row by its check alone; a popup's row wears the quieter wash too.
      const base = menuPresentsPopup(o?.presentation)
        ? `${optionBase(o)} ${option.selectedClass}`
        : optionBase(o);
      const row =
        read(o?.highlight) === false
          ? base
          : `${base} ${option.highlightClass} ${fillInkClass(option.highlightInk, 'focus')}`;
      return `${row} ${lookClasses(rounded(itemRadius())).class}`;
    },
    get itemStyle(): ViewStyle {
      // The radius is the row's class; the curve a class cannot say stays here.
      return lookClasses(rounded(itemRadius())).rest ?? {};
    },
  };
}

/**
 * The chevron of a trigger: its icon box takes only the room of its stroke
 * (half the box) in the row, so it turns about its own center; it points
 * down, and up while the list is open.
 */
export function Chevron(props: { open: boolean; hidden?: boolean }) {
  return (
    <View
      class={motionClass('transform')}
      style={{
        display: props.hidden ? 'none' : 'flex',
        marginHorizontal: -controlSize.check / 4,
        transform: [{ rotate: props.open ? '-90deg' : '90deg' }],
      }}
    >
      <Icon
        icon={ChevronRight}
        size={controlSize.check}
        tint={colors.mutedForeground}
      />
    </View>
  );
}

/** A trigger's 1-point border. */
const TRIGGER_BORDER = 1;

/** The most a trigger's text sits past an input's, so the fields of a form start on one line. */
const TRIGGER_PAST_FIELD = 2;

/** A trigger's text inset, and its padding at the end (the side the chevron or the clear button
 * sits on): a row's text inset in the list (`inset + pad`), so a chosen row lies title on title
 * under the trigger, up to `TRIGGER_PAST_FIELD` past an input's text where a theme's rows sit
 * deeper (WinUI). */
export const triggerPadding = (): number =>
  Math.min(
    itemSpacing.inset + itemSpacing.pad,
    fieldSize().pad + TRIGGER_PAST_FIELD,
  );

/** The clear button's inset from a trigger's end: centered where the chevron's lane is. The button is in the
 * select's view, outside the trigger, so its inset counts the trigger's 1-point border too. */
export const clearInset = (): number =>
  TRIGGER_BORDER +
  triggerPadding() +
  controlSize.check / 4 -
  controlSize.clear / 2;

/** Options of `clearButtonLook`. */
interface ClearButtonOptions {
  /** Over a `Picker`'s end, where its chevron was (a select's, a date picker's); in the row otherwise (a combobox's). */
  over?: boolean;
  /** The field's step whose height centers the button over its end. */
  size?: FieldSize;
}

/**
 * A clear button's look (spread it with `cleanable`; its name is the app's
 * `clearButtonAccessibilityLabel`, else `ui.clear`): a round target lit under the pointer, an
 * × in the muted color (a terminal's text ×, set after the value).
 */
export function clearButtonLook(o?: ClearButtonOptions) {
  return {
    clearButtonClass:
      'items-center justify-center rounded-full enabled:hover:bg-foreground/8 active:bg-secondary',
    get clearButtonStyle(): ViewStyle | undefined {
      return terminal
        ? undefined
        : o?.over
          ? {
              position: 'absolute',
              top: (fieldSize(o?.size).height - controlSize.clear) / 2,
              end: clearInset(),
              width: controlSize.clear,
              height: controlSize.clear,
            }
          : { width: controlSize.clear, height: controlSize.clear };
    },
    get clearButton() {
      return terminal ? (
        <Text class={inkClass(colors.mutedForeground)}>×</Text>
      ) : (
        <Icon
          icon={X}
          size={controlSize.clear - 6}
          tint={colors.mutedForeground}
        />
      );
    },
  };
}

/**
 * A row's content (`renderItem`): the title with its chosen mark (`group-selected:`), without a
 * weight change; `leading` before it (a flag, a dot, a face, an icon), `description` under it, `note`
 * after it. The least height and the chosen mark come from `controls.list.item` the theme's
 * `rowHeight` and `selectedMark` — so a theme can use a leading pill and its own pointer height
 * without components branching on the trigger's look.
 */
export function OptionRow(props: {
  item: SelectEntry;
  note?: string;
  leading?: JSX.Element;
  description?: string;
}) {
  const list = control('list');
  return (
    <View
      style={{
        position: 'relative',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minHeight: list.rowHeight[props.description ? 'detail' : 'title'],
        paddingVertical: rowVerticalPad(),
        // With the popup's inset, the trigger's text inset (`triggerPadding`): a select's chosen row lies over the trigger, title on title.
        paddingHorizontal: itemSpacing.pad,
      }}
    >
      {props.leading}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          class={weightClass(font.weight('body'))}
          style={{ numberOfLines: 1, fontSize: font.size('body') }}
        >
          {props.item.title}
        </Text>
        <If when={props.description}>
          <Text
            class={joinClass('text-muted-foreground', currentRowInk('color'))}
            style={{
              numberOfLines: 1,
              fontSize: font.size('detail'),
            }}
          >
            {props.description}
          </Text>
        </If>
      </View>
      <If when={props.note}>
        <Text
          class={joinClass(
            joinClass('text-muted-foreground', currentRowInk('color')),
            tabularNumerals,
          )}
          style={{
            fontSize: font.size('detail'),
          }}
        >
          {props.note}
        </Text>
      </If>
      {list.selectedMark === 'pill' ? (
        <View
          class="group-selected:flex hidden"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            start: 0,
            alignItems: 'center',
          }}
        >
          <View
            class={joinClass('bg-primary', currentRowInk('backgroundColor'))}
            style={{ width: 3, height: 16, borderRadius: 2 }}
          />
        </View>
      ) : (
        <View
          class="group-selected:flex hidden"
          style={{ width: 16, alignItems: 'center' }}
        >
          <Icon
            icon={Check}
            size={14}
            tint={colors.primaryLine}
            class={currentRowInk('tintColor')}
          />
        </View>
      )}
    </View>
  );
}

/** A group's heading in a list (`renderGroup`): quiet, in sentence case; its ink and weight are
 * the heading's classes, so the app's own follow. */
export function ListPopupHeader(props: { group: SelectGroup }) {
  return (
    <Text
      class={joinClass(
        'text-muted-foreground',
        weightClass(font.weight('title')),
      )}
      style={{
        fontSize: font.size('detail'),
        paddingHorizontal: itemSpacing.pad,
        paddingTop: 8,
        paddingBottom: 4,
      }}
    >
      {props.group.title}
    </Text>
  );
}

/** What a list shows while its search matches nothing (`empty`): a muted line, in the note's class. */
export function ListPopupEmpty(props: { label: string }) {
  return (
    <Text
      class="text-muted-foreground"
      style={{
        paddingVertical: 20,
        textAlign: 'center',
        fontSize: font.size('label'),
      }}
    >
      {props.label}
    </Text>
  );
}
