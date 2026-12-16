import type { JSX, ViewStyle } from 'nsh';
// between rows, whose hover fill bleeds past the content.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.
import {
  cleanup,
  computed,
  context,
  inputModality,
  signal,
  Text,
  View,
} from 'nsh';

// What a list's rows look like: a row that is a control, its label and detail, and the hairline
import { disabledStyle } from './feedback';
import { inkClass, lookClasses } from './look';
import { controlSize } from './sizes';
import {
  colors,
  feedback,
  font,
  rounded,
  shape,
  stroke,
  terminal,
  TERMINAL_COLUMN,
  TERMINAL_GAP,
} from './theme';
import { type Live, pointer, read } from './utils';

/** How far a row's hover fill reaches past its content on each side, and its
 * corners: none in the terminal, where a negative margin rounds away but
 * the padding stays a column, pushing the label in. */
const ROW_BLEED = terminal ? 0 : 8;

/** One row in a `RowGroup`: its look is its identity, and its `lit` is read reactively. */
interface RowRecord {
  readonly look: ListRowLook;
  readonly lit: () => boolean;
  /** Whether something is drawn under this row (an expanded panel, a collapsible's content). */
  readonly open: () => boolean;
}

/** A group of rows whose top dividers hide while either neighbour is lit. */
export interface RowGroupValue {
  /** The rows in mount order. */
  readonly rows: () => readonly RowRecord[];
  readonly register: (record: RowRecord) => void;
  readonly unregister: (record: RowRecord) => void;
  readonly find: (look: ListRowLook) => RowRecord | undefined;
}

const RowGroupContext = context<RowGroupValue | null>(null);

/** A group of list rows that share separator visibility. */
export function RowGroup(props: { children?: JSX.Element }) {
  const rows = signal<RowRecord[]>([]);
  const value: RowGroupValue = {
    rows,
    register(record) {
      rows.update((list) => [...list, record]);
    },
    unregister(record) {
      rows.update((list) => list.filter((item) => item !== record));
    },
    find(look) {
      return rows().find((item) => item.look === look);
    },
  };
  return (
    <RowGroupContext.Provider value={value}>
      {props.children}
    </RowGroupContext.Provider>
  );
}

/** The row group around the current component, or `null` outside one. */
export function useRowGroup(): RowGroupValue | null {
  return RowGroupContext();
}

/** Options of `listRow`. */
export interface ListRowOptions {
  /** The first row of its list: no `RowDivider` above it, so no room for one. */
  first?: boolean;
  /** More room before the content (a child row under a "Select all"). */
  start?: number;
  /** No hover; dimmed to 50% (`disabledStyle`). Pass the same value to the control's `disabled`. */
  disabled?: Live<boolean | undefined>;
  /** More style (`flexDirection: "row-reverse"` for a switch at the trailing edge, `alignItems`), over the row's. */
  style?: Live<ViewStyle | undefined>;
  /** An app-owned lit state (selected, active), read reactively. */
  lit?: Live<boolean | undefined>;
  /** Whether something is drawn under this row (an expanded panel), read reactively: its lit state
   * then hides its own divider only, not the divider of the row after the content. */
  open?: Live<boolean | undefined>;
}

/** The props `listRow` gives a pressable row: its fill, corner, ink and opacity in every state as
 * `class` (hover, pressed, disabled), so an app's `class` overrides them; the rest as style. */
export interface ListRowLook {
  readonly class: string;
  readonly style: ViewStyle;
  readonly hoverStyle: ViewStyle | undefined;
  readonly activeStyle: ViewStyle | undefined;
  readonly focusVisibleStyle: ViewStyle;
  readonly disabledStyle: ViewStyle | undefined;
  /** Report the row under the pointer to its `RowGroup`. */
  readonly onMouseEnter: () => void;
  /** Report the row leaving the pointer to its `RowGroup`. */
  readonly onMouseLeave: () => void;
  /** Report the row pressed to its `RowGroup`. */
  readonly onPressDown: () => void;
  /** Report the row released to its `RowGroup`. */
  readonly onPressUp: () => void;
  /** Report the row keyboard-focused to its `RowGroup` (a pointer's focus does not light it). */
  readonly onFocus: () => void;
  /** Report the row blurred to its `RowGroup`. */
  readonly onBlur: () => void;
}

