// A navigation stack: `nsh/base`'s NavStack and NavPage, and the header the desktops and the web
// draw — a back button, the title, a trailing slot — which iOS and Android take from the system
// instead. A page's actions are data (`NavPageActionItem`): iOS gets them as UIKit bar buttons, the
// other platforms draw them at the header's end. The parts wear `navPageLook`; the stack's own fill
// stays in this file.

import type { JSX, TextStyle, ViewProps, ViewStyle } from 'nsh';
import {
  computed,
  context,
  effect,
  platform,
  signal,
  split,
  Text,
  View,
} from 'nsh';
import {
  NavPage as BaseNavPage,
  type NavPageProps as BaseNavPageProps,
  NavStack as BaseNavStack,
  type NavStackProps as BaseNavStackProps,
} from 'nsh/base';
import { t } from 'nsh/i18n';

import { ChevronLeft, Ellipsis, type IconSource } from '../../lib/ui/icons';
import { joinClass, lookClasses } from '../../lib/ui/look';
import {
  baseChange,
  type ChangeDetails,
  changeDetails,
  inputSource,
} from '../../lib/ui/state';
import {
  colors,
  controlHeight,
  font,
  header,
  resolveSurface,
  stroke,
  surfaceBorderBottom,
  tier,
  windowContentSurface,
} from '../../lib/ui/theme';
import { type Live } from '../../lib/ui/utils';
import { Button, IconButton } from './button';
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuItem,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from './menu';

// The stack and its routes are `nsh/base`'s, with nothing drawn on them: one module to import a
// page's navigation from.
export {
  createNavStack,
  type NavStackChangeEvent,
  type NavStackState,
} from 'nsh/base';

/** What a page reads from the stack it stands in: how many pages it holds, and how to leave one. */
export type NavPageSlot = {
  /** The pages on the stack, the one shown included: more than one means a page to go back to. */
  pages: () => number;
  /** Leaves the page, as the header's back button does: the page's `onBackPress` first, then the pop
   * `popOnBack` allows. */
  back: () => void;
  /** The page's actions as the desktops and the web draw them, for a header of the app's own to
   * place: nothing when the page has none. iOS and Android show them in the system header. */
  actions: () => JSX.Element;
  /** What goes before the title, for a header of the app's own to place: the back button (the
   * drawn header's, pressing `back`) on a page with one below it; on a stack's first page what a
   * navigation shell puts there (`NavRootItem`: a drawer's menu button, the sidebar's button), and
   * nothing outside such a shell. */
  leading: () => JSX.Element;
};

/**
 * The item a navigation shell (`AdaptiveNav`) puts at the start of the header of each stack's first
 * page, where a back button goes on the pages above it: the drawer's menu button, the sidebar's
 * button, the way back to the list of destinations. iOS shows it as a UIKit bar button (`symbol`);
 * the other platforms draw `view`.
 */
export type NavRootItem = {
  /** Its name: what screen readers say, and iOS's bar button's label. */
  label: string;
  /** Its SF Symbol on iOS (`"line.3.horizontal"`). Without one, iOS shows `view` instead. */
  symbol?: string;
  /** Its press, for iOS's bar button. */
  onPress: () => void;
  /** The button the desktops, the web and Android draw. */
  view: () => JSX.Element;
};

/** What a navigation shell gives the pages of its stacks: the item before a first page's title. */
export const NavRootItemContext = context<NavRootItem | null>(null);

/** A bar button UIKit draws itself (`"add"`, `"share"`, `"trash"`, …). */
export type NavPageSystemItem = NonNullable<
  NonNullable<BaseNavPageProps['ios']>['headerRightSystemItem']
>;

/**
 * One of a page's actions, as data: plain values, so an app can build the list, keep it, or take it
 * from an agent. iOS turns it into a UIKit bar button (its `symbol` or `systemItem`, its `badge`, a
 * menu for `items`); Android, the desktops and the web draw it at the header's end, as an icon
 * button with `icon` or a text button without. What it does is reported by id (`NavPage`'s
 * `onAction`, or the `onPress` of the `NavPageAction` that registered it).
 */
