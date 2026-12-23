// A collapsible: `nsh/base`'s Collapsible in the shared disclosure look (`lib/disclosure`) — a
// trigger row and the panel it reveals.

import type { JSX, StyleProp, ViewStyle } from 'nsh';
import { context, split, View } from 'nsh';
import {
  Collapsible as BaseCollapsible,
  type CollapsibleProps as BaseCollapsibleProps,
} from 'nsh/base';

import {
  DisclosureChevron,
  type DisclosureOpenChangeReason,
  disclosurePanel,
  type DisclosurePanelOptions,
  disclosureTriggerLook,
} from '../../lib/ui/disclosure';
import { joinClass, stateProps } from '../../lib/ui/look';
import { type ListRowOptions, RowDivider, RowLabel } from '../../lib/ui/rows';
import {
  type ChangeDetails,
  createOpenState,
  createReactiveSlot,
  inputSource,
  type OpenState,
  type Slot,
} from '../../lib/ui/state';
import { motion } from '../../lib/ui/theme';
import { partTestID } from '../../lib/ui/utils';

/** Why a collapsible opened or closed (`onOpenChange`'s `details.reason`): `nsh/base`'s `OpenChangeReason`, under this part's name. */
export type CollapsibleOpenChangeReason = DisclosureOpenChangeReason;

/**
 * The root: it owns whether the panel is open, and the trigger slot. The same contract as
 * `DisclosureProps` (`lib/disclosure`), which a trace line shares; written out because the API
 * table is generated from this literal's members.
 */
export type CollapsibleProps = {
  /** Controlled; leave it out and the root keeps the state (`defaultOpen`). */
  open?: boolean | null;
  defaultOpen?: boolean;
  children?: JSX.Element;
  /** Told whenever it opens or closes, and why (`reason: "triggerPress"`). The row's press
   * commits here, so `cancel()` keeps the panel as it was. */
  onOpenChange?: (
    open: boolean,
    details: ChangeDetails<CollapsibleOpenChangeReason>,
  ) => void;
};

/** `nsh/base` Collapsible as content. `children` become the revealed panel. */
export type CollapsibleContentProps = Omit<
  BaseCollapsibleProps,
  'open' | 'content' | 'children'
> & {
  children?: JSX.Element;
  /** Padding around the revealed content: where it starts and ends, and the gap between its lines
   * (`disclosurePanel`). */
  panel?: DisclosurePanelOptions;
};

/** Toggles open: a disclosure row, not a `Button`. String children are the title. */
export type CollapsibleTriggerProps = {
  /** A string is the title's text; anything else is drawn as given, before the chevron. */
  children?: string | JSX.Element | (string | JSX.Element)[];
  /**
   * The chevron at its trailing edge: `along` (default) points along the row and turns down as it
   * opens, `down` points down and turns up like an accordion's, for a collapsible that reads as a
   * section of one.
   * @default "along"
   */
  chevron?: 'along' | 'down';
  /** The row takes no presses and dims; the content stays. */
  disabled?: boolean;
  /** Tailwind classes on the row, after the disclosure look. */
  class?: string | null;
  /** Tailwind classes toggled on the row. */
  classList?: Record<string, boolean | null | undefined>;
  /** Style over the row, after the look's. */
  style?: StyleProp<ViewStyle>;
  /** The row's hover fill, after the look's. */
  hoverStyle?: StyleProp<ViewStyle>;
  /** The row while pressed, after the look's. */
  activeStyle?: StyleProp<ViewStyle>;
  /** The row with the keyboard focus, after the look's. */
  focusVisibleStyle?: StyleProp<ViewStyle>;
  /** The row while disabled, after the look's. */
  disabledStyle?: StyleProp<ViewStyle>;
  /** What screen readers say for the row; a string title names it already. */
  accessibilityLabel?: string | null;
  /** Its test id, in the app's tests. */
  testID?: string;
  /** More room before the title (a child row under a section's title). */
  start?: number;
  /** The app's leading block before the title: its width plus the row's gap. */
  leadingWidth?: ListRowOptions['leadingWidth'];
};