/**
 * A row that is a control (a `Switch`, `Checkbox`, `RadioGroupItem` or an accordion's
 * trigger, its label included): spread it (`<Checkbox {...listRow()}>`).
 * At least `controlSize.row` high (the theme's tallest height: 32 with a pointer, 48 on a touch
 * screen in NSH Gallery),
 * its items on one line. Under the pointer the theme's `accent` fills it,
 * reaching `ROW_BLEED` (8) past the content on both sides with rounded
 * corners, so the content stays where the section's padding puts it: put
 * rows on a padded surface (`cardSurface({ padded: true })`). Pressed it
 * dims to 70%, natively; keyboard focus is `feedback.focusRing()`; disabled, 50% and
 * no hover. The hairline above a row that is not the first is a
 * `RowDivider` among its children; the point it takes stays in the padding,
 * so nothing moves.
 *
 * Its corner and its `accent` hover, pressed and disabled states are `class` (a `hover:`
 * `bg-…`), and the ink that hover names (`hover:text-accent-foreground`) is the row's own, so its
 * content takes it by inheritance and the app's `class` overrides both
 * (`<Checkbox {...listRow()} class="bg-destructive">`);
 * the row's layout, and the focus ring (an outline, which a class cannot say yet), are style.
 */
export function listRow(o?: ListRowOptions): ListRowLook {
  const group = useRowGroup();
  const hovered = signal(false);
  const pressed = signal(false);
  const focused = signal(false);
  const lit = computed(() => {
    if (read(o?.disabled)) return false;
    // Only focus the keyboard moved (what draws `focusVisibleStyle`) lights a row: a pointer press
    // focuses it too, and `inputModality` is what `focus-visible:` follows.
    const focusVisible = focused() && inputModality() !== 'pointer';
    return Boolean(read(o?.lit)) || hovered() || pressed() || focusVisible;
  });
  let record: RowRecord | undefined;
  const first = () =>
    group && record ? group.rows().indexOf(record) === 0 : Boolean(o?.first);
  const look: ListRowLook = {
    get class(): string {
      return [
        'text-foreground',
        lookClasses(listRowStyle(o, first())).class,
        read(o?.disabled)
          ? undefined
          : lookClasses(listRowHover(), 'hover').class,
        read(o?.disabled) ? undefined : listRowHoverInk(),
        lookClasses(listRowActive(), 'active').class,
        lookClasses(listRowDisabled(), 'disabled').class,
      ]
        .filter(Boolean)
        .join(' ');
    },
    get style(): ViewStyle {
      return lookClasses(listRowStyle(o, first())).rest ?? {};
    },
    get hoverStyle(): ViewStyle | undefined {
      return read(o?.disabled) ? undefined : lookClasses(listRowHover()).rest;
    },
    get activeStyle(): ViewStyle | undefined {
      return lookClasses(listRowActive()).rest;
    },
    get focusVisibleStyle(): ViewStyle {
      return feedback.focusRing();
    },
    get disabledStyle(): ViewStyle | undefined {
      return lookClasses(listRowDisabled()).rest;
    },
    onMouseEnter() {
      if (!read(o?.disabled)) hovered.set(true);
    },
    onMouseLeave() {
      hovered.set(false);
      pressed.set(false);
    },
    onPressDown() {
      if (!read(o?.disabled)) pressed.set(true);
    },
    onPressUp() {
      pressed.set(false);
    },
    onFocus() {
      if (!read(o?.disabled)) focused.set(true);
    },
    onBlur() {
      focused.set(false);
    },
  };
  if (group) {
    record = { look, lit, open: () => Boolean(read(o?.open)) };
    group.register(record);
    cleanup(() => {
      if (record) group.unregister(record);
    });
  }
  return look;
}

/** A row at rest, before its classes are split off. */
function listRowStyle(
  o: ListRowOptions | undefined,
  first: boolean,
): ViewStyle {
  return {
    minHeight: controlSize.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: controlSize.gap,
    paddingVertical: controlSize.padding,
    paddingTop: controlSize.padding + (first || terminal ? 0 : 1),
    marginHorizontal: -ROW_BLEED,
    paddingStart: ROW_BLEED + (o?.start ?? 0),
    paddingEnd: ROW_BLEED,
    ...rounded(shape.control),
    ...(read(o?.style) ?? {}),
  };
}

/** The fill under the pointer. */
function listRowHover(): ViewStyle {
  return { backgroundColor: colors.accent };
}

