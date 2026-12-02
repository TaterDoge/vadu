// Tabs: the looks (`tabsLook`, `underlineTabsLook`, `TabTitle`) and the parts that wear them.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { JSX, StyleProp, TextStyle, ViewStyle } from 'nsh';
import {
  cleanup,
  computed,
  context,
  effect,
  platform,
  signal,
  split,
  Text,
  untracked,
  View,
} from 'nsh';
import { SegmentedControl as SystemSegmentedControl } from 'nsh-system-controls';
import {
  Tab as BaseTab,
  type TabProps as BaseTabProps,
  Tabs as BaseTabs,
  type TabsProps as BaseTabsProps,
} from 'nsh/base';

import { selectionHaptic } from '../../lib/ui/haptics';
import { Icon, type IconNode } from '../../lib/ui/icons';
import { controlSize } from '../../lib/ui/surface';
import {
  CAPSULE_RADIUS,
  colors,
  control,
  controlHeight,
  feedback,
  follow,
  font,
  motion,
  rounded,
  shape,
  stroke,
  surface,
  systemControls,
  terminal,
} from '../../lib/ui/theme';
import { joinClass, type Live, read } from '../../lib/ui/utils';

/** Pill track (`default`) or underlined (`line`) tab list. */
export type TabsListVariant = 'default' | 'line';

/** A tab strip's size: the theme's small control height for `sm`, `controlSize.tabs` by default. */
export type TabsSize = 'sm' | 'default';

/**
 * Composition root: the selected tab value, then lists and panels. `nsh/base`
 * has no value-holding root — the list is {@link TabsList}.
 */
export type TabsProps = {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  orientation?: 'horizontal' | 'vertical';
  children?: JSX.Element;
  /** Tailwind classes on the root, after its direction. */
  class?: string | null;
  /** Tailwind classes toggled on the root. They pass through with the other view props. */
  classList?: Record<string, boolean | null | undefined>;
  style?: StyleProp<ViewStyle>;
};

/** `nsh/base`'s Tabs (the tablist). Base props pass through. */
export type TabsListProps = BaseTabsProps & {
  variant?: TabsListVariant;
  /**
   * Height of the `default` track: `default` is `controlSize.tabs`, `sm` the theme's small control
   * height with a smaller label. The `line` variant ignores it.
   * @default "default"
   */
  size?: TabsSize;
  /** Span the row, the tabs sharing its width (a touch screen always does). */
  fill?: Live<boolean>;
};

/** A tab in the list. String children become the label. */
export type TabsTriggerProps = Omit<BaseTabProps, 'selected' | 'children'> & {
  value: string;
  /** A count drawn in a capsule after the label (a Tabs system control is not used). */
  count?: number;
  children?: string | JSX.Element;
};

/** Panel for one `value`. Hidden while another value is selected. */
export type TabsContentProps = {
  value: string;
  children?: JSX.Element;
  /** Tailwind classes on the panel, after its visibility. */
  class?: string | null;
  /** Tailwind classes toggled on the panel. */
  classList?: Record<string, boolean | null | undefined>;
  style?: StyleProp<ViewStyle>;
};

/** Composition root: selected value, then list and content. */
export function Tabs(props: TabsProps) {
  const [, rest] = split(props, [
    'value',
    'defaultValue',
    'onValueChange',
    'orientation',
    'children',
    'class',
    'classList',
    'style',
  ]);
  const uncontrolled = signal(props.value ?? props.defaultValue ?? '');
  const value = () => (props.value != null ? props.value : uncontrolled());
  const orientation = () => props.orientation ?? 'horizontal';

  return (
    <TabsContext.Provider
      value={{
        value,
        orientation,
        onValueChange: (next) => {
          if (props.value == null) uncontrolled.set(next);
          props.onValueChange?.(next);
        },
      }}
    >
      <View
        {...rest}
        class={joinClass(undefined, props.class)}
        classList={props.classList}
        style={[
          {
            // The list, then the panel, a gap apart — a row of the two when the list is vertical.
            flexDirection: orientation() === 'vertical' ? 'row' : 'column',
            alignItems: 'stretch',
            gap: 8,
          },
          props.style ?? null,
        ]}
      >
        {props.children}
      </View>
    </TabsContext.Provider>
  );
}

