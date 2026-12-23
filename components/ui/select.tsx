// A select: the trigger's look (`pickerLook`, `Picker`) and the parts of the list (`Select`,
// `SelectTrigger`, `SelectContent`), which wear the shared popup list look.

import type {
  AccessibilityState,
  InputStyle,
  JSX,
  StyleProp,
  ViewRef,
  ViewStyle,
} from 'nsh';
import {
  cleanup,
  context,
  effect,
  inputModality,
  platform,
  reduceMotion,
  type Signal,
  signal,
  split,
  Text,
  View,
} from 'nsh';
import {
  type OpenChangeReason,
  Select as BaseSelect,
  type SelectEntry,
  type SelectGroup,
  type SelectItem as SelectItemData,
  type SelectProps as BaseSelectProps,
} from 'nsh/base';
import { t } from 'nsh/i18n';

import {
  fieldCorners,
  fieldDrawn,
  fieldEdgeWidths,
  fieldHasUniformEdge,
  fieldRestEdge,
} from '../../lib/ui/field-edge';
import {
  buttonTriggerEdge,
  buttonTriggerFace,
  fieldDisabledClass,
  fieldLook,
  fieldPadStep,
  type FieldSize,
  fieldSize,
  type FieldVariant,
  triggerIsButton,
} from '../../lib/ui/field-look';
import {
  controlAccessibilityState,
  joinFieldState,
  useFieldControl,
  useFieldDescribedBy,
} from '../../lib/ui/field-state';
import { Icon, type IconSource } from '../../lib/ui/icons';
import {
  Chevron,
  clearButtonLook,
  clearInset,
  ListPopupEmpty,
  ListPopupHeader,
  listPopupProps,
  OptionRow,
  triggerPadding,
} from '../../lib/ui/list-popup';
import {
  inkClass,
  joinClass,
  lookClasses,
  type LookState,
  placeholderInkClass,
} from '../../lib/ui/look';
import { cssMotion } from '../../lib/ui/motion';
import {
  itemSpacing,
  type MenuPresentation,
  type PopupPositioning,
} from '../../lib/ui/popup';
import { controlSize } from '../../lib/ui/sizes';
import {
  type ChangeDetails,
  createControllable,
  createItemRegistry,
  createOpenState,
  createSlot,
  inputSource,
  type ItemRegistry,
  type OpenState,
  type Slot,
} from '../../lib/ui/state';
import {
  colors,
  control,
  feedback,
  motion,
  resolveSurface,
  stroke,
  terminal,
  TERMINAL_COLUMN,
} from '../../lib/ui/theme';
import { typeClass } from '../../lib/ui/typography';
import { type Live, pointer, read } from '../../lib/ui/utils';

/** Why a select's value changed: a press on a row, or the trigger's clear button. */
export type SelectChangeReason = 'itemPress' | 'clearPress';

/** The root: it owns the open flag, the value and the items its parts register. */
export type SelectProps = {
  /** Controlled; leave it out and the root keeps the state (`defaultValue`). */
  value?: string | null;
  defaultValue?: string | null;
  /** Controlled; leave it out and the root keeps the state (`defaultOpen`). */
  open?: boolean | null;
  defaultOpen?: boolean;
  /** It does not open, and the trigger takes the disabled look. */
  disabled?: boolean;
  /** A clear button while an item is chosen. */
  cleanable?: boolean;
  /** What the trigger says when nothing is chosen; `SelectValue`'s `placeholder` wins. */
  placeholder?: string;
  children?: JSX.Element;
  /** The user chose another item, or cleared it: its value, `null` when it was cleared; `details`
   * says how (`itemPress` for a choice, `clearPress` for the clear button). `nsh/base` carries no
   * reason, so a clear is read from the value it reports (`null`), not from the event; its
   * `source` is how the user acted (`keyboard` or `pointer`).
   */
  onValueChange?: (
    value: string | null,
    details: ChangeDetails<SelectChangeReason>,
  ) => void;
  onOpenChange?: (
    open: boolean,
    details: ChangeDetails<OpenChangeReason>,
  ) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onCancel?: () => void;
};

/**
 * The field and its list: every prop of `nsh/base`'s Select passes through but the ones the root owns;
 * `popupStyle`, `backdropStyle`, `itemClass`, `renderItem`, `renderGroup`, `empty`, `side`,
 * `align`, `sideOffset` and `collisionPadding` go over `listPopupProps`' and `OptionRow`'s, and
 * `clearButtonClass`, `clearButtonStyle` and `clearButton` over the clear button's. Its items are
 * the `SelectItem` children unless `items` is given.
 */
export type SelectContentProps = Omit<
  BaseSelectProps,
  | 'items'
  | 'value'
  | 'defaultValue'
  | 'open'
  | 'defaultOpen'
  | 'placeholder'
  | 'cleanable'
  | 'disabled'
  | 'trigger'
  | 'onChange'
  | 'onOpenChange'
  | 'onOpen'
  | 'onClose'
  | 'onCancel'
  | 'children'
  | 'placement'
  | 'offset'
  | 'margin'
  | 'accessibilityLabel'
