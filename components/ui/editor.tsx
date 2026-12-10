// Editor: the `Editor` on the field's well, and the `EditorFindBar` that finds in it.

import type { InputRef, StyleProp, ViewStyle } from 'nsh';
import { cleanup, signal, split, Text, View } from 'nsh';
import {
  Editor as BaseEditor,
  type EditorClasses,
  type EditorProps as BaseEditorProps,
  type EditorRef,
  type EditorSearch,
  type EditorSearchResult,
} from 'nsh/base';
import { t } from 'nsh/i18n';

import {
  fieldCorners,
  fieldEdgeWidths,
  fieldRestEdge,
} from '../../lib/ui/field-edge';
import {
  ArrowDown,
  ArrowUp,
  Icon,
  Replace,
  ReplaceAll,
  X,
} from '../../lib/ui/icons';
import { popupSurface } from '../../lib/ui/popup';
import { baseChange, type ChangeDetails } from '../../lib/ui/state';
import { BackdropLayer } from '../../lib/ui/surface';
import { control, font, surface, surfaceShadow } from '../../lib/ui/theme';
import { joinClass, lookClasses, mergeClasses } from '../../lib/ui/utils';
import { buttonGlyph } from './button';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from './input-group';
import { Toggle } from './toggle';
import { tooltipBubble } from './tooltip';

/**
 * Every prop of `nsh/base` Editor: the text model, the highlighting, the editing keys, folding,
 * search and diagnostics stay in base.
 */
export type EditorProps = Omit<BaseEditorProps, 'onChange'> & {
  /** The text changed: the text now, and `details` (`reason: "none"`: `nsh/base` carries no reason
   * for an edit; a keystroke is the one move nothing else explains). */
  onValueChange?: (value: string, details: ChangeDetails) => void;
};

/**
 * A find bar's props: the editor it finds in, the search it edits, what the editor found, and what
 * the bar's close button does. The app shows the bar while the keys in it are the ones it wants
 * (a `View` around it, or an `Overlay` anchored to the editor), so nothing here says whether it is
 * open.
 */
export type EditorFindBarProps = {
  /** The editor to find in: the `ref` a `Editor` hands the app. */
  editor?: EditorRef | null;
  /**
   * What to find — the same search the app hands the editor's `search`, so the bar writes the
   * query and the three modes the editor matches by; the empty search while nothing is found.
   */
  search?: EditorSearch | null;
  /**
   * A change to the search (a typed query, a mode switched): set it back on the editor's `search`.
   * Every other field of `search` (the scope of an editor's find in selection) goes back as it
   * came.
   */
  onSearchChange?: (search: EditorSearch) => void;
  /** What the editor found (its `onSearchChange`), for the count: how many matches, and which one. */
  result?: EditorSearchResult | null;
  /** The close button was pressed: hide the bar (the app's `keymap` closes it on Escape too). */
  onClose?: () => void;
  /** The bar's own classes, after `popupSurface`'s. */
  class?: string;
  /** Tailwind classes toggled on the bar. They pass through with the other view props. */
  classList?: Record<string, boolean | null | undefined>;
  /** Over the bar's look: its width, and where it sits. */
  style?: StyleProp<ViewStyle>;
};

/**
 * The session an app drives the editor with, from `nsh/base`, so `@/components/ui/editor` is the
 * only import.
 */
export type {
  EditorBounds,
  EditorClasses,
  EditorCodeActionRequest,
  EditorCommand,
  EditorCompletionAcceptEvent,
  EditorCompletionItem,
  EditorCompletionKind,
  EditorCompletionRequest,
  EditorCompletionTrigger,
  EditorContextMenuEvent,
  EditorDecoration,
  EditorDefinitionRequest,
  EditorDefinitionTrigger,
  EditorDiagnostic,
  EditorDiagnosticCodeDescription,
  EditorDiagnosticRelatedInformation,
  EditorDiagnosticSeverity,
  EditorDiagnosticTag,
  EditorEdit,
  EditorFoldRange,
  EditorGutterMark,
  EditorGutterPlacement,
  EditorHoverEvent,
  EditorInlineCompletionRequest,
  EditorLocation,
  EditorOverviewRulerLane,
  EditorOverviewRulerMark,
  EditorPosition,
  EditorRange,
  EditorRect,
  EditorRef,
  EditorReplaceAll,
  EditorSearch,
  EditorSearchResult,
  EditorSelection,
  EditorStyles,
  EditorTextPressEvent,
  EditorToken,
} from 'nsh/base';

