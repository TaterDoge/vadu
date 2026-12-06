// A sheet: the panel (`sheetPanel`) and the parts that wear it. The grabber is this file's own.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { JSX, TextProps, ViewProps, ViewStyle } from 'nsh';
import {
  cleanup,
  context,
  keyboardFrame,
  safeArea,
  Scroll,
  signal,
  split,
  View,
  windowSize,
} from 'nsh';
import {
  type OpenChangeReason,
  Sheet as BaseSheet,
  type SheetProps as BaseSheetProps,
} from 'nsh/base';
import { t } from 'nsh/i18n';

/** A height the sheet rests at (`detents`, `detent`), from `nsh/base`. */
export type { SheetDetent } from 'nsh/base';

import { backdrop, dialogText, dialogTitle } from '../../lib/ui/popup';
import { createOpenState, type OpenState } from '../../lib/ui/state';
import {
  alpha,
  colors,
  cornerCurve,
  shape,
  stroke,
  surface,
  surfaceBorderWidth,
  terminal,
} from '../../lib/ui/theme';
import { AsText, joinClass } from '../../lib/ui/utils';
import { Action, type ButtonProps } from './button';

/** The edge of the screen a sheet comes from. */
export type SheetSide = 'bottom' | 'top' | 'left' | 'right';

/** Why a sheet closed (`onOpenChange`'s `reason`): `nsh/base`'s `OpenChangeReason`, under this part's name. */
export type SheetOpenChangeReason = OpenChangeReason;

/** The root: it owns whether the sheet is open, and nothing of how it looks. It draws no view. */
export type SheetProps = {
  /** Controlled; leave it out and the root keeps the state (`defaultOpen`). */
  open?: boolean | null;
  defaultOpen?: boolean;
  children?: JSX.Element;
  onOpenChange?: (event: {
    open: boolean;
    reason: SheetOpenChangeReason;
  }) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onCancel?: () => void;
};

/**
 * The panel. Every prop of `nsh/base`'s Sheet passes through but the ones the root owns;
 * `popupStyle` and `backdropStyle` go over the look's.
 */
export type SheetContentProps = Omit<
  BaseSheetProps,
  'open' | 'onOpenChange' | 'onOpen' | 'onClose' | 'onCancel' | 'closeOnSwipe'
> & {
  /** The edge it comes from (default `bottom`).
   * @default "bottom"
   */
  side?: SheetSide;
  /** A drag down closes it: on at the bottom edge, off at the others.
   * @default side === "bottom"
   */
  closeOnSwipe?: boolean;
  /** The body scrolls inside the panel, and a drag on it puts the keyboard away (a form's fields
   * come and go in a sheet: the body is where a finger lands to see what is under it). Give
   * `scroll={false}` for a body that fits, or one that scrolls itself.
   * @default true
   */
  scroll?: boolean;
  children?: JSX.Element;
};

/**
 * What opens the sheet: a string is a `Button`'s label, anything else a pressable of its own.
 * An element child keeps its own look and press, so the button props (`variant`, `size`, `icon`,
 * `busy`, `disabled`, `expanded`) do not reach it; `class`, `classList`, `style`, `testID` and the
 * accessibility props land on whichever node the child is.
 */
export type SheetTriggerProps = Omit<ButtonProps, 'children'> & {
  children?: string | JSX.Element;
};

/** What closes the sheet: as `SheetTrigger`; `onPress` runs before it closes. */
export type SheetCloseProps = SheetTriggerProps & {
  /** Runs before the sheet closes. */
  onPress?: () => void;
};

/** The heading block of a sheet: a title and its description, 2 points apart. */
export type SheetHeaderProps = Omit<ViewProps, 'children'> & {
  children?: JSX.Element;
};

/** The actions of a sheet, one under the other, each as wide as the panel, 8 points apart. */
export type SheetFooterProps = Omit<ViewProps, 'children'> & {
  children?: JSX.Element;
};

/**
 * A sheet's title, in `DialogTitle`'s type: 17 points with a pointer, 20 on a touch screen. A
 * string title also names the sheet's dialog for screen readers, unless `SheetContent` has an
 * `accessibilityLabel` of its own. An element child is drawn as given, so the text props do not
 * reach it. It reads as a heading (`role="header"` at `accessibilityLevel` 2, the panel being one
 * region of the window); a `role` or an `accessibilityLevel` the app gives wins.
 */
export type SheetTitleProps = Omit<TextProps, 'children'> & {
  children?: string | JSX.Element;
};

/** A sheet's description, in `DialogDescription`'s type: the body size in the muted ink. An element child is drawn as given, so the text props do not reach it. */
export type SheetDescriptionProps = Omit<TextProps, 'children'> & {
  children?: string | JSX.Element;
};

