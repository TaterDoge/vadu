// An accordion: the parts. The disclosure row and panel it shares with a collapsible live in
// `lib/disclosure`.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { JSX } from 'nsh';
import { context, split, View } from 'nsh';
import {
  Accordion as BaseAccordion,
  AccordionHeader as BaseAccordionHeader,
  type AccordionHeaderProps as BaseAccordionHeaderProps,
  AccordionItem as BaseAccordionItem,
  type AccordionItemProps as BaseAccordionItemProps,
  AccordionPanel as BaseAccordionPanel,
  type AccordionPanelProps as BaseAccordionPanelProps,
  type AccordionProps as BaseAccordionProps,
  AccordionTrigger as BaseAccordionTrigger,
  type AccordionTriggerProps as BaseAccordionTriggerProps,
} from 'nsh/base';

import {
  DisclosureChevron,
  disclosurePanel,
  disclosureTriggerLook,
} from '../../lib/ui/disclosure';
import { joinClass } from '../../lib/ui/look';
import {
  type ListRowOptions,
  RowDivider,
  RowGroup,
  RowLabel,
} from '../../lib/ui/rows';
import { controlSize } from '../../lib/ui/sizes';
import {
  type ChangeDetails,
  createControllable,
  inputSource,
} from '../../lib/ui/state';
import { motion } from '../../lib/ui/theme';
import { partTestID } from '../../lib/ui/utils';

/** Why an accordion's open items changed: a trigger was pressed or activated by a key. */
export type AccordionChangeReason = 'triggerPress';

/** `nsh/base`'s Accordion, with its own value while the app leaves `value` out. */
export type AccordionProps = Omit<BaseAccordionProps, 'onChange'> & {
  /** The open items' `value`s at first, while the app leaves `value` out. */
  defaultValue?: string[];
  /** The open items' `value`s changed: the values now, and `details` (`reason: "triggerPress"` for
   * a trigger press or key activation). `nsh/base` has already committed it, so `cancel()` does
   * nothing. */
  onValueChange?: (
    value: string[],
    details: ChangeDetails<AccordionChangeReason>,
  ) => void;
};

/** One section. */
export type AccordionItemProps = BaseAccordionItemProps;

/** The heading around `AccordionTrigger`. */
export type AccordionHeaderProps = BaseAccordionHeaderProps;

/**
 * Expands the item. String children are the title; a trailing chevron is always drawn, and
 * children of the app's own (an icon, a title and a summary, a badge) sit before it in one row.
 * Row options (`start`) feed the disclosure row.
 */
export type AccordionTriggerProps = Omit<
  BaseAccordionTriggerProps,
  'children'
> & {
  /**
   * The row, in order, before the chevron: a string is the title's text (a `RowLabel`, taking the
   * room left), anything else is drawn as given. More than one child is laid out beside it — a
   * leading icon, the title and a badge share the row.
   */
  children?: string | JSX.Element | (string | JSX.Element)[];
  /** More room before the title (a child row under a section's title). */
  start?: number;
  /** The app's leading block before the title: its width plus the row's gap. */
  leading?: ListRowOptions['leading'];
};

/**
 * The open section. `reveal` defaults on; panel padding is on an inner view.
 */
export type AccordionPanelProps = BaseAccordionPanelProps & {
  /** Lines up with content past a leading icon in the trigger. */
  start?: number;
  /** Room after the content (`disclosurePanel`'s `end`). */
  end?: number;
};

/** The stack of items. */
export function Accordion(props: AccordionProps) {
  const [, rest] = split(props, ['defaultValue', 'onValueChange']);
  // The app's value while it gives one; the accordion's own otherwise, changed by a trigger's press.
  const state = createControllable<string[], AccordionChangeReason>({
    get value() {
      return props.value;
    },
    defaultValue: props.defaultValue ?? [],
    onValueChange: (value, details) => props.onValueChange?.(value, details),
  });
  return (
    <AccordionValueContext.Provider value={{ value: state.value }}>
      <RowGroup>
        <BaseAccordion
          {...rest}
          value={state.value()}
          onChange={(event) =>
            state.setValue(event.value, {
              reason: 'triggerPress',
              source: inputSource(),
            })
          }
        />
      </RowGroup>
    </AccordionValueContext.Provider>
  );
}