/** The tab list: a pill track or an underline, with the traveling indicator. */
export function TabsList(props: TabsListProps) {
  const ctx = useTabs();
  const [, rest] = split(props, [
    'variant',
    'size',
    'fill',
    'class',
    'classList',
    'style',
    'indicatorStyle',
    'children',
  ]);
  const variant = () => props.variant ?? 'default';
  // An underlined strip has one size.
  const size = (): TabsSize =>
    variant() === 'line' ? 'default' : (props.size ?? 'default');
  const look = computed(() => listLook(variant(), size(), () => !!props.fill));
  // A plain default strip can be a system segmented control on a platform the theme hands to the
  // system. The items register through the registry; a line strip or a small strip never gets one.
  const system = createSystemSegmented(
    () =>
      ctx != null &&
      variant() === 'default' &&
      size() === 'default' &&
      props.accessibilityLabel == null &&
      !hasLookOverride(props),
  );
  const hidden = (): ViewStyle | null =>
    system.system() ? { display: 'none' } : null;

  const list = (
    <SystemSegmentedContext.Provider value={system}>
      <ListVariantContext.Provider value={variant()}>
        <SizeContext.Provider value={size}>
          <>
            <SystemSegmentedView
              list={system}
              value={() => ctx?.value() ?? ''}
              onChange={(next) => ctx?.onValueChange(next)}
              classList={props.classList}
              testID={props.testID}
            />
            {/* The tabs stay mounted while the system control shows, so their registration does
                not change when the two drawings swap. */}
            <BaseTabs
              {...rest}
              class={props.class}
              classList={props.classList}
              indicatorStyle={[
                look().indicatorStyle,
                props.indicatorStyle ?? null,
              ]}
              style={[look().style, props.style ?? null, hidden()]}
            >
              {props.children}
            </BaseTabs>
          </>
        </SizeContext.Provider>
      </ListVariantContext.Provider>
    </SystemSegmentedContext.Provider>
  );

  if (variant() !== 'line') return list;
  return (
    <View style={{ alignSelf: 'stretch' }}>
      <View testID="tabs-rule" style={underlineTabsLook().rule} />
      {list}
    </View>
  );
}

/** A tab in the list. Selection follows the root {@link Tabs} value. */
export function TabsTrigger(props: TabsTriggerProps) {
  const ctx = useTabs();
  const variant = ListVariantContext();
  const size = SizeContext();
  const system = SystemSegmentedContext();
  // One read, here in the component body: the label is both the system segment's title and the
  // drawn tab's child.
  const kids = props.children;
  const [, rest] = split(props, [
    'value',
    'count',
    'children',
    'class',
    'classList',
    'style',
    'hoverStyle',
    'activeStyle',
    'focusVisibleStyle',
    'disabledStyle',
    'selectedStyle',
    'onPress',
  ]);
  const look = computed(() => listLook(variant, size(), () => false));
  const selected = () => (ctx ? ctx.value() === props.value : false);
  const tab = computed(() =>
    look().tab({
      selected: () => selected(),
      disabled: () => !!props.disabled,
    }),
  );

  // A plain string child is the only label the system control can draw: no count, icon,
  // accessibilityLabel or look override travels to it.
  registerSystemSegment(system, {
    value: () => props.value,
    title: () => (typeof kids === 'string' ? kids : ''),
    disabled: () => !!props.disabled,
    fits: () =>
      typeof kids === 'string' &&
      props.count === undefined &&
      props.accessibilityLabel == null &&
      !hasLookOverride(props),
    onPress: () => props.onPress?.(),
  });

  const drawn = (
    <BaseTab
      {...rest}
      selected={selected()}
      onPress={() => {
        // A press on the already selected tab is not a change: only the drawn path ticks,
        // the system control keeps its own feedback.
        if (!props.disabled && !selected()) selectionHaptic();
        ctx?.onValueChange(props.value);
        props.onPress?.();
      }}
      class={props.class}
      classList={props.classList}
      style={[tab().style, props.style ?? null]}
      hoverStyle={[tab().hoverStyle ?? null, props.hoverStyle ?? null]}
      activeStyle={[tab().activeStyle ?? null, props.activeStyle ?? null]}
      focusVisibleStyle={[
        tab().focusVisibleStyle,
        props.focusVisibleStyle ?? null,
      ]}
      disabledStyle={[tab().disabledStyle, props.disabledStyle ?? null]}
      selectedStyle={props.selectedStyle}
    >
      {typeof kids === 'string' ? (
        <TabTitle name={kids} count={props.count} selected={selected()} />
      ) : (
        kids
      )}
    </BaseTab>
  );

  // The drawn tab and the system segment are one child rendered once: only one is visible.
  return system ? <If when={!system.system()}>{drawn}</If> : drawn;
}