/** Owns open state for `CollapsibleTrigger` and `CollapsibleContent`. */
export function Collapsible(props: CollapsibleProps) {
  const state = createOpenState<CollapsibleOpenChangeReason>({
    get open() {
      return props.open;
    },
    defaultOpen: props.defaultOpen,
    onOpenChange: props.onOpenChange,
  });
  // Followed by the content: a trigger written after it still lands in the row, not dropped.
  const trigger = createReactiveSlot<JSX.Element>();
  return (
    <CollapsibleContext.Provider value={{ ...state, trigger }}>
      {props.children}
    </CollapsibleContext.Provider>
  );
}

/** Registers the disclosure row; `CollapsibleContent` renders it as the base child. */
export function CollapsibleTrigger(props: CollapsibleTriggerProps) {
  const ctx = useCollapsible();
  const [, rest] = split(props, [
    'children',
    'chevron',
    'disabled',
    'class',
    'classList',
    'style',
    'hoverStyle',
    'activeStyle',
    'focusVisibleStyle',
    'disabledStyle',
    'accessibilityLabel',
    'start',
    'leadingWidth',
  ]);
  // The trigger is an element, as an app hands one to `nsh/base` (`trigger={<View …>}`, the shape
  // upstream's demos use): built once, here, and placed by the content without building it again
  // on every layout. Its children are read where they are drawn, below, so a child that reads a
  // signal stays live.
  const look = disclosureTriggerLook({
    start: props.start,
    leadingWidth: props.leadingWidth,
    disabled: () => Boolean(props.disabled),
    open: ctx.open,
  });
  ctx.trigger.set(
    <View
      {...look.row}
      {...rest}
      accessible
      role="button"
      accessibilityLabel={props.accessibilityLabel ?? undefined}
      {...stateProps(() => ({
        expanded: ctx.open(),
        disabled: Boolean(props.disabled),
      }))}
      class={joinClass(look.class, props.class)}
      classList={props.classList}
      disabled={Boolean(props.disabled)}
      onPress={() => {
        if (!props.disabled)
          ctx.setOpen(!ctx.open(), {
            reason: 'triggerPress',
            source: inputSource(),
          });
      }}
      style={[look.style, props.style ?? null]}
      hoverStyle={[look.hoverStyle ?? null, props.hoverStyle ?? null]}
      activeStyle={[look.activeStyle, props.activeStyle ?? null]}
      focusVisibleStyle={[
        look.focusVisibleStyle,
        props.focusVisibleStyle ?? null,
      ]}
      disabledStyle={props.disabledStyle ?? null}
    >
      <RowDivider row={look.row} testID={partTestID(props.testID, 'divider')} />
      <View style={{ flexDirection: 'row', alignItems: 'center', flexGrow: 1 }}>
        {(() => {
          // Read once, here where the row is drawn (`marker.tsx` reads in the same shape): a
          // string is the row's label, anything else presses where it lies.
          const kids = props.children;
          return typeof kids === 'string' ? (
            <RowLabel label={kids} />
          ) : (
            <View style={{ flexGrow: 1, flexShrink: 1 }}>{kids}</View>
          );
        })()}
        <DisclosureChevron
          accordion={props.chevron === 'down'}
          open={ctx.open()}
        />
      </View>
    </View>,
  );
  return null;
}

/** The collapsible region; the registered trigger is the base child. */
export function CollapsibleContent(props: CollapsibleContentProps) {
  const ctx = useCollapsible();
  const [, rest] = split(props, [
    'class',
    'classList',
    'style',
    'children',
    'reveal',
    'revealSpring',
    'panel',
  ]);
  const panel = props.panel;
  // motion: nsh/base reveals the panel's height on a spring; height is not a transform.
  return (
    <BaseCollapsible
      {...rest}
      open={ctx.open()}
      reveal={props.reveal ?? true}
      revealSpring={props.revealSpring ?? motion.revealSpring}
      class={props.class}
      classList={props.classList}
      style={[{ alignItems: 'stretch' }, props.style ?? null]}
      content={<View style={disclosurePanel(panel)}>{props.children}</View>}
    >
      {/* Read here, so a trigger written after this part still lands in the row. */}
      {ctx.trigger.get() ?? <View />}
    </BaseCollapsible>
  );
}

// Private helpers & looks

type CollapsibleContextValue = OpenState<CollapsibleOpenChangeReason> & {
  trigger: Slot<JSX.Element>;
};

const CollapsibleContext = context<CollapsibleContextValue | null>(null);

function useCollapsible() {
  const ctx = CollapsibleContext();
  if (!ctx)
    throw new Error('Collapsible parts must be used within <Collapsible>');
  return ctx;
}
