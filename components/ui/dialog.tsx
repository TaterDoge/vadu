// A card dialog: the look (`dialogCard`, `dialogTitle`, `dialogText`) at the top, and the parts that
// wear it below. `nsh/base`'s `Dialog` is the box; what this file adds is its card.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { JSX, Signal, TextProps, ViewProps, ViewStyle } from 'nsh';
import {
  cleanup,
  context,
  keyboardFrame,
  platform,
  safeArea,
  Scroll,
  signal,
  split,
  View,
  windowSize,
} from 'nsh';
import {
  Dialog as BaseDialog,
  type DialogProps as BaseDialogProps,
} from 'nsh/base';

import { backdrop, dialogText, dialogTitle } from '../../lib/ui/popup';
import { createOpenState, type OpenState } from '../../lib/ui/state';
import {
  colors,
  rounded,
  shape,
  stroke,
  surface,
  surfaceBorderWidth,
  terminal,
} from '../../lib/ui/theme';
import { AsText } from '../../lib/ui/utils';
import { Action, type ButtonProps } from './button';

/** Why a dialog's open state changed (`onOpenChange`'s `reason`): `nsh/base`'s reasons, under this part's name. */
export type DialogOpenChangeReason = Parameters<
  NonNullable<BaseDialogProps['onOpenChange']>
>[0]['reason'];

/** The root: it owns whether the dialog is open, and nothing of how it looks. */
export type DialogProps = {
  /** Controlled; leave it out and the root keeps the state (`defaultOpen`). */
  open?: boolean | null;
  defaultOpen?: boolean;
  children?: JSX.Element;
  onOpenChange?: (event: {
    open: boolean;
    reason: DialogOpenChangeReason;
  }) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onCancel?: () => void;
};

/**
 * The card, over the theme's scrim: its body scrolls inside the card's height cap (`dialogCard`)
 * and its footer (`DialogFooter`) stays at its end. `presentation` (iOS and Android) hands the
 * dialog to the system — `fullScreen`, `pageSheet` or `formSheet` — and the card is not worn at all
 * (`dialogPage`), the system's own surface taking its place. Every prop of `nsh/base`'s Dialog
 * passes through but the ones the root owns; `style` and `backdropStyle` go over the look's.
 * `animation` defaults to `fade`, a card's.
 */
export type DialogContentProps = Omit<
  BaseDialogProps,
  'open' | 'onOpenChange' | 'onOpen' | 'onClose' | 'onCancel'
> & {
  /** The card's width, never wider than 90% of the window (default 360 with a pointer, 320 on a touch screen).
   * @default 360
   */
  width?: number;
  /**
   * The body scrolls inside the card's height cap (default), a `DialogFooter` staying at its end.
   * `false` draws the children as given, with no scroll of the shell's — for a body that takes
   * gestures of its own (a lightbox's pinch and pan, an editor's canvas).
   */
  scroll?: boolean;
};

/**
 * What opens the dialog: a string is a `Button`'s label, anything else a pressable of its own.
 * An element child keeps its own look and takes its own press, so the button props (`variant`,
 * `size`, `icon`, `busy`, `disabled`, `expanded`) do not reach it; `class`, `classList`, `style`,
 * `testID` and the accessibility props land on whichever node the child is.
 */
export type DialogTriggerProps = Omit<ButtonProps, 'children'> & {
  children?: string | JSX.Element;
};

/** What closes the dialog: as `DialogTrigger`; `onPress` runs before it closes. */
export type DialogCloseProps = DialogTriggerProps & {
  /** Runs before the dialog closes. */
  onPress?: () => void;
};

/**
 * A text part of the card (`DialogTitle`, `DialogDescription`). An element child is drawn as given,
 * so the text props do not reach it.
 *
 * `DialogTitle` reads as a heading to assistive technologies (`role="header"` at
 * `accessibilityLevel` 2, the card being one region of the window); a `role` or an
 * `accessibilityLevel` the app gives wins.
 */
export type DialogTextProps = Omit<TextProps, 'children'> & {
  children?: string | JSX.Element;
};

/** The row of actions at the card's end. */
export type DialogFooterProps = Omit<ViewProps, 'children'> & {
  children?: JSX.Element;
};