> &
  PopupPositioning & {
    /** How the list presents itself: `"auto"` (a popup at the trigger on the desktops, a sheet at
     * the bottom on phones and tablets), `"popover"` or `"sheet"`; a change while open applies
     * at the next opening. */
    presentation?: MenuPresentation;
    /** The rows, when they are not `SelectItem` children (a list the app already holds). */
    items?: SelectItemData[];
    /** Least popup width with a pointer (forwarded to `listPopupProps`). */
    minWidth?: number;
    /** What screen readers call the list; the trigger's own name is `SelectTrigger`'s
     * `accessibilityLabel`. */
    listAccessibilityLabel?: string;
    children?: JSX.Element;
  };

/** The pressed row: a `Picker` whose title is the chosen title or the placeholder. */
export type SelectTriggerProps = {
  /** The id a `Label htmlFor` or a `FieldLabel` uses to focus this trigger. */
  id?: string;
  /** A `SelectValue` (its placeholder); a string is the placeholder itself. */
  children?: string | JSX.Element;
  /** An icon before the title, in the muted color (none in the terminal): a lucide `IconNode`, or
   * an image source, such as a set's SVG `data:` URI. */
  icon?: IconSource;
  /** Content before the title (a flag, a status's dot). */
  leading?: JSX.Element;
  /** Edged in the danger tone. A wrapping `Field` is invalid too.
   * @default false
   */
  invalid?: boolean;
  /** The app's own clear button lies over the end: room for it. */
  clearSpace?: boolean;
  /** The field's variant, as `Input`'s: `default` the field's fill and edge, `soft` a faint
   * fill without a resting edge, `ghost` neither until the keys are in it.
   * @default "default"
   */
  variant?: FieldVariant;
  /** The chevron at the end (the default). */
  chevron?: boolean;
  /** The trigger's step: `sm`, `md` or `lg`, matching a `Button` of the same size.
   * @default "md"
   */
  size?: FieldSize;
  /** Tailwind classes on the trigger, after its look. */
  class?: string;
  /** Tailwind classes toggled on the trigger. */
  classList?: Record<string, boolean | null | undefined>;
  /**
   * The trigger's own style, over its look. What places it where the app puts it (`flex*`, `width`,
   * `minWidth`, `maxWidth`, `alignSelf`, `margin*`) goes on the select's outermost view, the box the
   * app lays out: a trigger then stretches and shrinks like a view of the app's own. The rest (the
   * fill, the edge, the padding) stays on the trigger.
   */
  style?: StyleProp<ViewStyle>;
  /** The trigger's test id. */
  testID?: string;
  /** What screen readers call the trigger, when it should say more than the value. */
  accessibilityLabel?: string;
  /** The views that describe the trigger for screen readers, over its field's description and error. */
  accessibilityDescribedBy?: ViewRef;
  /** What screen readers are told of the trigger's state (a rejected field's `invalid`), over the
   * one its field gives it. */
  accessibilityState?: AccessibilityState;
};

/** The chosen title, or the placeholder: set by `SelectValue`, else the root's `placeholder`. */
export type SelectValueProps = {
  placeholder?: string;
};

/** One choice: the string child is its title and what the trigger shows while it is chosen. */
export type SelectItemProps = {
  value: string;
  disabled?: boolean;
  /** Its section, when it is not inside a `SelectGroup`. */
  group?: string;
  children?: string;
};

/** A section of items under `SelectGroupLabel`'s name (the list's header). */
export type SelectGroupProps = {
  children?: JSX.Element;
};

/** A section's name. It draws nothing itself: the list's header shows it. */
export type SelectGroupLabelProps = {
  children?: string;
};

/** The root of a select's parts. Put `SelectTrigger` before `SelectContent`. */
export function Select(props: SelectProps) {
  const state = createOpenState<OpenChangeReason>({
    get open() {
      return props.open;
    },
    defaultOpen: props.defaultOpen,
    onOpenChange: props.onOpenChange,
  });
  const items = createItemRegistry<SelectItemData>([]);
  const trigger = createSlot<JSX.Element>();
  const triggerLayout = createSlot<() => ViewStyle>();
  const triggerSize = createSlot<FieldSize>();
  const prompt = signal<string | undefined>(undefined);
  const selectValue = createControllable<string | null, SelectChangeReason>({
    get value() {
      return props.value;
    },
    defaultValue: props.defaultValue ?? null,
    onValueChange: (value, details) => props.onValueChange?.(value, details),
  });
  // `nsh/base` reports the value it landed on, not why: a clear is the one change that lands on
  // `null` (an item's value is always a string).
  const change = (value: string | null) =>
    selectValue.setValue(value, {
      reason: value === null ? 'clearPress' : 'itemPress',
      source: inputSource(),
    });
  return (
    <SelectContext.Provider
      value={{
        ...state,
        items,
        trigger,
        triggerLayout,
        triggerSize,
        value: selectValue.value,
        change,
        prompt: () =>
          prompt() ?? props.placeholder ?? t('ui.select.placeholder'),
        setPrompt: (next) => prompt.set(next),
        root: props,
      }}
    >
      {props.children}
    </SelectContext.Provider>
  );
}

/**
 * The pressed field: a `Picker` that follows the root's open state, value and `disabled`. Its
 * child is a `SelectValue` (the placeholder while nothing is chosen).
 */
