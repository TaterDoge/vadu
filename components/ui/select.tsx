// A select: the trigger's look (`pickerLook`, `Picker`) and the parts of the list (`Select`,
// `SelectTrigger`, `SelectContent`), which wear the shared listbox look.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type {
  AccessibilityState,
  JSX,
  StyleProp,
  ViewRef,
  ViewStyle,
} from 'nsh';
import {
  cleanup,
  context,
  effect,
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

import { disabledFade } from '../../lib/ui/feedback';
import {
  fieldCorners,
  fieldDrawn,
  fieldEdgeWidths,
  fieldFocusEdge,
  fieldFocusTone,
  fieldHasUniformEdge,
  fieldRestEdge,
  fieldRing,
} from '../../lib/ui/field-edge';
import {
  buttonTriggerEdge,
  buttonTriggerFace,
  fieldSize,
  insetShade,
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
  ListboxEmpty,
  ListboxHeader,
  listboxProps,
  OptionRow,
  triggerPadding,
} from '../../lib/ui/listbox';
import { cssMotion } from '../../lib/ui/motion';
import { controlSize } from '../../lib/ui/sizes';
import {
  createItemRegistry,
  createOpenState,
  createSlot,
  type ItemRegistry,
  type OpenState,
  type Slot,
} from '../../lib/ui/state';
import {
  colors,
  control,
  feedback,
  motion,
  rounded,
  shape,
  stroke,
  surface,
  surfaceHasEdgeLine,
  surfaceIsTranslucent,
  terminal,
  TERMINAL_COLUMN,
} from '../../lib/ui/theme';
import { type Live, read } from '../../lib/ui/utils';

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
  /** The user chose another item: its value, `null` when the clear button cleared it. */
  onChange?: (event: { value: string | null }) => void;
  onOpenChange?: (event: { open: boolean; reason: OpenChangeReason }) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onCancel?: () => void;
};

/**
 * The field and its list: every prop of `nsh/base`'s Select passes through but the ones the root owns;
 * `popupStyle`, `backdropStyle`, `itemClass`, `renderItem`, `renderGroup`, `empty`, `offset` and
 * `margin` go over `listboxProps`' and `OptionRow`'s, and `clearButtonClass`, `clearButtonStyle`
 * and `clearButton` over the clear button's. Its items are the `SelectItem` children unless
 * `items` is given.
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
> & {
  /** The rows, when they are not `SelectItem` children (a list the app already holds). */
  items?: SelectItemData[];
  /** Least popup width with a pointer (forwarded to `listboxProps`). */
  minWidth?: number;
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
  lead?: JSX.Element;
  /** Edged in the danger tone. A wrapping `Field` is invalid too.
   * @default false
   */
  invalid?: boolean;
  /** The app's own clear button lies over the end: room for it. */
  clearSpace?: boolean;
  /** `pickerLook`'s `variant`: the field's well (the default) or an outline button, where the theme tells them apart (`field.trigger`). */
  variant?: PickerVariant;
  /** The chevron at the end (the default). */
  chevron?: boolean;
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

/** A section of items under `SelectLabel`'s name (the list's header). */
export type SelectGroupProps = {
  children?: JSX.Element;
};

/** A section's name. It draws nothing itself: the list's header shows it. */
export type SelectLabelProps = {
  children?: string;
};