/** The root of a dialog's parts. */
export function Dialog(props: DialogProps) {
  const state = createOpenState<DialogOpenChangeReason>(props);
  const footer = signal<JSX.Element | null>(null);
  return (
    <DialogContext.Provider
      value={{
        ...state,
        footer,
        setFooter: (node) => footer.set(node),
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
    </DialogContext.Provider>
  );
}

/** Opens the dialog, after its own `onPress`. */
export function DialogTrigger(props: DialogTriggerProps) {
  const ctx = useDialog();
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

/** Closes the dialog, after its own `onPress`. */
export function DialogClose(props: DialogCloseProps) {
  const ctx = useDialog();
  return (
    <Action
      {...props}
      onPress={() => {
        props.onPress?.();
        ctx.setOpen(false, 'closePress');
      }}
    />
  );
}

/** The card, over the theme's scrim: its body scrolls under the card's height cap, its footer
 * (`DialogFooter`) stays at its end. A dialog the system presents itself is a page instead
 * (`dialogPage`), and one the app fills the window with passes `dialogPage()` as `style`. */
export function DialogContent(props: DialogContentProps) {
  const ctx = useDialog();
  const [, rest] = split(props, [
    'width',
    'children',
    'style',
    'backdropStyle',
    'animation',
    'presentation',
    'scroll',
  ]);
  const presentation = () => props.presentation;
  // The system presents it itself on a phone or a tablet; anywhere else the presentation is
  // ignored and the card stands.
  const presented = () => presentation() !== undefined && !platform.desktop;
  // Read once, here where the body is drawn; the branch below is the one that draws it.
  const body = props.children;
  return (
    <BaseDialog
      {...rest}
      presentation={presentation()}
      open={ctx.open()}
      animation={props.animation ?? 'fade'}
      onOpenChange={({ open, reason }) => ctx.setOpen(open, reason)}
      onOpen={ctx.onOpen}
      onClose={ctx.onClose}
      onCancel={ctx.onCancel}
      backdropStyle={[backdrop(), props.backdropStyle ?? null]}
      style={[
        presented() ? dialogPage() : dialogCard(props.width ?? cardWidth),
        props.style ?? null,
      ]}
    >
      {props.scroll === false ? (
        <View style={{ flexGrow: 1, flexShrink: 1 }}>{body}</View>
      ) : (
        // A drag on the body puts the keyboard away (a form's fields come and go in a dialog; the
        // body is where a finger lands when the reader wants to see what is under it).
        <Scroll
          style={{ flexGrow: 1, flexShrink: 1 }}
          contentStyle={{ gap: 12 }}
          keyboardDismissMode="on-drag"
        >
          {body}
        </Scroll>
      )}
      {ctx.footer()}
    </BaseDialog>
  );
}

/** The card's title, a heading at level 2 unless the app says otherwise; a string child takes `dialogTitle`'s type, anything else is drawn as given. */
export function DialogTitle(props: DialogTextProps) {
  const [own, rest] = split(props, [
    'role',
    'accessibilityLevel',
    'children',
    'class',
    'classList',
    'style',
  ]);
  return (
    <AsText
      {...rest}
      role={own.role ?? 'header'}
      accessibilityLevel={own.accessibilityLevel ?? 2}
      class={props.class}
      classList={props.classList}
      style={[dialogTitle(), props.style ?? null]}
    >
      {props.children}
    </AsText>
  );
}

/** The text under the title; a string child takes `dialogText`'s type, anything else as given. */
export function DialogDescription(props: DialogTextProps) {
  const [, rest] = split(props, ['children', 'class', 'classList', 'style']);
  return (
    <AsText
      {...rest}
      class={props.class}
      classList={props.classList}
      style={[dialogText(), props.style ?? null]}
    >
      {props.children}
    </AsText>
  );
}

/**
 * The row of the card's actions, laid out as upstream's dialog demo (`el-dialog`) lays them:
 * 8 points apart, at the trailing edge with a pointer. On a touch screen the demo's buttons
 * share the width: give each `style={{ flex: 1 }}`.
 *
 * It registers with `DialogContent`, which draws it under the scrolling body, so the actions
 * stay where they are while the body scrolls. One that goes away — a footer shown while a form is
 * being filled, an `If` around it — takes its slot with it: the card draws no footer after it.
 */
export function DialogFooter(props: DialogFooterProps) {
  const ctx = useDialog();
  const [, rest] = split(props, ['children', 'class', 'classList', 'style']);
  cleanup(() => ctx.setFooter(null));
  ctx.setFooter(
    <View
      {...rest}
      class={props.class}
      classList={props.classList}
      style={[
        {
          flexDirection: 'row',
          gap: 8,
          paddingTop: 4,
          justifyContent: pointer ? 'flex-end' : undefined,
        },
        props.style ?? null,
      ]}
    >
      {props.children}
    </View>,
  );
  return null;
}

// Shared dialog primitives
// `image-viewer` wears `dialogPage`. `sheet` wears the title and the text.

/**
 * A dialog that is a page rather than a card in the middle of the window: it fills what the
 * `nsh/base` dialog gives it, over the page's fill, and takes the card's edge, radius, shadow,
 * padding, width and height cap off (it fills the window) — the content is laid out as a page.
 *
 * `DialogContent` wears it for a `presentation` the system presents itself (`fullScreen`,
 * `pageSheet`, `formSheet`), which draws the card there; pass it as `style` for a dialog of the
 * app's own that owns its whole surface on every platform — a lightbox, a full-screen editor.
 */
export function dialogPage(): ViewStyle {
  return {
    flex: 1,
    margin: 0,
    // Over a card's width and height cap, when this is passed as `style` to the card's dialog.
    width: '100%',
    maxWidth: '100%',
    maxHeight: '100%',
    borderWidth: 0,
    borderColor: 'transparent',
    borderRadius: 0,
    padding: 0,
    gap: 0,
    boxShadow: 'none',
    ...(terminal ? {} : { backgroundColor: colors.background }),
  };
}

// Private helpers

/** Whether the screen has a pointer: a dialog's footer sits at the trailing edge with one, and its
 * card is drawn across a narrower width than a touch screen's. */
const pointer = platform.desktop;

/** A card's width where the app gives none: 360 points with a pointer, 320 on a touch screen
 * (upstream's dialog demo, `el-dialog`; never wider than 90% of the window).
 * density: upstream's `el-dialog`, 360 with a pointer and 320 on touch; no theme step has either. */
const cardWidth = pointer ? 360 : 320;

/**
 * A dialog shown as a card in the middle of the window, over `backdrop()`:
 * the modal face (`finish.modal`: the card's colour, the border's edge and the
 * floating shadow of a menu), the theme's card radius, 20 points of
 * padding, its rows 12 apart. Given a `width`, it is `nsh/base`'s `Dialog`'s `style` itself:
 * centered, `width` across and never wider than 90% of the window; without
 * one, the look alone, for a view inside the dialog (one that springs in).
 * A terminal draws its edge alone.
 *
 * It is never taller than the window holds inside the safe areas, 24 points
 * clear of either edge (`DialogContent` scrolls its body under that cap): a
 * card that outgrows the window scrolls instead of running off it. While the
 * software keyboard is up the cap is what it leaves, whichever of the home
 * indicator and the keyboard is taller, so a dialog with a field keeps its
 * title and its footer in sight.
 */
function dialogCard(width?: number): ViewStyle {
  const modal = surface('modal').style;
  const glass: ViewStyle = {};
  if (modal.backdropFilter !== undefined)
    glass.backdropFilter = modal.backdropFilter;
  if (modal.glassEffect !== undefined) glass.glassEffect = modal.glassEffect;
  return {
    ...(width === undefined
      ? {}
      : { margin: 'auto', width, maxWidth: '90%', alignSelf: 'center' }),
    ...rounded(shape.modal),
    borderWidth: terminal
      ? stroke.hairline
      : surfaceBorderWidth(modal.borderColor as string | undefined),
    padding: 20,
    gap: 12,
    // Above the software keyboard, which the fields in a dialog's body raise: the cap is what the
    // keyboard leaves, read as a frame so it follows the height as it animates (a `calc()` of it
    // could not be combined with the safe areas in one value).
    maxHeight:
      windowSize().height -
      safeArea().top -
      Math.max(safeArea().bottom, keyboardFrame().height) -
      48,
    ...(terminal
      ? { borderColor: colors.border }
      : {
          backgroundColor: modal.backgroundColor,
          boxShadow: modal.boxShadow,
          borderColor: modal.borderColor,
          ...glass,
        }),
  };
}

type DialogContextValue = OpenState &
  Pick<DialogProps, 'onOpen' | 'onClose' | 'onCancel'> & {
    /** Where `DialogFooter` leaves its row: `DialogContent` draws it under the scrolling body. */
    footer: Signal<JSX.Element | null>;
    setFooter: (node: JSX.Element | null) => void;
  };

const DialogContext = context<DialogContextValue | null>(null);

function useDialog() {
  const ctx = DialogContext();
  if (!ctx) throw new Error('Dialog parts must be used within <Dialog>');
  return ctx;
}