export function SelectTrigger(props: SelectTriggerProps) {
  const ctx = useSelect();
  const field = joinFieldState({
    invalid: () => !!props.invalid,
    disabled: () => !!ctx.root.disabled,
  });
  const pickerRef = signal<ViewRef | undefined>(undefined);
  // A `FieldLabel` or a `Label htmlFor` names the trigger; the app's own name wins.
  const control = useFieldControl(props, {
    focus: () => {
      if (!field.disabled()) pickerRef()?.focus();
    },
  });
  // The trigger is an element, as an app hands one to `nsh/base` (`trigger={<View …>}`, the shape
  // upstream's demos use): built once, here, and placed by the field without building it again —
  // not a thunk the field would call on every layout. What reads the props and the state stays
  // live as the getters the JSX makes of its expressions, which the field reads as it lays out.
  ctx.triggerLayout.set(() => splitTriggerStyle(props.style).layout);
  ctx.triggerSize.set(props.size ?? 'md');
  ctx.trigger.set(
    <Picker
      title={titleOf(ctx)}
      muted={ctx.value() == null}
      open={ctx.open()}
      disabled={field.disabled()}
      invalid={field.invalid()}
      clearSpace={
        props.clearSpace ?? (ctx.root.cleanable && ctx.value() != null)
      }
      icon={props.icon}
      leading={props.leading}
      variant={props.variant}
      chevron={props.chevron}
      size={props.size}
      class={props.class}
      classList={props.classList}
      style={splitTriggerStyle(props.style).look}
      ref={(picker) => {
        pickerRef.set(picker);
      }}
      testID={props.testID}
      accessibilityLabel={control.label()}
      accessibilityDescribedBy={control.describedBy()}
      accessibilityState={controlAccessibilityState(field, props)}
    />,
  );
  // A string child is the placeholder, as `SelectValue` sets it; anything else is drawn where the
  // part sits. Both follow a child that changes kind.
  // children-lint: a string child is the placeholder; re-read when it changes.
  const readKids = () => props.children;
  const kids = readKids();
  if (typeof kids === 'string') ctx.setPrompt(kids);
  effect(() => {
    const next = readKids();
    if (typeof next === 'string') ctx.setPrompt(next);
  });
  return (
    <If when={typeof readKids() === 'string'} else={readKids()}>
      {null}
    </If>
  );
}

/** Sets the trigger's placeholder. It draws nothing of its own. */
export function SelectValue(props: SelectValueProps) {
  const ctx = useSelect();
  // The prompt is the trigger's state, not this part's look. Set while the part renders, it lands
  // whenever this part happens to render relative to the trigger; an effect writes it after the
  // draw, and again when a placeholder that changes changes.
  effect(() => ctx.setPrompt(props.placeholder));
  return null;
}

/**
 * The list: `nsh/base`'s Select with `listPopupProps` and `OptionRow` by default, opened by the
 * `SelectTrigger` above it. Its children are the `SelectGroup`s and `SelectItem`s.
 */
export function SelectContent(props: SelectContentProps) {
  const ctx = useSelect();
  const [, rest] = split(props, [
    'children',
    'items',
    'minWidth',
    'popupStyle',
    'backdropStyle',
    'itemClass',
    'itemStyle',
    'cover',
    'side',
    'align',
    'presentation',
    'sideOffset',
    'collisionPadding',
    'renderItem',
    'renderGroup',
    'empty',
    'searchClass',
    'searchStyle',
    'clearButtonClass',
    'clearButtonStyle',
    'clearButton',
    'listAccessibilityLabel',
  ]);
  const chrome = listPopupProps({
    get presentation() {
      return props.presentation;
    },
    get minWidth() {
      return props.minWidth;
    },
    // On a touch screen a press opens the sheet with the chosen row highlighted as if a pointer
    // were on it; with no pointer to move it, that row stays quiet (its check says what is
    // chosen) until the keys drive the list.
    highlight: () => platform.desktop || inputModality() === 'keyboard',
  });
  const search = selectSearchLook();
  // The clear button of a cleanable trigger: over its end, in place of the chevron.
  const clear = clearButtonLook({ over: true, size: ctx.triggerSize.get() });
  return (
    // The select's box in the app's layout: `nsh/base`'s Select fills it, and the trigger's own
    // layout goes on it, since base's view sizes to its content.
    <View style={ctx.triggerLayout.get()?.()}>
      {props.children}
      <BaseSelect
        {...rest}
        items={props.items ?? ctx.items.items()}
        value={ctx.value()}
        open={ctx.open()}
        disabled={ctx.root.disabled}
        cleanable={ctx.root.cleanable}
        clearButtonClass={joinClass(
          clear.clearButtonClass,
          props.clearButtonClass,
        )}
        clearButtonStyle={[
          clear.clearButtonStyle,
          props.clearButtonStyle ?? null,
        ]}
        clearButton={props.clearButton ?? clear.clearButton}
        clearButtonAccessibilityLabel={
          props.clearButtonAccessibilityLabel ?? t('ui.clear')
        }
        placeholder={ctx.prompt()}
        trigger={triggerOf(ctx)}
        // The list opens on its side of the trigger and never hides it, on every desktop alike
        // (`nsh/base` lays the chosen row over the trigger on macOS); `cover` brings that back.
        cover={props.cover ?? false}
        placement={props.side}
        align={props.align}
        presentation={props.presentation}
        offset={props.sideOffset ?? chrome.offset}
        margin={props.collisionPadding ?? chrome.margin}
        popupClass={joinClass(chrome.popupClass, props.popupClass)}
        popupStyle={[chrome.popupStyle, props.popupStyle ?? null]}
        popupMacos={props.popupMacos ?? chrome.popupMacos}
        popupWindows={props.popupWindows ?? chrome.popupWindows}
        popupStartingStyle={[
          chrome.popupStartingStyle,
          props.popupStartingStyle ?? null,
        ]}
        backdropClass={joinClass(chrome.backdropClass, props.backdropClass)}
        backdropStyle={[chrome.backdropStyle, props.backdropStyle ?? null]}
        accessibilityLabel={props.listAccessibilityLabel}
        itemClass={joinClass(chrome.itemClass, props.itemClass)}
        itemStyle={[chrome.itemStyle, props.itemStyle ?? null]}
        searchClass={joinClass(search.class, props.searchClass)}
        searchStyle={[search.style, props.searchStyle ?? null]}
        renderItem={
          props.renderItem ?? ((item: SelectEntry) => <OptionRow item={item} />)
        }
        renderGroup={
          props.renderGroup ?? ((group) => <ListPopupHeader group={group} />)
        }
        empty={props.empty ?? <ListPopupEmpty label={t('ui.noResults')} />}
        onChange={(event) => ctx.change(event.value)}
        onOpenChange={({ open, reason }) =>
          ctx.setOpen(open, { reason, source: inputSource() })
        }
        onOpen={ctx.root.onOpen}
        onClose={ctx.root.onClose}
        onCancel={ctx.root.onCancel}
      />
    </View>
  );
}