/**
 * An editor on the field's well. Pass `language` for the highlighting and the editing rules
 * (`"typescript"`, `"json"`, `"css"`, or an extension or file name), `value` and `onChange` to
 * control the text, `diagnostics` to mark problems; `classes` and `styles` paint its parts over
 * the shell's classes, and `style` goes over the field's well. It fills the box the app gives
 * it and scrolls its rows inside.
 */
export function Editor(props: EditorProps) {
  const [, rest] = split(props, [
    'class',
    'classList',
    'style',
    'classes',
    'styles',
    'onValueChange',
  ]);
  const frame = () => editorFrame();
  return (
    <BaseEditor
      {...rest}
      onChange={(event) => props.onValueChange?.(event.value, baseChange())}
      class={joinClass(frame().class, props.class)}
      classList={props.classList}
      style={[frame().style, props.style ?? null]}
      classes={mergeClasses(editorClasses, props.classes)}
      styles={props.styles}
    />
  );
}

/**
 * The find bar of an editor: the query with its count, its three matching modes and the two
 * buttons that step through the matches, and a line that replaces: a replacement, one match, or
 * all of them, its count shown in the place of the search's for a moment. Escape, and the keys
 * that open the bar, are the app's `keymap`; Return in the query finds the next match.
 */
export function EditorFindBar(props: EditorFindBarProps) {
  const [, rest] = split(props, [
    'class',
    'classList',
    'style',
    'editor',
    'search',
    'onSearchChange',
    'result',
    'onClose',
  ]);
  const replacement = signal('');
  const replaced = signal<number | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  cleanup(() => clearTimeout(timer));
  // The search as it is now: the app's, or the empty one while nothing is searched for.
  const search = () => props.search ?? { query: '' };
  const set = (change: Partial<EditorSearch>) =>
    props.onSearchChange?.({ ...search(), ...change });
  const replace = () => props.editor?.replace(replacement());
  const replaceAll = () => {
    void props.editor?.replaceAll(replacement()).then(({ count }) => {
      replaced.set(count);
      clearTimeout(timer);
      timer = setTimeout(() => replaced.set(null), REPLACED_FOR);
    });
  };
  const count = () => {
    const replaces = replaced();
    return replaces === null
      ? matchLabel(search(), props.result)
      : t('ui.editor.replaced', { count: replaces });
  };
  const glyph = buttonGlyph('ghost', { size: 'sm' });
  return (
    <View
      ios={surface('overlay').platformProps.ios}
      macos={surface('overlay').platformProps.macos}
      windows={surface('overlay').platformProps.windows}
      android={surface('overlay').platformProps.android}
      {...rest}
      class={props.class}
      classList={props.classList}
      style={[{ ...popupSurface(), gap: 4 }, props.style ?? null]}
    >
      <BackdropLayer
        look={() => surface('overlay')}
        corner={() => popupSurface()}
      />
      <InputGroup invalid={!!props.result?.error}>
        <InputGroupInput
          ref={(node: InputRef) => {
            node.focus();
            // The query comes selected, as a find box opens: a key replaces what it holds.
            if (search().query) node.setSelection(0, search().query.length);
          }}
          value={search().query}
          onChange={({ value }) => set({ query: value })}
          onSubmit={() => props.editor?.run('findNext')}
          submitBehavior="submit"
          placeholder={t('ui.editor.find')}
          accessibilityLabel={t('ui.editor.find')}
          // A find box is a search: the keyboard says Search, and a query is not a sentence.
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <InputGroupAddon align="inline-end">
          <Text
            class="text-muted-foreground"
            style={{
              numberOfLines: 1,
              paddingHorizontal: 4,
              fontFamily: font.mono,
              fontSize: 11,
              fontVariant: ['tabular-nums'],
            }}
          >
            {count()}
          </Text>
          <Toggle
            pressed={!!search().caseSensitive}
            onPressedChange={() =>
              set({ caseSensitive: !search().caseSensitive })
            }
            text
            size="sm"
            accessibilityLabel={t('ui.editor.matchCase')}
            tooltip={tooltipBubble(t('ui.editor.matchCase'))}
          >
            Aa
          </Toggle>
          <Toggle
            pressed={!!search().wholeWord}
            onPressedChange={() => set({ wholeWord: !search().wholeWord })}
            text
            size="sm"
            accessibilityLabel={t('ui.editor.wholeWord')}
            tooltip={tooltipBubble(t('ui.editor.wholeWord'))}
          >
            W
          </Toggle>
          <Toggle
            pressed={!!search().regex}
            onPressedChange={() => set({ regex: !search().regex })}
            text
            size="sm"
            accessibilityLabel={t('ui.editor.regex')}
            tooltip={tooltipBubble(t('ui.editor.regex'))}
          >
            .*
          </Toggle>
          <InputGroupButton
            size="icon-xs"
            accessibilityLabel={t('ui.editor.previous')}
            onPress={() => props.editor?.run('findPrevious')}
          >
            <Icon icon={ArrowUp} {...glyph} />
          </InputGroupButton>
          <InputGroupButton
            size="icon-xs"
            accessibilityLabel={t('ui.editor.next')}
            onPress={() => props.editor?.run('findNext')}
          >
            <Icon icon={ArrowDown} {...glyph} />
          </InputGroupButton>
          <InputGroupButton
            size="icon-xs"
            accessibilityLabel={t('ui.editor.close')}
            onPress={() => props.onClose?.()}
          >
            <Icon icon={X} {...glyph} />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <InputGroup>
        <InputGroupInput
          value={replacement()}
          onChange={({ value }) => replacement.set(value)}
          onSubmit={replace}
          submitBehavior="submit"
          placeholder={t('ui.editor.replace')}
          accessibilityLabel={t('ui.editor.replace')}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            accessibilityLabel={t('ui.editor.replaceThis')}
            tooltip={tooltipBubble(t('ui.editor.replaceThis'))}
            onPress={replace}
          >
            <Icon icon={Replace} {...glyph} />
          </InputGroupButton>
          <InputGroupButton
            size="icon-xs"
            accessibilityLabel={t('ui.editor.replaceAll')}
            tooltip={tooltipBubble(t('ui.editor.replaceAll'))}
            onPress={replaceAll}
          >
            <Icon icon={ReplaceAll} {...glyph} />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </View>
  );
}