/** One section. */
export function AccordionItem(props: AccordionItemProps) {
  const [, rest] = split(props, ['style', 'children']);
  return (
    <AccordionItemValueContext.Provider value={props.value}>
      <BaseAccordionItem
        {...rest}
        style={[{ alignSelf: 'stretch' }, props.style ?? null]}
      >
        {props.children}
      </BaseAccordionItem>
    </AccordionItemValueContext.Provider>
  );
}

/** The heading around the trigger. */
export function AccordionHeader(props: AccordionHeaderProps) {
  return <BaseAccordionHeader {...props} />;
}

/** Title row with a chevron that turns as the item opens. */
export function AccordionTrigger(props: AccordionTriggerProps) {
  const [, rest] = split(props, [
    'children',
    'start',
    'leading',
    'class',
    'classList',
    'style',
    'hoverStyle',
    'activeStyle',
    'focusVisibleStyle',
    'disabledStyle',
  ]);
  const accordion = AccordionValueContext();
  const itemValue = AccordionItemValueContext();
  const look = disclosureTriggerLook({
    start: props.start,
    leading: props.leading,
    open: () =>
      accordion && itemValue != null
        ? accordion.value().includes(itemValue)
        : false,
  });
  // children-lint: a string label and its kind; each part is re-read when it changes.
  const readKids = () => props.children;
  const row = () => {
    const kids = readKids();
    const parts = Array.isArray(kids) ? kids : [kids];
    return (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          flexGrow: 1,
          gap: controlSize.gap,
        }}
      >
        <Each of={parts} key="index">
          {(part) => {
            const child = part();
            return typeof child === 'string' ? (
              <RowLabel label={child} />
            ) : (
              <If when={child != null}>{child}</If>
            );
          }}
        </Each>
        <DisclosureChevron accordion />
      </View>
    );
  };
  // The look's states are read here, where the row is drawn, not gathered in the body: its row
  // height is the theme's (`listRow`), so the row follows a theme chosen after it was mounted.
  //
  // A disabled item's trigger stays `nsh/base`'s own: it is the item's button, says whether the item
  // is expanded, and is disabled (and dimmed) while the item or the accordion is.
  return (
    <BaseAccordionTrigger
      {...look.row}
      {...rest}
      class={joinClass(look.class, props.class)}
      classList={props.classList}
      style={[look.style, props.style ?? null]}
      hoverStyle={[look.hoverStyle ?? null, props.hoverStyle ?? null]}
      activeStyle={[look.activeStyle ?? null, props.activeStyle ?? null]}
      focusVisibleStyle={[
        look.focusVisibleStyle,
        props.focusVisibleStyle ?? null,
      ]}
      disabledStyle={props.disabledStyle ?? null}
    >
      <RowDivider row={look.row} testID={partTestID(props.testID, 'divider')} />
      {row()}
    </BaseAccordionTrigger>
  );
}

/** Revealed content with `disclosurePanel` padding inside. */
export function AccordionPanel(props: AccordionPanelProps) {
  const [, rest] = split(props, [
    'style',
    'children',
    'reveal',
    'revealSpring',
    'start',
    'end',
  ]);
  // motion: nsh/base reveals the panel's height on a spring; height is not a transform.
  return (
    <BaseAccordionPanel
      {...rest}
      reveal={props.reveal ?? true}
      revealSpring={props.revealSpring ?? motion.revealSpring}
      style={props.style}
    >
      <View style={disclosurePanel({ start: props.start, end: props.end })}>
        {props.children}
      </View>
    </BaseAccordionPanel>
  );
}

// Private

/** The accordion's open values, read by its triggers (their rows are open while listed). */
const AccordionValueContext = context<{
  value: () => readonly string[];
} | null>(null);

/** The item's value in its accordion, read by its trigger. */
const AccordionItemValueContext = context<string | null>(null);