/** The root of a sheet's parts. */
export function Sheet(props: SheetProps) {
  const state = createOpenState<OpenChangeReason>(props);
  // A title's text, so the sheet's dialog can be named by it: `SheetTitle` writes it while the
  // panel's children are made, and `SheetContent` reads it for `accessibilityLabel`.
  const title = signal<string | null>(null);
  return (
    <SheetContext.Provider
      value={{
        ...state,
        title,
        setTitle: (next) => title.set(next),
        get onOpen() {
          return props.onOpen;
        },
        get onClose() {
          return props.onClose;
        },
        get onCancel() {
          return props.onCancel;
        },
      }}
    >
      {props.children}
    </SheetContext.Provider>
  );
}

/** Opens the sheet, after its own `onPress`. */
export function SheetTrigger(props: SheetTriggerProps) {
  const ctx = useSheet();
  return (
    <Action
      {...props}
      onPress={() => {
        props.onPress?.();
        ctx.setOpen(true);
      }}
    />
  );
}

/** Closes the sheet, after its own `onPress`. */
export function SheetClose(props: SheetCloseProps) {
  const ctx = useSheet();
  const [, rest] = split(props, ['onPress']);
  return (
    <Action
      {...rest}
      onPress={() => {
        props.onPress?.();
        ctx.setOpen(false, 'closePress');
      }}
    />
  );
}

/**
 * The panel that slides in from `side`, over the theme's scrim. Its body scrolls (`scroll`), a
 * drag on it putting the keyboard away. A bottom one shows the grabber
 * `nsh/base` gives it (`grabber`, default on), in the grabber's look; give `grabber={false}`
 * for a sheet the app drags by something of its own. A bottom one also closes on a downward
 * swipe (`closeOnSwipe`, default on); the other sides do not follow a drag.
 */
export function SheetContent(props: SheetContentProps) {
  const ctx = useSheet();
  const [, rest] = split(props, [
    'side',
    'closeOnSwipe',
    'scroll',
    'children',
    'popupStyle',
    'backdropStyle',
  ]);
  const side = () => props.side ?? 'bottom';
  cleanup(() => ctx.setTitle(null));
  return (
    <BaseSheet
      {...rest}
      side={side()}
      closeOnSwipe={props.closeOnSwipe ?? side() === 'bottom'}
      grabber={props.grabber ?? side() === 'bottom'}
      grabberAccessibilityLabel={
        props.grabberAccessibilityLabel ?? t('ui.sheet.grabber')
      }
      grabberStyle={[sheetGrabber(), props.grabberStyle ?? null]}
      accessibilityLabel={props.accessibilityLabel ?? ctx.title() ?? undefined}
      open={ctx.open()}
      onOpenChange={({ open, reason }) => ctx.setOpen(open, reason)}
      onOpen={ctx.onOpen}
      onClose={ctx.onClose}
      onCancel={ctx.onCancel}
      backdropStyle={[backdrop(), props.backdropStyle ?? null]}
      popupStyle={[sheetPanel(side()), props.popupStyle ?? null]}
    >
      {/* 随面板开合创建内容，避免重新打开时保留旧搜索词。 */}
      {props.scroll === false ? (
        props.children
      ) : (
        <Scroll
          style={{ flexGrow: 1, flexShrink: 1 }}
          contentStyle={{ gap: 14 }}
          keyboardDismissMode="on-drag"
        >
          {props.children}
        </Scroll>
      )}
    </BaseSheet>
  );
}

/** The heading block of a sheet: a title and its description, 2 points apart. */
export function SheetHeader(props: SheetHeaderProps) {
  const [, rest] = split(props, ['children', 'class', 'classList', 'style']);
  return (
    <View
      {...rest}
      class={joinClass(undefined, props.class)}
      classList={props.classList}
      style={[{ gap: 2 }, props.style ?? null]}
    >
      {props.children}
    </View>
  );
}