/** Content for one value. Hidden, not unmounted, while another value is selected. */
export function TabsContent(props: TabsContentProps) {
  const ctx = useTabs();
  const [, rest] = split(props, [
    'value',
    'children',
    'class',
    'classList',
    'style',
  ]);
  const shown = () => (ctx ? ctx.value() === props.value : false);
  return (
    <View
      {...rest}
      class={joinClass(undefined, props.class)}
      classList={props.classList}
      style={[{ display: shown() ? 'flex' : 'none' }, props.style ?? null]}
    >
      {props.children}
    </View>
  );
}

/** A tab title's icon: 14 points square. */
const TAB_ICON = 14;

/** The room a tab title's icon takes: the icon and the gap after it. */
export const TAB_ICON_ROOM = TAB_ICON + 6;

/**
 * A tab's label (and icon, and a count in a capsule): the text color while
 * selected, fading in as the indicator arrives (`motion.default`), the icon's
 * two tints crossing over. It keeps its natural width (never truncated) and
 * reports it without the icon (`onWidth`): the same whether the icon shows
 * or not, so a row deciding on its icons by it never flips back.
 * `underline`: a terminal marks the selected tab of an underlined strip by
 * underlining its label, where the strip's indicator, thinner than a Cell,
 * does not show.
 */