export type NavPageActionItem = {
  /** What identifies it in `onAction`: unique on the page, never its label. */
  id: string;
  /** Its words: iOS's label when it has no symbol, the overflow menu's row, what screen readers say. */
  label: string;
  /** Its glyph where the page draws the header (Android, the desktops, the web): a lucide `IconNode`
   * or an image source. Without one, it is drawn as a text button. */
  icon?: IconSource;
  /** Its SF Symbol on iOS (`"square.and.pencil"`). */
  symbol?: string;
  /** A bar button UIKit draws itself on iOS, over `symbol`. */
  systemItem?: NavPageSystemItem;
  /** A short badge on iOS's bar button. */
  badge?: string;
  /** It cannot be pressed. */
  disabled?: boolean;
  /** Its shortcut where the app puts it in its menu bar: `"mod+n"`, as `nsh/desktop`'s menus
   * take it. */
  shortcut?: string;
  /** `primary` shows in the header; `secondary` goes in the page's More menu.
   * @default "primary"
   */
  placement?: 'primary' | 'secondary';
  /** As a row of a menu: checked, with the platform's mark (a filter or a sort that is on). */
  checked?: boolean;
  /** As a row of a menu: in the danger tone, for what deletes or clears. */
  destructive?: boolean;
  /** With any, it opens a menu of these instead of acting itself. */
  items?: readonly NavPageActionItem[];
};

/** How a page action was chosen: its button in the header, or a row of a menu. */
export type NavPageActionReason = 'actionPress' | 'menuSelect';

/** `NavPageAction`'s props: the action's data, its label as the child, and what it does. */
export type NavPageActionProps = Omit<
  NavPageActionItem,
  'id' | 'label' | 'items' | 'checked' | 'destructive'
> & {
  /** What identifies it in the page's `onAction`; one is made up when left out. */
  id?: string;
  /** Its words. */
  children: string;
  /** What it does, besides the page's `onAction`. */
  onPress?: (details: ChangeDetails<NavPageActionReason>) => void;
};

/** A stack's props: its routes, the page shown, and the rest of `nsh/base`'s `NavStack`. */
export type NavStackProps<R> = Omit<BaseNavStackProps<R>, 'onChange'> & {
  /** The routes changed: pushed, popped, replaced or set by the app, or a page the user went back
   * from (a back button, a swipe, the browser's back). After the change is rendered; not for the
   * routes the stack starts with. The routes now, bottom to top; `details` says how
   * (`reason: "none"`: `nsh/base` does not say which move it was). */
  onChange?: (routes: readonly R[], details: ChangeDetails) => void;
};

/** `PageHeader`'s props: the title, the trailing item, and what the back button reads. */
export type PageHeaderProps = {
  /** The title: text, or a function of what it reads, re-read as that changes. */
  title?: Live<string>;
  /** The page's `headerRight`: the system header's trailing item, and this one's. */
  trailing?: JSX.Element;
  /** The page below this one, when there is one: the back button's press. */
  back?: () => void;
  /** Whether it has one: a page below the one shown. */
  above: () => boolean;
  /** Drawn where the back button goes while there is no page below: a shell's `NavRootItem`. */
  leading?: JSX.Element;
  /** Tailwind classes on the bar, after the look's. */
  class?: ViewProps['class'];
  /** Tailwind classes toggled on the bar. */
  classList?: ViewProps['classList'];
  /** Over the header's look's style. */
  style?: ViewProps['style'];
};

/**
 * The page's header: the element drawn there, or a function of the page it heads, which gets the
 * slot the header `NavPage` draws for you reads — so a header of the app's own answers Back the way
 * that one does, without the page's `onBackPress` and the stack being threaded through it.
 *
 * A function, because `nsh/base` mounts the header in the page's own header host, where what the
 * page provides around its children does not reach: an element passed here reads the stack's slot,
 * not the page's.
 */
export type NavPageHeader = JSX.Element | ((page: NavPageSlot) => JSX.Element);

/**
 * A page of the stack. Every prop of `nsh/base`'s [`NavPage`](https://nsh.dev/elements/nav-page)
 * passes through but `header`, which also takes a function of the page; `style` goes over the
 * look's. On the desktops and the web it draws the page's header for you — the back button while
 * there is a page below, `title`, and `headerRight` at its trailing edge — unless `header` says what
 * to draw instead; iOS and Android show their system header, which takes `title` and `headerRight`
 * itself, and this one does not draw.
 */