/**
 * The ink that fill names: the accent's own pair. On the row, not on its label, so every view the row
 * holds takes it by inheritance (`RowLabel` leaves its ink to the row it is in).
 */
function listRowHoverInk(): string {
  return 'hover:text-accent-foreground';
}

/** The face while pressed. */
function listRowActive(): ViewStyle {
  return { opacity: feedback.passive.pressedOpacity };
}

/** The face while disabled. */
function listRowDisabled(): ViewStyle {
  return disabledStyle();
}

/**
 * The hairline above a `listRow` that is not the first, among its children:
 * as long as the row's content, inset `ROW_BLEED` from the hover fill's
 * edge on both sides (none in the terminal, whose rows are one row each).
 */
export function dividerShown(
  index: number,
  lit: readonly boolean[],
  open: readonly boolean[] = [],
): boolean {
  if (index <= 0) return false;
  // A lit row above hides the line between them only when it is its neighbour: an open row has its
  // panel between them, so its lit state does not reach the next row's divider.
  return !lit[index] && (Boolean(open[index - 1]) || !lit[index - 1]);
}

/** The hairline above a `listRow`: hidden while the row or the row above it is lit. */
export function RowDivider(props: {
  show?: boolean;
  row?: ListRowLook;
  testID?: string;
}) {
  const group = useRowGroup();
  const record = props.row && group ? group.find(props.row) : undefined;
  const shown = () => {
    if (record && group) {
      const rows = group.rows();
      const index = rows.indexOf(record);
      return (
        index >= 0 &&
        dividerShown(
          index,
          rows.map((item) => item.lit()),
          rows.map((item) => item.open()),
        )
      );
    }
    return Boolean(props.show);
  };
  return (
    <If when={shown() && !terminal}>
      <View
        testID={props.testID}
        class={lookClasses({ backgroundColor: colors.line }).class}
        style={{
          pointerEvents: 'none',
          position: 'absolute',
          top: 0,
          left: ROW_BLEED,
          right: ROW_BLEED,
          height: stroke.hairline,
        }}
      />
    </If>
  );
}

/** The terminal's labels' column, so the details after them line up. */
const LABEL_WIDTH = 16 * TERMINAL_COLUMN;

/**
 * The least a label keeps, with a pointer, beside a wide control (a
 * combobox, a select), which gives way first in a narrow window. A touch
 * screen's controls take their content's width, so the label takes the rest.
 */
const LABEL_MIN = 96;

/** The least a terminal's detail keeps beside its label: narrower, it wraps under it. */
const DETAIL_WIDTH = 24 * TERMINAL_COLUMN;

/**
 * A row's label and a quieter line under it (after it in the terminal):
 * `controlSize.label`, regular weight, the detail 12 points with a
 * pointer, 13 on a touch screen, muted, wrapping rather than cut short
 * beside a control. Its ink is the row's, inherited: a row states it (`listRow`'s
 * `text-foreground`, and the accent pair under the pointer), so the label follows the fill it lies on.
 */
export function RowLabel(props: { label: string; detail?: string }) {
  return (
    // A terminal's gap is in the label's column: a row's gaps give first
    // when its detail wraps, which would move the details off their column.
    <View
      style={
        terminal
          ? { flex: 1, flexDirection: 'row', flexWrap: 'wrap' }
          : { flex: 1, minWidth: pointer ? LABEL_MIN : undefined, gap: 2 }
      }
    >
      <Text
        style={{
          minWidth: terminal ? LABEL_WIDTH + TERMINAL_GAP : undefined,
          // The gap is the label's own end padding, so a label longer than its column still keeps
          // it before the detail.
          paddingEnd: terminal ? TERMINAL_GAP : undefined,
          flexShrink: 0,
          fontSize: controlSize.label,
          fontWeight: font.weight('body'),
        }}
      >
        {props.label}
      </Text>
      <If when={props.detail}>
        {/* It wraps rather than lose its end to `…`. Beside the label in a terminal:
            with less than DETAIL_WIDTH beside it, it goes under the label, as elsewhere. */}
        <Text
          class={inkClass(colors.mutedForeground)}
          style={{
            flexShrink: 1,
            ...(terminal ? { flexGrow: 1, flexBasis: DETAIL_WIDTH } : {}),
            fontSize: controlSize.detail,
          }}
        >
          {props.detail}
        </Text>
      </If>
    </View>
  );
}
