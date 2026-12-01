// A popover: the parts first. `popoverLook` is shared (a popover that opens on hover, and a
// color picker, wear it).
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { JSX, StyleProp, TextStyle, ViewStyle } from 'nsh';
import { context, platform, split, View } from 'nsh';
import {
  HoverCard as BaseHoverCard,
  type OpenChangeReason,
  Popover as BasePopover,
  type PopoverProps as BasePopoverProps,
} from 'nsh/base';

import { PopIn, popupSurface } from '../../lib/ui/popup';
import {
  createOpenState,
  createSlot,
  type OpenState,
  type Slot,
} from '../../lib/ui/state';
import { AsText, joinClass } from '../../lib/ui/utils';
import { Button, type ButtonVariant } from './button';

/** Options of `popoverLook`. */
export interface PopoverLookOptions {
  /** Its width; unset, as wide as its content. */
  width?: number;
  /** A small note (a line or two): 12 points of padding, its rows 4 apart. */
  compact?: boolean;
}

/** Why a popover closed (`onOpenChange`'s `reason`): `nsh/base`'s `OpenChangeReason`, under this part's name. */
export type PopoverOpenChangeReason = OpenChangeReason;

/** The root: it owns whether the popover is open, and the trigger slot. */
export type PopoverProps = {
  /** Controlled; leave it out and the root keeps the state (`defaultOpen`). */
  open?: boolean | null;
  defaultOpen?: boolean;
  children?: JSX.Element;
  onOpenChange?: (event: {
    open: boolean;
    reason: PopoverOpenChangeReason;
  }) => void;
  /**
   * The pointer resting on the trigger (or keyboard focus staying on it) opens the popover, and
   * moving away closes it; on a touch screen a press opens it.
   *
   * @default false
   */
  openOnHover?: boolean;
  /**
   * Milliseconds the pointer rests on the trigger before the popover opens (default 600).
   * `Infinity`: never by itself, only when the app opens it (or a press on a touch screen).
   *
   * @default 600
   */
  openDelay?: number;
  /**
   * Milliseconds the pointer is away from both the trigger and the popover before it closes
   * (default 300): time to move from one to the other. `Infinity`: only Escape, a press outside
   * or the app closes it.
   *
   * @default 300
   */
  closeDelay?: number;
  onOpen?: () => void;
  onClose?: () => void;
  onCancel?: () => void;
};

/**
 * The panel. Every prop of `nsh/base`'s Popover passes through but the ones the root owns;
 * `popoverLook` is the surface of the `PopIn` it comes in with, and `class` and `style` go
 * over it (shadcn's `className` on the content). `testID` names that painted surface. Defaults:
 * placement `bottom`. `closeOnEscape`,
 * `closeOnPressOutside` and `onCancel` are press-mode props: in `openOnHover` mode they are not
 * passed to the base control.
 */
export type PopoverContentProps = Omit<
  BasePopoverProps,
  | 'trigger'
  | 'open'
  | 'defaultOpen'
  | 'onOpenChange'
  | 'onOpen'
  | 'onClose'
  | 'onCancel'
  | 'children'
> & {
  /** A line or two: 12 points of padding and 4 between rows. */
  compact?: boolean;
  /** The panel's width; unset, as wide as its content. */
  width?: number;
  /** Classes of the panel's surface, over `popoverLook`. */
  class?: string;
  /** Tailwind classes toggled on the panel's surface. */
  classList?: Record<string, boolean | null | undefined>;
  /** The panel's surface, over `popoverLook` (`{ padding: 0 }` for content that brings its own). */
  style?: StyleProp<ViewStyle>;
  children?: JSX.Element;
};

/**
 * What opens the popover: a string is a `Button`'s label; any other single element is the
 * trigger itself (its press, focus, hover and open state land on it, no view in between).
 */
export type PopoverTriggerProps = {
  children?: string | JSX.Element;
  /** The button's variant, for a string child (default `secondary`).
   * @default "secondary"
   */
  variant?: ButtonVariant;
  /** No press, for a string child; an element carries its own `disabled`. */
  disabled?: boolean;
  /** The string child's button style. */
  style?: StyleProp<ViewStyle>;
};

/** The header block of a panel (not an `nsh/base` part): the app's layout and type. */
export type PopoverHeaderProps = {
  children?: JSX.Element;
  /** Tailwind classes on the block. */
  class?: string | null;
  /** Tailwind classes toggled on the block. */
  classList?: Record<string, boolean | null | undefined>;
  style?: StyleProp<ViewStyle>;
};

/** A panel's title: a string is text, anything else is drawn as given. */
export type PopoverTitleProps = {
  children?: string | JSX.Element;
  /** Tailwind classes on the text a string child draws. */
  class?: string | null;
  /** Tailwind classes toggled on that text. */
  classList?: Record<string, boolean | null | undefined>;
  style?: StyleProp<TextStyle>;
};

/** A panel's quieter text under the title: as `PopoverTitle`. */
export type PopoverDescriptionProps = PopoverTitleProps;