/** The actions of a sheet, one under the other, each as wide as the panel. */
export function SheetFooter(props: SheetFooterProps) {
  const [, rest] = split(props, ['children', 'class', 'classList', 'style']);
  return (
    <View
      {...rest}
      class={joinClass(undefined, props.class)}
      classList={props.classList}
      style={[
        { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
        props.style ?? null,
      ]}
    >
      {props.children}
    </View>
  );
}

/**
 * A sheet's title, in `DialogTitle`'s type, a heading at level 2 unless the app says otherwise. A
 * string title also names the sheet's dialog for screen readers, unless `SheetContent` has an
 * `accessibilityLabel` of its own.
 */
export function SheetTitle(props: SheetTitleProps) {
  const ctx = useSheet();
  const [own, rest] = split(props, [
    'role',
    'accessibilityLevel',
    'children',
    'class',
    'classList',
    'style',
  ]);
  const kids = props.children;
  const text = typeof kids === 'string' ? kids : null;
  if (ctx.title() !== text) ctx.setTitle(text);
  return (
    <AsText
      {...rest}
      role={own.role ?? 'header'}
      accessibilityLevel={own.accessibilityLevel ?? 2}
      class={joinClass(undefined, props.class)}
      classList={props.classList}
      style={[dialogTitle(), props.style ?? null]}
    >
      {kids}
    </AsText>
  );
}

/** A sheet's description, in `DialogDescription`'s type: the body size in the muted ink. */
export function SheetDescription(props: SheetDescriptionProps) {
  const [, rest] = split(props, ['children', 'class', 'classList', 'style']);
  return (
    <AsText
      {...rest}
      class={joinClass(undefined, props.class)}
      classList={props.classList}
      style={[dialogText(), props.style ?? null]}
    >
      {props.children}
    </AsText>
  );
}

// Shared sheet primitives
// `sheetPanel` is the panel's look, for a panel drawn without `SheetContent` (a frame that shows a sheet in place).

/**
 * A sheet's panel (`nsh/base`'s `Sheet`'s `popupStyle`): the modal surface's
 * face (`surface("modal")`), shadow and edge (only along the inner side facing
 * the screen, never along the screen edge). At the bottom (or the top) it spans
 * the width, its two inner corners on `shape.modal`, 16 points of padding at
 * its sides and its rows 14 apart, kept above the home indicator (the sheet
 * itself stands above the keyboard), and never taller than the screen
 * below the status bar; a bottom one leads with the grabber. At the
 * left or the right it is the full height, at most 360 points wide (48
 * short of a narrow window), its inner corners on `shape.modal`, 20
 * points of padding inside the safe area.
 */
export function sheetPanel(side: SheetSide): ViewStyle {
  const modal = surface('modal').style;
  const edge = modal.borderColor;
  const edgeWidth = terminal
    ? stroke.hairline
    : surfaceBorderWidth(typeof edge === 'string' ? edge : undefined);
  const face: ViewStyle = terminal
    ? { borderColor: colors.border }
    : { ...modal };
  if (side === 'bottom' || side === 'top') {
    const bottom = side === 'bottom';
    return {
      ...face,
      ...(bottom
        ? {
            borderTopWidth: edgeWidth,
            borderTopLeftRadius: shape.modal,
            borderTopRightRadius: shape.modal,
            paddingTop: 8,
          }
        : {
            borderBottomWidth: edgeWidth,
            borderBottomLeftRadius: shape.modal,
            borderBottomRightRadius: shape.modal,
            paddingTop: 'calc(env(safe-area-inset-top) + 16px)',
            paddingBottom: 20,
          }),
      ...cornerCurve,
      // A bottom sheet stands above the keyboard while a field has it (`Sheet` lifts it by the keyboard past the home
      // indicator): its room is what the keyboard leaves.
      maxHeight:
        windowSize().height -
        (bottom
          ? safeArea().top +
            Math.max(0, keyboardFrame().height - safeArea().bottom)
          : safeArea().bottom) -
        24,
      paddingHorizontal: 16,
      // Above the home indicator, which is behind the keyboard while it is up.
      ...(bottom
        ? { paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }
        : {}),
      gap: 14,
    };
  }
  return {
    ...face,
    width: Math.min(360, windowSize().width - 48),
    paddingHorizontal: 20,
    paddingTop: 'calc(env(safe-area-inset-top) + 16px)',
    paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)',
    gap: 16,
    ...cornerCurve,
    // physical: `side` is the window edge the sheet stands on, so its inner edge (the border and the corners) is physical too.
    ...(side === 'right'
      ? {
          borderLeftWidth: edgeWidth,
          borderTopLeftRadius: shape.modal,
          borderBottomLeftRadius: shape.modal,
        }
      : {
          borderRightWidth: edgeWidth,
          borderTopRightRadius: shape.modal,
          borderBottomRightRadius: shape.modal,
        }),
  };
}

// Private helpers

/** The grabber's geometry: one 36×5 pill in every theme, the platforms' common size (M3's drag
 * handle is 32×4; theme contract v2 keeps one grabber rather than a per-theme table). */
const GRABBER_WIDTH = 36;
const GRABBER_HEIGHT = 5;

/** The grabber at the top of a bottom sheet (its `grabberStyle`): a pill centered at the top
 * edge in the muted ink the theme already dims with (`colors.mutedForeground` at 40%), so it
 * reads on the card and on whatever a sheet is dragged over. It is the sheet's own handle — the
 * one `nsh/base` lets a press and a screen reader drag between detents — not a picture of one, so
 * a sheet never shows two. */
function sheetGrabber(): ViewStyle {
  return {
    width: GRABBER_WIDTH,
    height: GRABBER_HEIGHT,
    borderRadius: Math.ceil(GRABBER_HEIGHT / 2),
    alignSelf: 'center',
    backgroundColor: alpha(colors.mutedForeground, 0.4),
  };
}

type SheetContextValue = OpenState &
  Pick<SheetProps, 'onOpen' | 'onClose' | 'onCancel'> & {
    /** The title a `SheetTitle` registered, for the dialog's accessible name. */
    title: () => string | null;
    setTitle: (title: string | null) => void;
  };

const SheetContext = context<SheetContextValue | null>(null);

function useSheet() {
  const ctx = SheetContext();
  if (!ctx) throw new Error('Sheet parts must be used within <Sheet>');
  return ctx;
}