export type NavPageProps = Omit<BaseNavPageProps, 'header'> & {
  header?: NavPageHeader;
  /** The page's actions as data, before the ones its `NavPageAction` parts register. */
  actions?: readonly NavPageActionItem[];
  /** One of the page's actions was chosen: its `id`, and how. */
  onAction?: (id: string, details: ChangeDetails<NavPageActionReason>) => void;
};

/**
 * A stack of pages, one shown at a time, telling each page how deep the stack is and how to leave it.
 * Every prop of `nsh/base`'s [`NavStack`](https://nsh.dev/elements/nav-stack) passes through; `style`
 * goes over the look's. The slot is given around the stack, not around each page: `nsh/base` reads
 * what a route renders to find the `<NavPage>` it turns into a screen, so nothing may wrap it.
 */
export function NavStack<R>(props: NavStackProps<R>) {
  const [, rest] = split(props, ['children', 'class', 'style', 'onChange']);
  const look = navStackLook;
  const root = computed(() => lookClasses(look.root()));
  return (
    <NavPageSlotContext.Provider
      value={{
        pages: () => props.state.routes().length,
        back: () => props.state.pop(),
      }}
    >
      <BaseNavStack
        {...rest}
        onChange={(event) => props.onChange?.(event.routes, baseChange())}
        class={joinClass(root().class, props.class)}
        style={[root().rest, props.style ?? null]}
      >
        {props.children}
      </BaseNavStack>
    </NavPageSlotContext.Provider>
  );
}

/**
 * The header the desktops and the web draw: the back button while `above()` says there is a page
 * below, the title, and the trailing slot. `NavPage` draws it for you; pass it to
 * `NavPage`'s `header` when a page's header is a header with something added to it, so Back keeps
 * the page's `onBackPress` and the stack's pop.
 */
export function PageHeader(props: PageHeaderProps) {
  const pane = WindowPaneContext();
  const look = navPageLook;
  const covered = () =>
    windowContentSurface() !== null ||
    (pane != null &&
      resolveSurface({ layer: 'chrome' }).materialMode === 'window');
  const bar = computed(() => lookClasses(look.header(covered())));
  return (
    <View
      class={joinClass(
        joinClass(
          bar().class,
          // The ink on the bar, not the title: the title's own class would beat an app's `text-…`.
          lookClasses({ color: header.headerStyle.color } as TextStyle).class,
        ),
        props.class,
      )}
      classList={props.classList}
      style={[bar().rest, props.style ?? null]}
    >
      <If when={props.above()} else={props.leading}>
        <BackButton onPress={() => props.back?.()} />
      </If>
      <Text style={lookClasses(look.title()).rest}>{props.title ?? ''}</Text>
      <If when={props.trailing}>{props.trailing}</If>
    </View>
  );
}