/**
 * A section of a list: its items take `SelectGroupLabel`'s name as their group.
 *
 * The children sit in a `View` because of an nsh web-target bug: a `context()` provider loses
 * its value for children that reach it through a nested array (items from a `.map()` beside the
 * `SelectGroupLabel`), while a real element between the provider and the array keeps the scope. A
 * `View` draws nothing here (labels and items do not draw) and an empty box takes no height.
 */
export function SelectGroup(props: SelectGroupProps) {
  const group: SelectGroupValue = {
    label: signal<string | undefined>(undefined),
  };
  return (
    <SelectGroupContext.Provider value={group}>
      <View>{props.children}</View>
    </SelectGroupContext.Provider>
  );
}

/** A section's name: the list's header. It draws nothing itself. */
export function SelectGroupLabel(props: SelectGroupLabelProps) {
  const group = SelectGroupContext();
  effect(() => {
    // children-lint: a string for the group's rows, never drawn; re-read when it changes.
    group?.label.set(props.children);
  });
  return null;
}

/** One choice of a list. The string child is the row's title. */
export function SelectItem(props: SelectItemProps) {
  const ctx = useSelect();
  const group = SelectGroupContext();
  // Registered here, in the order the app writes the rows (effects run in another order); the
  // effect below puts the title. `previous` is the value it is registered under.
  let previous = props.value;
  ctx.items.register({
    value: previous,
    title: previous,
    disabled: props.disabled,
    group: props.group ?? group?.label(),
  });
  cleanup(() => ctx.items.unregister(previous));
  effect(() => {
    const value = props.value;
    if (value !== previous) ctx.items.unregister(previous);
    previous = value;
    ctx.items.register({
      value,
      // children-lint: a string the list shows, never drawn; re-read when it changes.
      title: props.children ?? value,
      disabled: props.disabled,
      group: props.group ?? group?.label(),
    });
  });
  return null;
}

// List parts
// The rows, the group headers and the empty note: `renderItem`, `renderGroup` and `empty`, without
// reaching `lib/`.

/** The props of `SelectOption`: the fields of a row's content. */
export type SelectOptionProps = {
  /** The entry the list hands `renderItem`: its `title` is the row's label, checked while
   * chosen. */
  item: SelectEntry;
  /** A trailing note (a count, a shortcut), in the note's type and color. */
  note?: string;
  /** Drawn before the title: a flag, a dot, a face, an `Icon`. */
  leading?: JSX.Element;
  /** A second line under the title, the row taller for it. */
  description?: string;
};

/**
 * A row of the list, as `renderItem` draws it by default: the title with a check while chosen
 * (`group-selected:`), `leading` before it, `description` under it and `note` after it.
 *
 * ```tsx
 * <SelectContent items={items} renderItem={(item) => <SelectOption item={item} description={places[item.value]} />} />
 * ```
 */
export function SelectOption(props: SelectOptionProps) {
  return (
    <OptionRow
      item={props.item}
      note={props.note}
      leading={props.leading}
      description={props.description}
    />
  );
}

/** The props of `SelectGroupHeader`. */
export type SelectGroupHeaderProps = {
  /** The group the list hands `renderGroup`, named as `SelectGroupLabel` named it. */
  group: SelectGroup;
};

/** A group's header, as `renderGroup` draws it by default. */
export function SelectGroupHeader(props: SelectGroupHeaderProps) {
  return <ListPopupHeader group={props.group} />;
}