/** The root of a select's parts. Put `SelectTrigger` before `SelectContent`. */
export function Select(props: SelectProps) {
  const state = createOpenState<OpenChangeReason>(props);
  const items = createItemRegistry<SelectItemData>([]);
  const trigger = createSlot<JSX.Element>();
  const triggerLayout = createSlot<() => ViewStyle>();
  const prompt = signal<string | undefined>(undefined);
  const picked = signal(false);
  const chosen = signal<string | null>(null);
  const value = () => {
    if (props.value !== undefined) return props.value ?? null;
    if (picked()) return chosen();
    return props.defaultValue ?? null;
  };
  const change = (event: { value: string | null }) => {
    if (props.value === undefined) {
      picked.set(true);
      chosen.set(event.value);
    }
    props.onChange?.(event);
  };
  return (
    <SelectContext.Provider
      value={{
        ...state,
        items,
        // 触发器与列表读取同一组选项，受控值显示名称。
        contentItems: signal<(() => SelectItemData[] | undefined) | undefined>(
          undefined,
        ),
        trigger,
        triggerLayout,
        value,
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
      lead={props.lead}
      variant={props.variant}
      chevron={props.chevron}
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
  // part sits, its one read here.
  const kids = props.children;
  if (typeof kids === 'string') {
    ctx.setPrompt(kids);
    return null;
  }
  return kids;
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
 * The list: `nsh/base`'s Select with `listboxProps` and `OptionRow` by default, opened by the
 * `SelectTrigger` above it. Its children are the `SelectGroup`s and `SelectItem`s.
 */
export function SelectContent(props: SelectContentProps) {
  const ctx = useSelect();
  // 触发器与列表读取同一组选项，受控值显示名称。
  ctx.contentItems.set(() => props.items);
  const [, rest] = split(props, [
    'children',
    'items',
    'minWidth',
    'popupStyle',
    'backdropStyle',
    'itemClass',
    'itemStyle',
    'offset',
    'margin',
    'renderItem',
    'renderGroup',
    'empty',
    'clearButtonClass',
    'clearButtonStyle',
    'clearButton',
  ]);
  const chrome = listboxProps({
    get minWidth() {
      return props.minWidth;
    },
  });
  // The clear button of a cleanable trigger: over its end, in place of the chevron.
  const clear = clearButtonLook({ over: true });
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
        clearButtonClass={props.clearButtonClass ?? clear.clearButtonClass}
        clearButtonStyle={props.clearButtonStyle ?? clear.clearButtonStyle}
        clearButton={props.clearButton ?? clear.clearButton}
        placeholder={ctx.prompt()}
        trigger={triggerOf(ctx)}
        offset={props.offset ?? chrome.offset}
        margin={props.margin ?? chrome.margin}
        popupStyle={[chrome.popupStyle, props.popupStyle ?? null]}
        popupStartingStyle={
          props.popupStartingStyle ?? chrome.popupStartingStyle
        }
        backdropStyle={[chrome.backdropStyle, props.backdropStyle ?? null]}
        itemClass={props.itemClass ?? chrome.itemClass}
        itemStyle={[chrome.itemStyle, props.itemStyle ?? null]}
        renderItem={
          props.renderItem ?? ((item: SelectEntry) => <OptionRow item={item} />)
        }
        renderGroup={
          props.renderGroup ?? ((group) => <ListboxHeader group={group} />)
        }
        empty={props.empty ?? <ListboxEmpty label={t('ui.noResults')} />}
        onChange={ctx.change}
        onOpenChange={({ open, reason }) => ctx.setOpen(open, reason)}
        onOpen={ctx.root.onOpen}
        onClose={ctx.root.onClose}
        onCancel={ctx.root.onCancel}
      />
    </View>
  );
}

/**
 * A section of a list: its items take `SelectLabel`'s name as their group.
 *
 * The children sit in a `View` because of an nsh web-target bug: a `context()` provider loses
 * its value for children that reach it through a nested array (items from a `.map()` beside the
 * `SelectLabel`), while a real element between the provider and the array keeps the scope. A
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
export function SelectLabel(props: SelectLabelProps) {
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
  /** The entry the list hands `renderItem`: its `title` is the row's label, bolder while
   * chosen. */
  item: SelectEntry;
  /** A trailing note (a count, a shortcut), in the note's type and color. */
  note?: string;
  /** Drawn before the title: a flag, a dot, a face, an `Icon`. */
  lead?: JSX.Element;
  /** A second line under the title, the row taller for it. */
  detail?: string;
};

/**
 * A row of the list, as `renderItem` draws it by default: the title, bolder while chosen
 * (`group-selected:`), `lead` before it, `detail` under it and `note` after it.
 *
 * ```tsx
 * <SelectContent items={items} renderItem={(item) => <SelectOption item={item} detail={places[item.value]} />} />
 * ```
 */
export function SelectOption(props: SelectOptionProps) {
  return (
    <OptionRow
      item={props.item}
      note={props.note}
      lead={props.lead}
      detail={props.detail}
    />
  );
}

/** The props of `SelectGroupLabel`. */
export type SelectGroupLabelProps = {
  /** The group the list hands `renderGroup`, named as `SelectLabel` named it. */
  group: SelectGroup;
};

/** A group's header, as `renderGroup` draws it by default. */
export function SelectGroupLabel(props: SelectGroupLabelProps) {
  return <ListboxHeader group={props.group} />;
}

/** The props of `SelectEmpty`. */
export type SelectEmptyProps = {
  /** The note: what an empty list says. */
  label: string;
};

/** The note an empty list or a search with no matches shows, as `empty` draws it by default. */
export function SelectEmpty(props: SelectEmptyProps) {
  return <ListboxEmpty label={props.label} />;
}

// Shared picker primitives
// `date-picker`, `color-picker` and `listbox` wear `Picker`.

/** A trigger's variants: `default` shadcn's field, `outline` an outline button of shadcn's, on the raised surface. */
export type PickerVariant = 'default' | 'outline';

/** The props of `Picker`. */
export interface PickerProps {
  title: string;
  /** The list is open: the edge stays lit, and the chevron turns. */
  open: boolean;
  /** The trigger is off: `disabledStyle` dims it to half, and it takes no press nor hover. */
  disabled?: boolean;
  /** The title stands in for a value (`"No due date"`): in the muted color, as shadcn's placeholders. */
  muted?: boolean;
  /** The app's own clear button lies over the end: room for it. */
  clearSpace?: boolean;
  invalid?: boolean;
  /** An icon before the title, in the muted color (none in the terminal): a lucide `IconNode`, or
   * an image source, such as a set's SVG `data:` URI. */
  icon?: IconSource;
  lead?: JSX.Element;
  /** The chevron at the end (the default); a date picker's trigger has none, its calendar says what opens. */
  chevron?: boolean;
  /** `pickerLook`'s `variant`: the field's well (a select's, a date picker's: the default) or an outline button. */
  variant?: PickerVariant;
  /** Tailwind classes on the trigger. The look is style, so these stand alone. */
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
 * title (muted while it is a placeholder) and the chevron; `icon` and `lead`
 * go before the title (a calendar; a flag, a status's dot, faces). The
 * terminal's select draws its own `▾`.
 */
export function Picker(props: PickerProps) {
  const look = pickerLook({
    open: () => props.open,
    invalid: () => !!props.invalid,
    clearSpace: () => !!props.clearSpace,
    disabled: () => !!props.disabled,
    variant: () => props.variant,
    style: () => props.style ?? {},
  });
  return (
    <View
      // Off is the trigger's own state (`disabledStyle`, no presses and no hover); `nsh/base`'s
      // Select and DatePicker set the same `disabled` on the trigger they are given.
      disabled={props.disabled}
      testID={props.testID}
      role="button"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityValue={{ text: props.title }}
      accessibilityDescribedBy={props.accessibilityDescribedBy}
      accessibilityState={props.accessibilityState}
      ref={(view) => {
        if (typeof props.ref === 'function') props.ref(view);
      }}
      style={look.style}
      hoverStyle={look.hoverStyle}
      activeStyle={look.activeStyle}
      focusVisibleStyle={look.focusVisibleStyle}
      disabledStyle={look.disabledStyle}
      class={props.class}
      classList={props.classList}
    >
      <If when={props.icon && !terminal}>
        <Icon
          icon={props.icon!}
          size={triggerIcon}
          tint={colors.mutedForeground}
        />
      </If>
      {props.lead}
      <Text
        style={{
          flex: 1,
          numberOfLines: 1,
          fontSize: fieldSize.font,
          color: titleInk(!!props.muted, !!props.disabled),
        }}
      >
        {props.title}
      </Text>
      <Chevron
        open={props.open}
        hidden={props.clearSpace || props.chevron === false || terminal}
      />
    </View>
  );
}

// Private helpers

const pointer = platform.desktop;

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
  /** Edged in the danger tone, its focus edge too. */
  invalid?: Live<boolean>;
  /** A clear button lies over the end in place of the chevron: room for it. */
  clearSpace?: Live<boolean>;
  /** Layout over the look (a width), or a function reading it; it may be a list. */
  style?: Live<StyleProp<ViewStyle>>;
  /**
   * `default`: a select's trigger as shadcn's, the input's well
   * (the field fill, the input's edge), so it lines up with the text fields
   * of its form (a date picker's and a color picker's too: in dark
   * shadcn's outline button is the input's fill and edge as well); `outline`:
   * an outline button on the raised surface, for a trigger that is not a
   * form's field. Where `field.trigger` is `"button"` both are the standard button.
   */
  variant?: Live<PickerVariant | undefined>;
  /** It cannot be opened: takes the theme's disabled field where it states one, else 50%. */
  disabled?: Live<boolean>;
}

/**
 * A raised face: the raised surface, its edge the outline button's when the surface draws none of its
 * own. A surface that draws a bevel (`surfaceHasEdgeLine`) or is translucent (`surfaceIsTranslucent`,
 * a glass or a blur instead of an edge) keeps its face.
 */
function outlineFace(): ViewStyle {
  const face = surface('raised').style;
  const edge = face.borderColor;
  const drawsEdge = edge !== undefined && edge !== 'transparent';
  if (
    drawsEdge ||
    surfaceHasEdgeLine('raised') ||
    surfaceIsTranslucent('raised')
  )
    return face;
  return { ...face, borderColor: control('button').outlineEdge };
}

/**
 * A select's or date picker's trigger (spread it on the trigger's view): a
 * row as high as the controls around it (`controlSize.line`), on the field's
 * well (`default`) or the raised surface (`outline`), its edge stronger under
 * the pointer and while the list is open, the danger tone while invalid (each
 * after the surface, which has an edge of its own), the fields' focus edge
 * while it has the keys, sunk to 70% while pressed, and the theme's disabled field where it states
 * one (else 50%) while disabled. Where the theme rests a trigger as a standard button
 * (`field.trigger`), both variants wear that button's face, edge, hover, press and focus ring instead.
 *
 * Dimmed through `disabledStyle`, on the trigger's own `disabled`. The open
 * edge is in `style`, not `expandedStyle`: the trigger keeps the keyboard focus
 * while its list is open, and nsh ranks `expanded` above `focus-visible`, which
 * would hide the focus edge.
 */
function pickerLook(o?: PickerLookOptions) {
  const invalid = () => !!read(o?.invalid);
  const outline = () => read(o?.variant) === 'outline';
  return {
    get style(): ViewStyle {
      const clearSpace = !!read(o?.clearSpace);
      const field = fieldDrawn(control('field'));
      // A trigger that rests as a standard button draws both variants as one.
      const button = triggerIsButton();
      const drawnOutline = outline();
      // A theme that states the ground a field that cannot be used turns over to paints the trigger
      // in it, edge and all (the surface's own stroke), rather than fading it.
      const off =
        read(o?.disabled) && feedback.disabled.replaceFace
          ? feedback.disabled
          : null;
      return {
        flexDirection: 'row',
        alignItems: 'center',
        gap: triggerGap,
        height: fieldSize.height,
        minWidth: pointer ? minTriggerWidth : undefined,
        // With a pointer its title truncates before a row's label is squeezed.
        flexShrink: pointer ? 1 : undefined,
        paddingStart: triggerPadding(),
        // Room for the clear button, which goes over the trigger's end in place of the chevron. In the terminal the
        // select's own marks go over the end, each in a slot of three Cells: ` ▾ `, or ` ×  ▾ `.
        paddingEnd: terminal
          ? (clearSpace ? 6 : 3) * TERMINAL_COLUMN
          : clearSpace
            ? clearInset() + controlSize.clear + 8
            : triggerPadding(),
        ...(button
          ? buttonTriggerFace(off?.style)
          : {
              ...(drawnOutline ? rounded(shape.control) : fieldCorners(field)),
              ...(drawnOutline
                ? { borderWidth: stroke.control }
                : fieldEdgeWidths(field)),
              ...(drawnOutline
                ? off
                  ? off.style
                  : outlineFace()
                : off
                  ? off.style
                  : { backgroundColor: field.ground, ...insetShade() }),
            }),
        ...(invalid()
          ? button
            ? buttonTriggerEdge(colors.destructive)
            : { borderColor: colors.destructive }
          : button
            ? {}
            : read(o?.open) &&
                (drawnOutline
                  ? !surfaceHasEdgeLine('raised')
                  : fieldHasUniformEdge(field))
              ? { borderColor: colors.faint }
              : drawnOutline || off
                ? {}
                : fieldRestEdge(field, field.shadow)),
        ...(terminal || button
          ? {}
          : field.focusLine
            ? { outlineStyle: 'none', outlineWidth: 0 }
            : fieldRing(fieldFocusTone(field, invalid()))),
        transitionProperty: reduceMotion()
          ? 'none'
          : 'border-color, background-color, outline-color, opacity',
        ...cssMotion(motion.state),
        // The look is one object (it is spread on the trigger's view), so a list of styles is
        // flattened into it: the app's style still lands last, over the look's.
        ...flatStyle(read(o?.style) ?? {}),
      };
    },
    get hoverStyle(): ViewStyle | undefined {
      if (invalid()) return undefined;
      if (triggerIsButton()) return feedback.hoverSurface();
      if (outline()) {
        return surfaceHasEdgeLine('raised')
          ? feedback.hoverSurface()
          : { borderColor: colors.faint };
      }
      return fieldHasUniformEdge(fieldDrawn(control('field')))
        ? { borderColor: colors.faint }
        : undefined;
    },
    get activeStyle(): ViewStyle {
      return triggerIsButton() && !invalid()
        ? feedback.press('surface').activeStyle
        : { opacity: feedback.passive.pressedOpacity };
    },
    // The border with the outline, which not every platform draws over it; `focus-visible` is above `hover` in the
    // states' order. Only for the keyboard: a click's focus, and the focus a closing list gives back, draw nothing.
    get focusVisibleStyle(): ViewStyle {
      if (triggerIsButton()) return feedback.focusRing();
      const field = fieldDrawn(control('field'));
      const tone = fieldFocusTone(field, invalid());
      return terminal ? { borderColor: tone } : fieldFocusEdge(field, tone);
    },
    get disabledStyle(): ViewStyle {
      return disabledFade();
    },
  };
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

type SelectContextValue = OpenState & {
  items: ItemRegistry<SelectItemData>;
  contentItems: Signal<(() => SelectItemData[] | undefined) | undefined>;
  trigger: Slot<JSX.Element>;
  /** Where the trigger sits: `SelectTrigger`'s layout, for `SelectContent`'s view to wear. Read as
   * a function, so a style that reads the appearance follows it (P5). */
  triggerLayout: Slot<() => ViewStyle>;
  value: () => string | null;
  change: (event: { value: string | null }) => void;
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
  const items = ctx.contentItems()?.() ?? ctx.items.items();
  return items.find((item) => item.value === value)?.title ?? value;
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

function titleInk(placeholder: boolean, disabled: boolean): string {
  if (disabled && feedback.disabled.replaceFace) return feedback.disabled.ink;
  return placeholder ? colors.mutedForeground : colors.foreground;
}