/** A page of the stack: its `header` on the desktops and the web, its content below it. */
export function NavPage(props: NavPageProps) {
  const slot = NavPageSlotContext();
  const pane = WindowPaneContext();
  const look = navPageLook;
  /** A `SplitView` column already handles the window material surface. */
  const handled = () =>
    pane != null &&
    resolveSurface({ layer: 'chrome' }).materialMode === 'window';
  const content = () =>
    handled() ? null : windowContentSurface({ rounded: false });
  const [, rest] = split(props, [
    'header',
    'class',
    'style',
    'children',
    'actions',
    'onAction',
  ]);
  const registered = signal<ActionEntry[]>([]);
  const actions = (): readonly NavPageActionItem[] => [
    ...(props.actions ?? []),
    ...registered().map((entry) => entry.item()),
  ];
  const act = (id: string, reason: NavPageActionReason) => {
    const details = changeDetails<NavPageActionReason>({
      reason,
      source: inputSource(),
    });
    findEntry(registered(), id)?.onPress?.(details);
    props.onAction?.(id, details);
  };
  const actionsHost: ActionsHost = {
    register: (entry) => {
      registered.update((list) => [...list, entry]);
      return () =>
        registered.update((list) => list.filter((found) => found !== entry));
    },
  };
  const drawnActions = () => <NavPageActionBar actions={actions} act={act} />;
  /** Whether a page stands below this one, so the header has a back button to offer. */
  const above = () => slot != null && slot.pages() > 1;
  /** The shell's item before the title, on a stack's first page. */
  const shellItem = NavRootItemContext();
  const rootItem = () => (shellItem != null && !above() ? shellItem : null);
  const leading = () => rootItem()?.view() ?? null;
  /** Whether the page has a header to draw: a back button to offer, a title, or a trailing action. */
  const hasHeader = () =>
    props.title != null ||
    props.headerRight != null ||
    actions().length > 0 ||
    above() ||
    rootItem() != null;
  /** The user pressed back: `onBackPress` first, as the platform's back buttons do, then the pop
   * `popOnBack` allows. */
  const back = () => {
    props.onBackPress?.();
    if (props.popOnBack !== false) slot?.back();
  };
  // The page hands a header of the app's own what it reads to draw a back button of its own: the
  // same depth and the same press the drawn header uses (a custom one replaces it, not what it does).
  const pageSlot: NavPageSlot = {
    pages: () => slot?.pages() ?? 1,
    back,
    actions: drawnActions,
    // The drawn header's own item, so a header of the app's own needs no back button of its own.
    leading: () => (
      <If when={above()} else={leading()}>
        <BackButton onPress={back} />
      </If>
    ),
  };
  const own = props.header;
  // Read once, here where the header is drawn.
  const header =
    own == null ? (
      <If when={hasHeader()}>
        <PageHeader
          title={props.title}
          trailing={
            <>
              {drawnActions()}
              {props.headerRight}
            </>
          }
          back={slot ? back : undefined}
          above={above}
          leading={leading()}
        />
      </If>
    ) : typeof own === 'function' ? (
      own(pageSlot)
    ) : (
      own
    );
  const page = computed(() => lookClasses(look.page(handled())));
  const system = platform.os === 'ios' || platform.os === 'android';
  const ios = platform.os === 'ios';
  // iOS takes the actions as UIKit bar buttons, and the shell's item as a leading one; a non-empty
  // list leaves `headerRight` (or `headerLeft`) out of its bar.
  const iosOptions = (): BaseNavPageProps['ios'] => {
    if (!ios) return props.ios;
    const item = rootItem();
    const left =
      item?.symbol != null &&
      props.headerLeft == null &&
      !props.ios?.headerLeftItems?.length
        ? {
            headerLeftItems: [
              {
                key: 'navRoot',
                symbol: item.symbol,
                label: item.label,
                onPress: item.onPress,
              },
            ],
          }
        : {};
    const right =
      actions().length > 0
        ? { headerRightItems: headerItems(actions(), act) }
        : {};
    return { ...props.ios, ...left, ...right };
  };
  return (
    <BaseNavPage
      {...rest}
      // iOS takes the actions as UIKit bar buttons; a non-empty list leaves `headerRight` out of
      // its bar.
      ios={iosOptions()}
      // The shell's item before the title, where the platform draws the header and the page gives
      // no `headerLeft` of its own: Android's, and iOS's when the item has no symbol.
      headerLeft={
        props.headerLeft ??
        (platform.os === 'android' || (ios && rootItem()?.symbol == null)
          ? (leading() ?? undefined)
          : undefined)
      }
      // System headers take `headerRight`; the drawn header has it in `header`, where the same
      // element must not be mounted twice (the native slot would consume it first). Android's
      // system header has no slot for data, so it takes the drawn actions there.
      headerRight={
        platform.os === 'android' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {drawnActions()}
            {props.headerRight}
          </View>
        ) : system ? (
          props.headerRight
        ) : undefined
      }
      // The system header wears the same roles as theme classes, which NSH resolves natively, so a
      // theme or scheme switch reaches it (a token read into `headerStyle` does not); the page's own
      // `headerClass` and `headerStyle` go over them.
      headerClass={
        system
          ? joinClass(
              'bg-background text-foreground tint-primary',
              props.headerClass,
            )
          : props.headerClass
      }
      contentBackground={
        handled() || content() !== null ? false : props.contentBackground
      }
      header={header}
      class={joinClass(page().class, props.class)}
      style={[page().rest, props.style ?? null]}
    >
      <ActionsContext.Provider value={actionsHost}>
        {props.children}
      </ActionsContext.Provider>
    </BaseNavPage>
  );
}