/** The props of `SelectEmpty`. */
export type SelectEmptyProps = {
  /** The note: what an empty list says. */
  label: string;
};

/** The note an empty list or a search with no matches shows, as `empty` draws it by default. */
export function SelectEmpty(props: SelectEmptyProps) {
  return <ListPopupEmpty label={props.label} />;
}

// Shared picker primitives
// `date-picker`, `color-picker` and `combobox` wear `Picker`.

/** The props of `Picker`. */
export interface PickerProps {
  title: string;
  /** The list is open: the edge stays lit, and the chevron turns. */
  open: boolean;
  /** The trigger is off: the theme's disabled look (a `disabled:` class), and no press or hover. */
  disabled?: boolean;
  /** The title stands in for a value (`"No due date"`): in the muted color, as shadcn's placeholders. */
  muted?: boolean;
  /** The app's own clear button lies over the end: room for it. */
  clearSpace?: boolean;
  invalid?: boolean;
  /** An icon before the title, in the muted color (none in the terminal): a lucide `IconNode`, or
   * an image source, such as a set's SVG `data:` URI. */
  icon?: IconSource;
  leading?: JSX.Element;
  /** The chevron at the end (the default); a date picker's trigger has none, its calendar says what opens. */
  chevron?: boolean;
  /** The trigger's step: `sm`, `md` or `lg`, matching a `Button` of the same size. */
  size?: FieldSize;
  /** The field's variant, as `Input`'s: `default` the field's well, `soft` a faint fill without a
   * resting edge, `ghost` neither until the keys are in it.
   * @default "default"
   */
  variant?: FieldVariant;
  /** Tailwind classes on the trigger, after its look. */
  class?: string;
  /** Tailwind classes toggled on the trigger. */
  classList?: Record<string, boolean | null | undefined>;
  /** Its own style, over its look: where the app places it. */
  style?: StyleProp<ViewStyle>;
  /** The trigger's test id. */
  testID?: string;
  /** The underlying view's ref, so a label can focus the trigger. */
  ref?: ViewRef | ((view: ViewRef) => void);
  /** What screen readers call the trigger (a select says its title by itself). */
  accessibilityLabel?: string;
  /** The views that describe the trigger for screen readers (its field's description or error). */
  accessibilityDescribedBy?: ViewRef;
  /** What screen readers are told of the trigger's state (a rejected field's `invalid`). */
  accessibilityState?: AccessibilityState;
}

/**
 * A trigger (`Select`'s or `DatePicker`'s `trigger`): `pickerLook` with the
 * title (muted while it is a placeholder) and the chevron; `icon` and `leading`
 * go before the title (a calendar; a flag, a status's dot, faces). The
 * terminal's select draws its own `▾`.
 */
export function Picker(props: PickerProps) {
  const options: PickerLookOptions = {
    open: () => props.open,
    muted: () => !!props.muted,
    invalid: () => !!props.invalid,
    clearSpace: () => !!props.clearSpace,
    disabled: () => !!props.disabled,
    variant: () => props.variant,
    size: () => props.size,
    style: () => props.style ?? {},
  };
  const look = pickerLook(options);
  return (
    <View
      // Off is the trigger's own state (the `disabled:` class, no presses and no hover); `nsh/base`'s
      // Select and DatePicker set the same `disabled` on the trigger they are given.
      disabled={props.disabled}
      testID={props.testID}
      accessibilityLabel={props.accessibilityLabel}
      accessibilityDescribedBy={props.accessibilityDescribedBy}
      accessibilityState={props.accessibilityState}
      ref={(view) => {
        if (typeof props.ref === 'function') props.ref(view);
      }}
      style={look.style}
      hoverStyle={look.hoverStyle}
      activeStyle={look.activeStyle}
      focusVisibleStyle={look.focusVisibleStyle}
      expandedStyle={look.expandedStyle}
      class={joinClass(look.class, props.class)}
      classList={props.classList}
    >
      {/* The terminal draws no icon: its title alone names the trigger. */}
      <If when={props.icon && !terminal}>
        <Icon
          icon={props.icon!}
          size={triggerIcon}
          tint={colors.mutedForeground}
        />
      </If>
      {props.leading}
      <Text
        style={{
          flex: 1,
          numberOfLines: 1,
          fontSize: fieldSize(props.size).font,
          ...look.titleStyle,
        }}
      >
        {props.title}
      </Text>
      {/* The terminal draws its own ▾ in place of the chevron. */}
      <Chevron
        open={props.open}
        hidden={props.clearSpace || props.chevron === false || terminal}
      />
    </View>
  );
}

// Private helpers

/** A trigger's least width with a pointer: room for the list's rows, which are as wide as it. */
const minTriggerWidth = 180; // fixed: a pointer's least width; touch has none

/** The space between a trigger's icon, its title and the chevron. */
const triggerGap = 8;

/** The icon of a trigger: 16 points with a pointer (shadcn's `size-4`), 18 on a touch screen.
 *
 * density: no `iconSize` step is 16/18 (`md` is 16/20); the pointer's 16 is shadcn's `size-4`. */
const triggerIcon = pointer ? 16 : 18;