export function TabTitle(props: {
  name: string;
  selected: boolean;
  count?: number;
  icon?: IconNode;
  underline?: boolean;
  onWidth?: (bare: number) => void;
  /** Tailwind classes on the label row. The look is style, so these stand alone. */
  class?: string;
  /** Tailwind classes toggled on the label row. */
  classList?: Record<string, boolean | null | undefined>;
  /** Over the label row. */
  style?: StyleProp<ViewStyle>;
}) {
  const on = follow(() => (props.selected ? 1 : 0), motion.default);
  const size = SizeContext();
  // An underlined strip's label takes the accent, a filled one the page's ink.
  const listVariant = ListVariantContext();
  const chosenInk = () =>
    listVariant === 'line' || props.underline
      ? colors.brand
      : colors.foreground;
  const away = on.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  return (
    <View
      class={props.class}
      classList={props.classList}
      onLayout={({ bounds }) =>
        props.onWidth?.(bounds.size.width - (props.icon ? TAB_ICON_ROOM : 0))
      }
      style={[
        { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
        props.style ?? null,
      ]}
    >
      <If when={props.icon}>
        <View style={{ width: TAB_ICON, height: TAB_ICON }}>
          <View style={{ position: 'absolute', opacity: away }}>
            <Icon
              icon={props.icon!}
              size={TAB_ICON}
              tint={colors.mutedForeground}
            />
          </View>
          <View style={{ position: 'absolute', opacity: on }}>
            <Icon icon={props.icon!} size={TAB_ICON} tint={chosenInk()} />
          </View>
        </View>
      </If>
      <Text
        // The tab strip is a fixed height: the text follows the system size, but only so far.
        maxFontSizeMultiplier={1.2}
        style={{
          numberOfLines: 1,
          // No type role has this size: a tab's label is 13 in both tiers (`label` is 14 / 15), 12 on
          // a small strip.
          fontSize: size() === 'sm' ? 12 : 13,
          fontWeight: font.weight('label'),
          color: on.interpolate({
            inputRange: [0, 1],
            outputRange: [colors.mutedForeground, chosenInk()],
          }),
          textDecorationLine:
            terminal && props.underline && props.selected
              ? 'underline'
              : 'none',
        }}
      >
        {props.name}
      </Text>
      <If when={props.count !== undefined}>
        <View
          style={{
            minWidth: 18,
            height: 16,
            paddingHorizontal: 5,
            ...rounded(shape.control),
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: surface('inset').style.backgroundColor,
            borderWidth: stroke.control,
            borderColor: colors.line,
          }}
        >
          <Text
            maxFontSizeMultiplier={1.2}
            style={{
              // No type role has this size: a tab's count is 10.
              fontSize: 10,
              fontWeight: font.weight('title'),
              color: colors.mutedForeground,
              fontVariant: ['tabular-nums'],
            }}
          >
            {props.count}
          </Text>
        </View>
      </If>
    </View>
  );
}

// Shared tabs primitives
// Gallery reads `tabsLook` and `underlineTabsLook`; `radio-group` wears `tabsLook`.

/** The state of one tab or segment, read where the look is applied. */
export interface TabState {
  selected: Live<boolean | undefined>;
  disabled?: Live<boolean | undefined>;
}

/** The props a tab's or segment's look gives it (a `Tab`, a `Radio`). */
export interface TabLook {
  readonly style: ViewStyle;
  readonly hoverStyle: ViewStyle | undefined;
  readonly activeStyle?: ViewStyle;
  readonly focusVisibleStyle: ViewStyle;
  readonly disabledStyle: ViewStyle;
}

/** Options of `tabsLook`. */
export interface TabsLookOptions {
  /**
   * `default`: `controlSize.tabs` (the theme's tallest control); `sm`: `controlHeight.sm`.
   * Read where it is drawn.
   */
  size?: Live<TabsSize>;
  /** Span the strip, the tabs sharing its width (always on a touch screen). */
  fill?: Live<boolean>;
}

/**
 * A tab strip's look: a sunken track with a plate for the selected tab, and the tab's own box as
 * that plate — the pointer's hover lands exactly where the mark does. A `default` track is
 * `controlSize.tabs` high, its corners concentric with the mark; `sm` is `controlHeight.sm` high
 * with a smaller label. The track is as wide as its tabs with a pointer (`fill` spans the row, as
 * a touch screen always does). `tab(state)`: a tab's props (hover on the others, the focus ring,
 * dimmed while disabled). Pair each tab with a `TabTitle`. `thumbStyle` draws the plate on a
 * `Radio` itself; `label` is the text for a segment that draws its own (a `Radio`).
 */
export function tabsLook(o?: TabsLookOptions) {
  const small = () => read(o?.size) === 'sm';
  const spread = () => !pointer || !!read(o?.fill);
  // The track's padding, and the room the plate keeps inside it: the same step, so a tab's own
  // box is the plate's box — the one the pointer's hover paints.
  const inset = () => (small() ? 2 : 3);
  // The track's corner, and the plate's one step inside it — concentric: `tabs.track.corner`
  // (`full` snaps to half the strip's height), with the curve the theme states for corners.
  const height = () => (small() ? controlHeight.sm : controlSize.tabs);
  const radius = () => {
    const c = control('tabs').corner;
    return c === CAPSULE_RADIUS ? height() / 2 : c;
  };
  const corners = (step = 0) => rounded(radius(), step);
  const plate = () => surface('plate').style;
  const plateBorderWidth = () => {
    const edge = plate().borderColor;
    return edge === undefined || edge === 'transparent' ? 0 : stroke.control;
  };
  const thumb = (): ViewStyle => ({
    ...corners(inset()),
    borderWidth: plateBorderWidth(),
    borderColor: 'transparent',
    ...plate(),
  });
  return {
    get style(): ViewStyle {
      const track = control('tabs');
      return {
        height: height(),
        flexDirection: 'row',
        alignSelf: spread() ? 'stretch' : 'flex-start',
        gap: 2,
        padding: inset(),
        ...corners(),
        borderWidth: track.edge === null ? 0 : stroke.control,
        borderColor: track.edge ?? 'transparent',
        backgroundColor: track.face ?? 'transparent',
        boxShadow: surface('inset').style.boxShadow,
      };
    },
    get indicatorStyle(): ViewStyle {
      return {
        top: inset(),
        bottom: inset(),
        ...thumb(),
      };
    },
    /** The selected segment drawn on itself (a `Radio`'s `checkedStyle`). */
    get thumbStyle(): ViewStyle {
      return thumb();
    },
    tab(state: TabState): TabLook {
      return {
        get style(): ViewStyle {
          return {
            ...(spread()
              ? { flex: 1, paddingHorizontal: 7 }
              : { flexShrink: 0, paddingHorizontal: 8 }),
            ...corners(inset()),
            borderWidth: plateBorderWidth(),
            borderColor: 'transparent',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
          };
        },
        get hoverStyle() {
          return hoverOf(state);
        },
        get focusVisibleStyle() {
          return feedback.focusRing();
        },
        get disabledStyle(): ViewStyle {
          return { opacity: feedback.disabled.contentOpacity };
        },
      };
    },
    label(selected: Live<boolean | undefined>): TextStyle {
      return {
        numberOfLines: 1,
        // No type role has this size: a segment's 12, 13 or 14 follow the control's size.
        fontSize: pointer ? 12 : small() ? 13 : 14,
        fontWeight: font.weight('label'),
        color: read(selected) ? colors.foreground : colors.mutedForeground,
      };
    },
  };
}

/**
 * An underlined tab strip's look: tabs as wide as their labels
 * (`controlSize.tabs` high), a 2-point accent line (`indicatorStyle`) at the
 * strip's bottom that travels and stretches to the selected tab, over a
 * hairline (`rule`, a view under the strip: outside a scroll view holding
 * it, so its clipping never cuts the line). `tab(state)`: a tab's props
 * (hover on the others, a press that dims, the focus ring, dimmed while
 * disabled).
 */
export function underlineTabsLook() {
  return {
    get style(): ViewStyle {
      return { flexDirection: 'row', gap: 2, paddingTop: 3 };
    },
    get indicatorStyle(): ViewStyle {
      return {
        bottom: 0,
        height: TAB_LINE,
        borderRadius: TAB_LINE / 2,
        backgroundColor: colors.brand,
      };
    },
    get rule(): ViewStyle {
      return {
        pointerEvents: 'none',
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: stroke.hairline,
        backgroundColor: colors.line,
      };
    },
    tab(state: TabState): TabLook {
      return {
        get style(): ViewStyle {
          return {
            height: controlSize.tabs,
            paddingHorizontal: TAB_PAD,
            marginBottom: 4,
            ...rounded(shape.control),
            borderWidth: stroke.control,
            borderColor: 'transparent',
            justifyContent: 'center',
          };
        },
        get hoverStyle() {
          return hoverOf(state);
        },
        get activeStyle(): ViewStyle {
          return { opacity: feedback.passive.pressedOpacity };
        },
        get focusVisibleStyle() {
          return feedback.focusRing();
        },
        get disabledStyle(): ViewStyle {
          return { opacity: feedback.disabled.contentOpacity };
        },
      };
    },
  };
}

// Private helpers & looks

const pointer = platform.desktop;

/** Under the pointer, a tab that is neither selected nor disabled. */
const hoverOf = (state: TabState) =>
  read(state.selected) || read(state.disabled)
    ? undefined
    : feedback.hoverStyle();

/** The pad at an underlined tab's sides. */
const TAB_PAD = 8;

/** The line an underlined strip draws: 2 points, the accent, over the whole tab. */
const TAB_LINE = 2;

function listLook(
  variant: TabsListVariant,
  size: TabsSize,
  fill?: Live<boolean>,
) {
  return variant === 'line' ? underlineTabsLook() : tabsLook({ size, fill });
}

type TabsContextValue = {
  value: () => string;
  onValueChange: (value: string) => void;
  orientation: () => 'horizontal' | 'vertical';
};

const TabsContext = context<TabsContextValue | null>(null);
const ListVariantContext = context<TabsListVariant>('default');
const SizeContext = context<() => TabsSize>(() => 'default');

function useTabs() {
  return TabsContext();
}

// The segment registry of one list. It lives here rather than in `lib/`: `Tabs` is its only user.

/** One segment as the system control needs it, read where the item is drawn. */
type SystemSegment = {
  value: () => string;
  title: () => string;
  disabled: () => boolean;
  fits: () => boolean;
  onPress?: () => void;
};

/** A list's registered segments and the system control they may become. */
type SystemSegmented = {
  /** Whether the platform draws the control. Read where the list and its items render. */
  system: () => boolean;
  /** Register a segment; a value keeps the rank it first had. */
  register: (segment: SystemSegment) => number;
  /** Drop a segment that has gone away. */
  unregister: (id: number) => void;
  items: () => { title: string; disabled: boolean }[];
  selectedIndex: (value: string) => number;
  /** The chosen segment's value and press callback; a disabled segment reports nothing. */
  choose: (
    index: number,
  ) => { value: string; onPress?: () => void } | undefined;
};

/**
 * A list's segment registry and the decision to hand drawing to the system. `eligible` states the
 * list's own limits (the size and variant, labels and look overrides); the platform check and the
 * items' `fits` checks are shared here. The decision waits for a commit, after every item has
 * registered.
 */
function createSystemSegmented(eligible: () => boolean): SystemSegmented {
  const registered: (SystemSegment & { id: number; rank: number })[] = [];
  const ranks = new Map<string, number>();
  const counters = { id: 0, rank: 0 };
  const revision = signal(0);
  const ready = signal(false);

  const register = (segment: SystemSegment) =>
    untracked(() => {
      const value = segment.value();
      const existing = ranks.get(value);
      const rank = existing ?? counters.rank;
      const id = ++counters.id;
      if (existing === undefined) counters.rank += 1;
      ranks.set(value, rank);
      registered.push({ ...segment, id, rank });
      revision.update((n) => n + 1);
      return id;
    });
  const unregister = (id: number) =>
    untracked(() => {
      const at = registered.findIndex((slot) => slot.id === id);
      if (at === -1) return;
      registered.splice(at, 1);
      revision.update((n) => n + 1);
    });
  const segments = () => [...registered].sort((a, b) => a.rank - b.rank);

  effect(() => {
    revision();
    const next =
      systemControls() &&
      eligible() &&
      registered.every((segment) => segment.fits());
    if (ready() !== next) ready.set(next);
  });

  return {
    system: () => ready(),
    register,
    unregister,
    items: () => {
      revision();
      return segments().map((segment) => ({
        title: segment.title(),
        disabled: segment.disabled(),
      }));
    },
    selectedIndex: (value) => {
      revision();
      const slots = segments();
      const index = slots.findIndex((slot) => slot.value() === value);
      return index === -1 ? slots.length : index;
    },
    choose: (index) => {
      const segment = segments()[index];
      if (!segment || segment.disabled()) return undefined;
      return { value: segment.value(), onPress: segment.onPress };
    },
  };
}

/** Register a part as a system segment and drop it when the part goes away. */
function registerSystemSegment(
  list: SystemSegmented | null,
  segment: SystemSegment,
): void {
  if (!list) return;
  const id = list.register(segment);
  cleanup(() => list.unregister(id));
}

const SystemSegmentedContext = context<SystemSegmented | null>(null);

/** The system's control when the list decided to use it, over the drawn list it replaces. */
function SystemSegmentedView(props: {
  list: SystemSegmented;
  value: () => string;
  onChange: (value: string) => void;
  classList?: Record<string, boolean | null | undefined>;
  testID?: string;
}): JSX.Element {
  return (
    <If when={props.list.system()}>
      <SystemSegmentedControl
        items={props.list.items()}
        selectedIndex={props.list.selectedIndex(props.value())}
        classList={props.classList}
        testID={props.testID}
        style={{ alignSelf: 'stretch' }}
        onChange={({ index }) => {
          const chosen = props.list.choose(index);
          if (!chosen) return;
          props.onChange(chosen.value);
          chosen.onPress?.();
        }}
      />
    </If>
  );
}

/** A prop the system control cannot take: a look override, a platform look or an extra state. */
function hasLookOverride(props: object): boolean {
  const values = props as Record<string, unknown>;
  return Object.keys(values).some((key) => {
    const value = values[key];
    return (
      value != null &&
      (key === 'class' ||
        key.endsWith('Class') ||
        key === 'classList' ||
        key === 'style' ||
        key.endsWith('Style') ||
        key === 'ios' ||
        key === 'android' ||
        key === 'windows' ||
        key === 'web')
    );
  });
}