/**
 * One action of the page it stands in, written as a part: it registers its data with the page,
 * after the page's `actions`, and draws nothing where it is placed. The page shows it in its header
 * as `NavPageActionItem` says; a press runs `onPress`, then the page's `onAction`.
 */
export function NavPageAction(props: NavPageActionProps) {
  const host = ActionsContext();
  const fallback = `action-${++actionIds}`;
  const entry: ActionEntry = {
    item: () => ({
      id: props.id ?? fallback,
      // children-lint: a string label, re-read when it changes ("Star" to "Unstar").
      label: props.children,
      icon: props.icon,
      symbol: props.symbol,
      systemItem: props.systemItem,
      badge: props.badge,
      disabled: props.disabled,
      placement: props.placement,
    }),
    get onPress() {
      return props.onPress;
    },
  };
  effect(() => {
    if (!host) return;
    return host.register(entry);
  });
  return null;
}

// Private helpers & looks

/** An action a `NavPageAction` registered: its data, read as it changes, and its press. */
type ActionEntry = {
  item: () => NavPageActionItem;
  readonly onPress?: (details: ChangeDetails<NavPageActionReason>) => void;
};

/** Where a page's `NavPageAction` parts register. */
type ActionsHost = { register: (entry: ActionEntry) => () => void };

const ActionsContext = context<ActionsHost | null>(null);

let actionIds = 0;

/** The registered entry with `id`: none for an action the page was given as data. */
function findEntry(
  entries: readonly ActionEntry[],
  id: string,
): ActionEntry | undefined {
  return entries.find((entry) => entry.item().id === id);
}

type HeaderItem = NonNullable<
  NonNullable<BaseNavPageProps['ios']>['headerRightItems']
>[number];
type HeaderMenuItem = NonNullable<HeaderItem['menu']>[number];

/** iOS's bar buttons for the actions: the primary ones each, then a More button for the rest. */
function headerItems(
  actions: readonly NavPageActionItem[],
  act: (id: string, reason: NavPageActionReason) => void,
): HeaderItem[] {
  const primary = actions.filter((action) => action.placement !== 'secondary');
  const secondary = actions.filter(
    (action) => action.placement === 'secondary',
  );
  const items = primary.map((action): HeaderItem => {
    const base = {
      key: action.id,
      disabled: action.disabled,
      badge: action.badge,
      ...(action.items?.length
        ? { menu: menuItems(action.items, act) }
        : { onPress: () => act(action.id, 'actionPress') }),
    };
    if (action.systemItem)
      return { ...base, systemItem: action.systemItem, label: action.label };
    if (action.symbol)
      return { ...base, symbol: action.symbol, label: action.label };
    return { ...base, label: action.label };
  });
  if (secondary.length > 0) {
    items.push({
      key: 'more',
      symbol: 'ellipsis.circle',
      label: t('ui.more'),
      menu: menuItems(secondary, act),
    });
  }
  return items;
}

/** The rows of an iOS header menu for the actions, submenus for those with `items`. */
function menuItems(
  actions: readonly NavPageActionItem[],
  act: (id: string, reason: NavPageActionReason) => void,
): HeaderMenuItem[] {
  return actions.map((action) => ({
    label: action.label,
    disabled: action.disabled,
    ...(action.symbol ? { symbol: action.symbol } : {}),
    ...(action.checked != null ? { checked: action.checked } : {}),
    ...(action.destructive ? { destructive: true } : {}),
    ...(action.items?.length
      ? { submenu: menuItems(action.items, act) }
      : { onSelect: () => act(action.id, 'menuSelect') }),
  })) as HeaderMenuItem[];
}

/**
 * The actions where the page draws its own header (Android, the desktops, the web): an icon button
 * for each primary action with an `icon`, a text button for one without, a menu for one with
 * `items`, and a More menu for the secondary ones.
 */