/** Options of `pickerLook`. */
interface PickerLookOptions {
  /** The list is open: the edge stays lit. */
  open?: Live<boolean>;
  /** The title stands in for a value: the muted ink. */
  muted?: Live<boolean>;
  /** Edged in the danger tone, its focus edge too. */
  invalid?: Live<boolean>;
  /** A clear button lies over the end in place of the chevron: room for it. */
  clearSpace?: Live<boolean>;
  /** Layout over the look (a width), or a function reading it; it may be a list. */
  style?: Live<StyleProp<ViewStyle>>;
  /**
   * `default`: the field's well, as `Input`'s (where `field.trigger` is `"button"` the standard
   * button); `soft`: a faint fill without a resting edge; `ghost`: neither until the keys are in
   * it. `soft` and `ghost` draw as `Input`'s in every theme.
   */
  variant?: Live<FieldVariant | undefined>;
  /** It cannot be opened: takes the theme's disabled field where it states one, else `feedback.disabled.contentOpacity`. */
  disabled?: Live<boolean>;
  /** The trigger's step: `sm`, `md` or `lg`. */
  size?: Live<FieldSize | undefined>;
}

/**
 * A select's search field (`searchable`): the field's fill in a recess, 32 high with a pointer and
 * 40 on a touch screen, `itemSpacing.pad` around its text, 6 points above the rows. Its ink is a
 * class and its text the `label` role (14 with a pointer, 15 on touch), its box is style, so an
 * app's `searchClass` overrides them; the well takes the field's edge and corners from the theme.
 */
function selectSearchLook() {
  return {
    get class(): string {
      return `${typeClass('label', 'body')} text-foreground placeholder:${placeholderInkClass}`;
    },
    get style(): InputStyle {
      // The field's own well: its fill, its edge (the theme decides how many sides it draws and in
      // which colour) and its corners, so a list's search reads as the field it is.
      const field = control('field');
      return {
        height: pointer ? 32 : 40,
        paddingHorizontal: itemSpacing.pad,
        marginBottom: 6,
        backgroundColor: field.face,
        ...fieldEdgeWidths(field),
        ...fieldRestEdge(
          field,
          resolveSurface({ role: 'inset' }).style.boxShadow,
        ),
        ...fieldCorners(field),
      };
    },
  };
}

/**
 * A select's or date picker's trigger: a row as high as the controls around it (`controlSize.line`),
 * on the field's well (`default`), a faint fill without a resting edge (`soft`) or neither until
 * the keys are in it (`ghost`), drawn as `Input`'s in every theme. Its edge strengthens under the
 * pointer, the danger tone while invalid, the field's focus edge while it has the keys and the
 * pressed opacity while pressed. While the list is open `default` lights its edge, `soft` keeps
 * the hover fill and `ghost` stays quiet. Where the theme rests its pickers as standard buttons
 * (`field.trigger`), `default` wears that button's face, edge, hover, press and focus ring instead.
 *
 * Its face, edge, corners, ink and opacity are `class` in every state, so an app's `class` restyles
 * them: the focus edge is a `focus-visible:` class and the disabled fade a `disabled:` one, the rest
 * is style. The hover, press and open fills and edges are state classes too, on the trigger's own
 * state, so an app's class under that state restyles them.
 */