/** The root of a popover's parts. */
export function Popover(props: PopoverProps) {
  const state = createOpenState<OpenChangeReason>(props);
  const trigger = createSlot<JSX.Element>();
  // The trigger registers whether it is disabled; the content reads it when it would open.
  const disabledTrigger = { read: () => false };
  return (
    <PopoverContext.Provider
      value={{
        ...state,
        trigger,
        disabled: () => disabledTrigger.read(),
        setDisabled: (read) => {
          disabledTrigger.read = read;
        },
        // Read when the content is placed: a mode or a delay the app changes follows without a
        // new root.
        openOnHover: () => Boolean(props.openOnHover),
        openDelay: () => props.openDelay,
        closeDelay: () => props.closeDelay,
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
    </PopoverContext.Provider>
  );
}

/** Opens the popover: a `Button` for a string, the element itself for anything else. */
export function PopoverTrigger(props: PopoverTriggerProps) {
  const ctx = usePopover();
  ctx.setDisabled(() => Boolean(props.disabled));
  // The trigger is an element, as an app hands one to `nsh/base` (`trigger={<View …>}`, the shape
  // upstream's demos use): built once, here, and placed by the popover without building it again
  // on every layout. A single element is the trigger itself — `nsh/base` hands its press, focus
  // and open state to that element, and its own look, test id and name stay — so no view goes
  // between them. The kind is read once, here: a string child is read where it is drawn (the
  // `Button`'s own read, through the spread's getter, so a child that reads a signal stays live).
  const kids = props.children;
  ctx.trigger.set(
    typeof kids === 'string' ? (
      <Button
        {...props}
        variant={props.variant ?? 'secondary'}
        expanded={ctx.open}
      />
    ) : (
      (kids ?? <View />)
    ),
  );
  return null;
}

/** The panel, over the popup surface of `popoverLook`. */
export function PopoverContent(props: PopoverContentProps) {
  const ctx = usePopover();
  const [, rest] = split(props, [
    'children',
    'compact',
    'width',
    'class',
    'classList',
    'style',
    'placement',
    'align',
    'offset',
    'margin',
    'closeOnEscape',
    'closeOnPressOutside',
    'testID',
  ]);
  const placement = () => props.placement ?? 'bottom';
  const panel = () => (
    <PopIn
      side={placement()}
      testID={props.testID}
      class={joinClass(undefined, props.class)}
      classList={props.classList}
      style={[
        popoverLook({ compact: props.compact, width: props.width }),
        props.style ?? null,
      ]}
    >
      {/* children-lint: the panel's contents, built when it opens, not before. */}
      {props.children}
    </PopIn>
  );
  // One panel builder, two bases: the pointer opens the hover one, a press opens the other.
  return (
    <If
      when={ctx.openOnHover()}
      else={
        <BasePopover
          {...rest}
          open={ctx.disabled() ? false : ctx.open()}
          trigger={ctx.trigger.get() ?? <View />}
          placement={placement()}
          align={props.align}
          offset={props.offset}
          margin={props.margin}
          closeOnEscape={props.closeOnEscape}
          closeOnPressOutside={props.closeOnPressOutside}
          onOpenChange={({ open, reason }) => {
            if (ctx.disabled()) return;
            ctx.setOpen(open, reason);
          }}
          onOpen={ctx.onOpen}
          onClose={ctx.onClose}
          onCancel={ctx.onCancel}
        >
          {panel}
        </BasePopover>
      }
    >
      <BaseHoverCard
        {...rest}
        open={ctx.disabled() ? false : ctx.open()}
        trigger={ctx.trigger.get() ?? <View />}
        placement={placement()}
        openDelay={ctx.openDelay()}
        closeDelay={ctx.closeDelay()}
        align={props.align}
        offset={props.offset}
        margin={props.margin}
        onOpenChange={({ open, reason }) => {
          if (ctx.disabled()) return;
          ctx.setOpen(open, reason);
        }}
        onOpen={ctx.onOpen}
        onClose={ctx.onClose}
      >
        {panel}
      </BaseHoverCard>
    </If>
  );
}

/** The block around a panel's title and its description. */
export function PopoverHeader(props: PopoverHeaderProps) {
  return (
    <View
      class={joinClass(undefined, props.class)}
      classList={props.classList}
      style={props.style}
    >
      {props.children}
    </View>
  );
}

/** A panel's title; a string child is `Text` (give it the app's type with `style`). */
export function PopoverTitle(props: PopoverTitleProps) {
  return (
    <AsText
      class={joinClass(undefined, props.class)}
      classList={props.classList}
      style={props.style}
    >
      {props.children}
    </AsText>
  );
}

/** A panel's text under the title; as `PopoverTitle`. */
export function PopoverDescription(props: PopoverDescriptionProps) {
  return (
    <AsText
      class={joinClass(undefined, props.class)}
      classList={props.classList}
      style={props.style}
    >
      {props.children}
    </AsText>
  );
}

// Shared popover primitives

/**
 * A popover's surface (the `style` of the `PopIn` it comes in with, in press and hover modes,
 * and in a color picker): the popup surface every menu shares (`popupSurface`:
 * `surface("overlay")`'s fill, edge and soft shadow, 10-point corners), 14 points
 * of padding with a pointer and 16 on a touch screen, its rows 12 apart.
 */
export function popoverLook(o?: PopoverLookOptions): ViewStyle {
  const room: ViewStyle = o?.compact
    ? { padding: 12, gap: 4 }
    : { padding: pointer ? 14 : 16, gap: 12 };
  return { ...popupSurface(), ...room, width: o?.width };
}

// Private helpers

const pointer = platform.desktop;

type PopoverContextValue = OpenState & {
  trigger: Slot<JSX.Element>;
  /** The trigger is disabled: the popover stays closed. Reads the trigger's latest value. */
  disabled: () => boolean;
  setDisabled: (read: () => boolean) => void;
  /** Whether the pointer opens it, and how long it rests before and after. */
  openOnHover: () => boolean;
  openDelay: () => number | undefined;
  closeDelay: () => number | undefined;
  onOpen?: () => void;
  onClose?: () => void;
  onCancel?: () => void;
};

const PopoverContext = context<PopoverContextValue | null>(null);

function usePopover() {
  const ctx = PopoverContext();
  if (!ctx) throw new Error('Popover parts must be used within <Popover>');
  return ctx;
}