// Private helpers & looks

/** How long the bar says what Replace all replaced, in milliseconds. */
const REPLACED_FOR = 2000;

/**
 * What the bar says about the search: which match of how many the selection is on, that there are
 * none, or that the query is not a regular expression; nothing while the query is empty.
 */
function matchLabel(
  search: EditorSearch,
  result: EditorSearchResult | null | undefined,
): string {
  if (!search.query) return '';
  if (result?.error) return t('ui.editor.invalidPattern');
  const count = result?.count ?? 0;
  if (count === 0) return t('ui.noResults');
  const current = result?.current;
  return current === undefined || current === null
    ? t('ui.editor.matches', { count })
    : t('ui.editor.position', { current: current + 1, total: count });
}

/**
 * An editor's parts, as classes: line numbers and fold markers muted, the lines with a caret
 * and their numbers in the text color, the caret's line a faint `muted` band behind the text,
 * selected text a tint of the brand, the carets and the indent guides in the text and border
 * colors, the placeholder muted, search matches in the warning tone (the one on the selection
 * stronger), and diagnostics underlined in the theme's semantic colors — `destructive` for an
 * error, `warn` for a warning, `info` for information, `muted-foreground` for a hint.
 */
const editorClasses: EditorClasses = {
  gutter: 'bg-muted/40',
  lineNumber: 'text-muted-foreground',
  activeLineNumber: 'text-foreground',
  foldMarker: 'text-muted-foreground',
  activeLine: 'bg-muted/50',
  selection: 'bg-brand/25',
  caret: 'bg-foreground',
  composition: 'text-foreground',
  searchMatch: 'bg-warning/25',
  currentSearchMatch: 'bg-warning/40',
  matchingBracket: 'border-border',
  indentGuide: 'bg-line',
  placeholder: 'text-muted-foreground',
  diagnosticError: 'text-destructive',
  diagnosticWarning: 'text-warning',
  diagnosticInfo: 'text-info',
  diagnosticHint: 'text-muted-foreground',
  unnecessaryText: 'text-muted-foreground',
  deprecatedText: 'text-muted-foreground',
  whitespace: 'text-muted-foreground/60',
  ruler: 'bg-line',
};

/**
 * The surface the editor sits on (its `style`): the field's well — the field color, a hairline
 * of the field's edge, the control tier's corners and the finish a field has — the same well a text
 * field has, so a file and a value look like the two kinds of field they are. Read where it is
 * used, so it follows the appearance and the theme; an app's `style` goes over it.
 */
function editorFrame(): { class: string; style: ViewStyle } {
  const field = control('field');
  const look = lookClasses({
    ...(field.ground ? { backgroundColor: field.ground } : {}),
    ...fieldEdgeWidths(field),
    ...fieldRestEdge(field, surfaceShadow('inset')),
    ...fieldCorners(field),
  });
  return { class: look.class, style: look.rest ?? {} };
}