function NavPageActionBar(props: {
  actions: () => readonly NavPageActionItem[];
  act: (id: string, reason: NavPageActionReason) => void;
}) {
  const primary = () =>
    props.actions().filter((action) => action.placement !== 'secondary');
  const secondary = () =>
    props.actions().filter((action) => action.placement === 'secondary');
  return (
    <If when={props.actions().length > 0}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: navPageSize.actionGap,
        }}
      >
        <Each of={primary()} key={(action) => action.id}>
          {(action) => (
            <If
              when={action().items?.length}
              else={
                <If
                  when={action().icon}
                  else={
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={action().disabled}
                      onPress={() => props.act(action().id, 'actionPress')}
                    >
                      {action().label}
                    </Button>
                  }
                >
                  <IconButton
                    icon={action().icon!}
                    accessibilityLabel={action().label}
                    disabled={action().disabled}
                    onPress={() => props.act(action().id, 'actionPress')}
                  />
                </If>
              }
            >
              <Menu>
                <MenuTrigger
                  variant="ghost"
                  icon={action().icon ?? Ellipsis}
                  accessibilityLabel={action().label}
                  disabled={action().disabled}
                />
                <MenuContent align="end">
                  <ActionMenuRows
                    actions={action().items ?? []}
                    act={props.act}
                  />
                </MenuContent>
              </Menu>
            </If>
          )}
        </Each>
        <If when={secondary().length > 0}>
          <Menu>
            <MenuTrigger
              variant="ghost"
              icon={Ellipsis}
              accessibilityLabel={t('ui.more')}
            />
            <MenuContent align="end">
              <ActionMenuRows actions={secondary()} act={props.act} />
            </MenuContent>
          </Menu>
        </If>
      </View>
    </If>
  );
}

/** A drawn menu's rows for the actions, submenus for those with `items`. */
function ActionMenuRows(props: {
  actions: readonly NavPageActionItem[];
  act: (id: string, reason: NavPageActionReason) => void;
}) {
  return (
    <Each of={props.actions} key={(action) => action.id}>
      {(action) => (
        <If
          when={action().items?.length}
          else={
            <If
              when={action().checked != null}
              else={
                <MenuItem
                  icon={action().icon}
                  disabled={action().disabled}
                  destructive={action().destructive}
                  onSelect={() => props.act(action().id, 'menuSelect')}
                >
                  {action().label}
                </MenuItem>
              }
            >
              <MenuCheckboxItem
                icon={action().icon}
                disabled={action().disabled}
                destructive={action().destructive}
                checked={action().checked}
                onCheckedChange={() => props.act(action().id, 'menuSelect')}
              >
                {action().label}
              </MenuCheckboxItem>
            </If>
          }
        >
          <MenuSub>
            <MenuSubTrigger disabled={action().disabled}>
              {action().label}
            </MenuSubTrigger>
            <MenuSubContent>
              <ActionMenuRows actions={action().items ?? []} act={props.act} />
            </MenuSubContent>
          </MenuSub>
        </If>
      )}
    </Each>
  );
}

/** The header's back button: the ghost `IconButton` with a `ChevronLeft`, named "Back". */
function BackButton(props: { onPress: () => void }) {
  return (
    <IconButton
      icon={ChevronLeft}
      accessibilityLabel={t('ui.navStack.back')}
      onPress={() => props.onPress()}
    />
  );
}

/** A page's parts as the looks they wear. A look's fill,
 * edge, corner and ink are classes (`lookClasses`); the rest is style. */
interface NavPageLook {
  /** The page: the window's area. Its fill is `nsh/base`'s, or the window content layer's face
   * over a window material; a page inside a `SplitView` column draws no layer of its own. */
  page(handled?: boolean): ViewStyle;
  /** The header the desktops and the web draw: a bar of the page header's height on the page's
   * fill, the chrome surface's `borderBottom` under it when stated, the room either side its
   * padding leaves. The fill and the hairline's color are classes, so an app's `class` reaches
   * them. `covered` leaves the fill to the window content layer or the column page. */
  header(covered?: boolean): ViewStyle;
  /** The header's title: the theme's `title` type, semibold, in the page's text color, taking
   * the room the back button and the trailing slot leave. */
  title(): TextStyle;
}