function pickerLook(o?: PickerLookOptions) {
  const variant = (): FieldVariant => read(o?.variant) ?? 'default';
  // Only `default` follows a theme that rests its pickers as standard buttons; `soft` and `ghost`
  // draw as `Input`'s in every theme.
  const button = () => triggerIsButton() && variant() === 'default';
  const box = (): ViewStyle => ({
    flexDirection: 'row',
    alignItems: 'center',
    gap: triggerGap,
    minHeight: fieldSize(read(o?.size)).height,
    minWidth: pointer ? minTriggerWidth : undefined,
    // With a pointer its title truncates before a row's label is squeezed.
    flexShrink: pointer ? 1 : undefined,
    // Where the theme rests its pickers as buttons (WinUI) the label is inset like the button's, in
    // every variant, so a variant never moves it; elsewhere it aligns with the form's other fields,
    // whose padding is the list's own inset.
    paddingStart:
      (triggerIsButton() ? itemSpacing.pad : triggerPadding()) +
      fieldPadStep(read(o?.size)),
    // Room for the clear button, which goes over the trigger's end in place of the chevron. In the terminal the
    // select's own marks go over the end, each in a slot of three Cells: ` ▾ `, or ` ×  ▾ `.
    paddingEnd: terminal
      ? (read(o?.clearSpace) ? 6 : 3) * TERMINAL_COLUMN
      : read(o?.clearSpace)
        ? clearInset() + controlSize.clear + 8
        : (button() ? triggerPadding() + stroke.control : triggerPadding()) +
          fieldPadStep(read(o?.size)),
  });

  const field = () =>
    fieldLook({
      variant,
      invalid: () => !!read(o?.invalid),
      disabled: () => !!read(o?.disabled),
      hasKeys: () => !!read(o?.open),
      focusState: 'focus-visible',
      style: box,
    });

  const buttonFace = (disabled: boolean, invalid: boolean): ViewStyle => {
    const off =
      disabled && feedback.disabled.replaceFace
        ? feedback.disabled.style
        : null;
    return {
      ...box(),
      ...buttonTriggerFace(off),
      ...(invalid ? buttonTriggerEdge(colors.destructive) : {}),
    };
  };
  const buttonRest = () =>
    buttonFace(false, !read(o?.disabled) && !!read(o?.invalid));
  const buttonHover = (): ViewStyle | undefined =>
    read(o?.invalid) || read(o?.disabled) ? undefined : feedback.hoverSurface();
  const buttonActive = (): ViewStyle =>
    read(o?.invalid) || read(o?.disabled)
      ? { opacity: feedback.passive.pressedOpacity }
      : feedback.press('surface').activeStyle;
  const buttonOff = () => {
    const invalid = !read(o?.disabled) && !!read(o?.invalid);
    return changed(buttonRest(), buttonFace(true, invalid));
  };
  // A field-drawn trigger dims while pressed, as it always opens on a press rather than taking text.
  const pressed = (): ViewStyle | undefined =>
    button()
      ? buttonActive()
      : read(o?.disabled)
        ? undefined
        : { opacity: feedback.passive.pressedOpacity };
  // While the list is open: `default` lights its edge, `soft` keeps the hover fill, `ghost` stays quiet.
  const expanded = (): ViewStyle | undefined => {
    if (button() || read(o?.disabled) || read(o?.invalid)) return undefined;
    if (variant() === 'ghost') return undefined;
    const drawn = fieldDrawn(control('field'));
    if (variant() === 'soft') {
      return drawn.softHoverFace
        ? { backgroundColor: drawn.softHoverFace }
        : undefined;
    }
    return fieldHasUniformEdge(drawn) && drawn.hoverEdge !== null
      ? { borderColor: drawn.hoverEdge }
      : undefined;
  };

  return {
    get class(): string {
      if (terminal) return field().class;
      if (button()) {
        return [
          pickerInk(o),
          splitLook(buttonRest()).class,
          splitLook(buttonHover(), 'hover').class,
          splitLook(pressed(), 'active').class,
          splitLook(expanded(), 'aria-expanded').class,
          splitLook(buttonOff(), 'disabled').class,
          splitLook(feedback.focusRing(), 'focus-visible').class,
          fieldDisabledClass(),
        ]
          .filter(Boolean)
          .join(' ');
      }
      return (
        joinClass(
          pickerInk(o),
          [
            field().class,
            splitLook(pressed(), 'active').class,
            splitLook(expanded(), 'aria-expanded').class,
          ]
            .filter(Boolean)
            .join(' '),
        ) ?? ''
      );
    },
    /** The title's ink in the terminal, where the trigger draws no ink classes; empty otherwise. */
    get titleStyle() {
      if (terminal) return { color: pickerTextInk(o) };
      return {};
    },
    get style(): ViewStyle {
      if (terminal) {
        return {
          ...field().style,
          ...flatStyle(read(o?.style) ?? {}),
        };
      }
      if (button()) {
        return {
          ...(splitLook(buttonRest()).rest ?? {}),
          transitionProperty: reduceMotion()
            ? 'none'
            : 'border-color, background-color, outline-color, opacity',
          ...cssMotion(motion.instant),
          ...flatStyle(read(o?.style) ?? {}),
        };
      }
      return {
        ...field().style,
        ...flatStyle(read(o?.style) ?? {}),
      };
    },
    get hoverStyle(): ViewStyle | undefined {
      return button() ? splitLook(buttonHover()).rest : field().hoverStyle;
    },
    get activeStyle(): ViewStyle | undefined {
      return splitLook(pressed()).rest;
    },
    // The border with the outline, which not every platform draws over it; `focus-visible` is above `hover` in the
    // states' order. Only for the keyboard: a click's focus, and the focus a closing list gives back, draw nothing.
    get focusVisibleStyle(): ViewStyle | undefined {
      return button()
        ? splitLook(feedback.focusRing()).rest
        : field().focusVisibleStyle;
    },
    // What no class says of the open and the disabled looks: they follow the trigger's own state.
    get expandedStyle(): ViewStyle | undefined {
      return splitLook(expanded()).rest;
    },
  };
}

/** The keys of `state` that differ from `base`: what a state class or a state style lays over it. */
function changed(base: ViewStyle, state: ViewStyle): ViewStyle | undefined {
  const diff: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(state)) {
    if (
      JSON.stringify(value) !==
      JSON.stringify((base as Record<string, unknown>)[key])
    ) {
      diff[key] = value;
    }
  }
  // A side colour the resting edge sets alone is laid over by the state's own edge.
  const edge = (state as Record<string, unknown>).borderColor;
  for (const key of Object.keys(base)) {
    if (
      /^border(Top|Bottom|Left|Right|Start|End)Color$/.test(key) &&
      !(key in state) &&
      edge
    )
      diff[key] = edge;
  }
  return Object.keys(diff).length ? (diff as ViewStyle) : undefined;
}

/** A trigger's ink as a class on its view (its title inherits it), and the theme's disabled ink. */
function pickerInk(o?: PickerLookOptions): string {
  return joinClass(
    read(o?.muted) ? 'text-muted-foreground' : 'text-foreground',
    feedback.disabled.replaceFace
      ? inkClass(feedback.disabled.ink, 'disabled')
      : '',
  );
}