/**
 * The look of a page. The header is the app's own on the desktops and the web — `nsh/base` draws
 * no title and no back button there — so it takes the roles the theme keeps for a header wherever
 * it comes from (`header.headerStyle`: the page's fill, the text color, the accent for the tint)
 * and the chrome surface's `borderBottom` under it. iOS and Android draw the system header instead: this
 * look draws nothing there, and `NavPage` gives that header the same roles as theme classes. The page view carries the layout; the fill under the content is
 * `nsh/base`'s (`colors.background`), painted over anything the page view would set.
 */
const navPageLook: NavPageLook = {
  // The page view's own fill and border are drawn over by `nsh/base`, which paints the page's
  // content on the theme's `background` unless `contentBackground` is off: over a window material
  // the content layer is the page's own face instead, and inside a SplitView column the column
  // has already drawn the surface.
  page: (handled = false): ViewStyle => ({
    flex: 1,
    ...(handled ? {} : (windowContentSurface({ rounded: false }) ?? {})),
  }),
  header: (covered = false): ViewStyle => {
    const edge = surfaceBorderBottom('chrome');
    return {
      height: navPageSize.height,
      flexDirection: 'row',
      alignItems: 'center',
      gap: navPageSize.gap,
      paddingHorizontal: navPageSize.padding,
      ...(covered || windowContentSurface() !== null
        ? {}
        : { backgroundColor: header.headerStyle.backgroundColor }),
      ...(edge === null
        ? {}
        : { borderBottomWidth: stroke.hairline, borderBottomColor: edge }),
    };
  },
  title: (): TextStyle => ({
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    fontSize: navPageSize.title,
    fontWeight: font.weight('title'),
    numberOfLines: 1,
  }),
};

const pointer = tier === 'pointer';

/** A page header is a bar, not a control row: shadcn's `h-12`, above a control height scale whose
 * tallest step is the row. */
const HEADER = 48;

/**
 * The page header's numbers: its `height` (a bar's: the theme's tallest height step, and never
 * shorter than `HEADER`), the `padding` either side and the `gap` between its items (the header's
 * own: shadcn's `px-3` and a 8-point gap, the frame's rather than a control's), and the side of
 * its `title` (the theme's `title` type role).
 */
const navPageSize = {
  get height() {
    return Math.max(controlHeight.lg, HEADER);
  },
  get padding() {
    // density: shadcn's `px-3` with a pointer and the touch screen's 16; no theme states 12/16 as
    // `metrics.density.pad` (NSH Gallery's is 12/12, the platform themes' 16/16).
    return pointer ? 12 : 16;
  },
  gap: 8,
  /** Between the header's actions: their buttons' own padding already spaces them. */
  actionGap: 0,
  get title() {
    return font.size('title');
  },
};

/** The stack's parts as the look it wears. */
interface NavStackLook {
  /** The window's area the pages stand in, on the page's fill. */
  root(): ViewStyle;
}

/**
 * The look of a stack: nothing of its own, the fill of the page. The pages are the stack's, drawn
 * one at a time by `nsh/base`; the stack itself only says what its ground is. On a window material
 * (`resolveSurface({ layer: "chrome" }).materialMode === "window"`) the stack leaves the ground to the system
 * window material, and each page takes the theme's `window.content` layer when it states one.
 */
const navStackLook: NavStackLook = {
  root: (): ViewStyle => ({
    flex: 1,
    ...(resolveSurface({ layer: 'chrome' }).materialMode === 'window'
      ? {}
      : { backgroundColor: colors.background }),
  }),
};

/** What a stack gives its pages: its depth and its pop. Each page adds its own actions. */
const NavPageSlotContext = context<Omit<
  NavPageSlot,
  'actions' | 'leading'
> | null>(null);

/** A `SplitView` column, as pages inside it read it from `WindowPaneContext`. */
export type WindowPane = {
  readonly column: 'sidebar' | 'content' | 'detail';
};

/** What a `SplitView` column tells pages inside it: the column has already handled the window
 * material surface, so pages must not draw its face, corner, edge or header fill again. */
export const WindowPaneContext = context<WindowPane | null>(null);