/** A trigger's title ink where it is style (a terminal's): the muted prompt, or the theme's disabled ink. */
function pickerTextInk(o?: PickerLookOptions): string {
  if (read(o?.disabled) && feedback.disabled.replaceFace)
    return feedback.disabled.ink;
  return read(o?.muted) ? colors.mutedForeground : colors.foreground;
}

/** A look split in two: classes on desktop and touch screens, the whole look in style in the terminal. */
function splitLook(
  style: ViewStyle | undefined,
  state?: LookState,
): { class: string; rest: ViewStyle | undefined } {
  return terminal ? { class: '', rest: style } : lookClasses(style, state);
}

/**
 * The keys of a trigger's `style` that place it where the app puts it. They go on `SelectContent`'s
 * view, the select's box in the app's layout, which `nsh/base`'s Select fills: the trigger alone
 * could take neither the room a row leaves nor less room than its look asks for.
 */
const triggerLayoutKeys: readonly string[] = [
  'flex',
  'flexGrow',
  'flexShrink',
  'flexBasis',
  'width',
  'maxWidth',
  'alignSelf',
  'margin',
  'marginHorizontal',
  'marginVertical',
  'marginTop',
  'marginRight',
  'marginBottom',
  'marginLeft',
  'marginStart',
  'marginEnd',
];

/** A style list as the one style its entries make, each over the last: the object a split reads keys of. */
function flatStyle(style: StyleProp<ViewStyle>): ViewStyle {
  const one: Record<string, unknown> = {};
  const merge = (part: StyleProp<ViewStyle>) => {
    if (!part) return;
    if (Array.isArray(part)) {
      for (const entry of part) merge(entry);
      return;
    }
    Object.assign(one, part);
  };
  merge(style);
  return one as ViewStyle;
}

/**
 * A trigger's `style`, in two: what the select's box wears (where it sits in the app's layout) and
 * what the trigger itself wears. `minWidth` goes to both: the look gives a trigger a `minWidth` of
 * its own (room for the list's rows, with a pointer), and a squeezed select cannot be narrower than
 * that, so the app's `minWidth` has to reach the trigger as well.
 */
function splitTriggerStyle(style: StyleProp<ViewStyle>): {
  layout: ViewStyle;
  look: ViewStyle;
} {
  const flat = flatStyle(style);
  const layout: Record<string, unknown> = {};
  const look: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(flat)) {
    (triggerLayoutKeys.includes(key) ? layout : look)[key] = value;
  }
  if (flat.minWidth !== undefined) {
    layout.minWidth = flat.minWidth;
    look.minWidth = flat.minWidth;
  } else if (flat.width !== undefined) {
    // A width with no minWidth is the trigger's size. The look floors a trigger at 180, and that
    // floor lives on the trigger, so a narrower width on the box alone lets the trigger spill
    // past it. The same number (or 0, when the width is a percentage) overrides the floor.
    look.minWidth = typeof flat.width === 'number' ? flat.width : 0;
  }
  return { layout: layout as ViewStyle, look: look as ViewStyle };
}

type SelectContextValue = OpenState<OpenChangeReason> & {
  items: ItemRegistry<SelectItemData>;
  trigger: Slot<JSX.Element>;
  /** Where the trigger sits: `SelectTrigger`'s layout, for `SelectContent`'s view to wear. Read as
   * a function, so a style that reads the appearance follows it (P5). */
  triggerLayout: Slot<() => ViewStyle>;
  /** The trigger's step, for the clear button's height over its end. */
  triggerSize: Slot<FieldSize>;
  value: () => string | null;
  change: (value: string | null) => void;
  /** The placeholder: `SelectValue`'s, else the root's, else `ui.select.placeholder`. */
  prompt: () => string;
  setPrompt: (next: string | undefined) => void;
  root: SelectProps;
};

const SelectContext = context<SelectContextValue | null>(null);

/** A section's name, which its items take as their group. */
type SelectGroupValue = { label: Signal<string | undefined> };

const SelectGroupContext = context<SelectGroupValue | null>(null);

function useSelect() {
  const ctx = SelectContext();
  if (!ctx) throw new Error('Select parts must be used within <Select>');
  return ctx;
}

/** The title of the trigger: the chosen item's title, else the placeholder. */
function titleOf(ctx: SelectContextValue): string {
  const value = ctx.value();
  if (value == null) return ctx.prompt();
  return ctx.items.items().find((item) => item.value === value)?.title ?? value;
}

/** The trigger the base root renders: the app's `SelectTrigger`, or a `Picker` of the value. */
function triggerOf(ctx: SelectContextValue): JSX.Element {
  const trigger = ctx.trigger.get();
  if (trigger) return trigger;
  const field = joinFieldState({ disabled: () => !!ctx.root.disabled });
  const describedBy = useFieldDescribedBy();
  return (
    <Picker
      title={titleOf(ctx)}
      muted={ctx.value() == null}
      open={ctx.open()}
      disabled={field.disabled()}
      invalid={field.invalid()}
      accessibilityDescribedBy={describedBy()}
      accessibilityState={controlAccessibilityState(field, {})}
      // The clear button shows only while an item is chosen; until then the chevron stays.
      clearSpace={ctx.root.cleanable && ctx.value() != null}
    />
  );
}
