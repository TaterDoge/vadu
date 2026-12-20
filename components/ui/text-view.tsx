// Text view: the `TextView` that wears the default look, and the streaming caret it draws.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { JSX, ViewProps } from 'nsh';
import { split, View } from 'nsh';
import {
  TextView as BaseTextView,
  type TextViewClasses,
  type TextViewDocument,
  type TextViewImage,
  type TextViewProps as BaseTextViewProps,
  type TextViewRef,
} from 'nsh/base';

import {
  joinClass,
  mergeClasses,
  selectionClass,
  strokeWidthClass,
} from '../../lib/ui/look';
import { loopMotionStyle } from '../../lib/ui/motion';
import { stroke } from '../../lib/ui/theme';
import { partTestID } from '../../lib/ui/utils';

/** Every prop of `nsh/base` TextView; `streamingCaret` also takes `true`, the library's caret. Parsing stays in base. */
export type TextViewProps = Omit<BaseTextViewProps, 'streamingCaret'> & {
  /** Shown inline at the end of the last block (a streaming reply's caret): `true` draws `TextViewCaret`, an element is drawn as given, absent draws none. */
  streamingCaret?: JSX.Element;
};

/** A document as `TextView.parse` returns it, from `nsh/base`. */
export type { TextViewDocument };

/** The classes of a text view's parts, from `nsh/base`. */
export type { TextViewClasses };

/** An image of a document (`renderImage`, `onImagePress`), from `nsh/base`. */
export type { TextViewImage };

/** A node a document draws through `renderCustom`, from `nsh/base`. */
export type { TextViewCustomNode } from 'nsh/base';

/** A text view's ref, from `nsh/base`. */
export type { TextViewRef };

/** The view the static parsers are attached to, so the export below carries them. */
function TextViewRoot(props: TextViewProps) {
  const [, rest] = split(props, [
    'classes',
    'class',
    'classList',
    'style',
    'streamingCaret',
  ]);
  return (
    <BaseTextView
      {...rest}
      class={props.class}
      classList={props.classList}
      style={props.style}
      classes={mergeClasses<TextViewClasses>(textViewClasses, props.classes)}
      streamingCaret={drawnCaret(props.streamingCaret, props.testID)}
    />
  );
}

/** A Markdown, HTML or block document. */
export const TextView = Object.assign(TextViewRoot, {
  // Bound: these are methods of the base export, and detaching one loses its receiver.
  parse: BaseTextView.parse.bind(BaseTextView),
  parseHtml: BaseTextView.parseHtml.bind(BaseTextView),
  plainText: BaseTextView.plainText.bind(BaseTextView),
});

/** Every `nsh` view prop passes through; `class` goes after the look's. */
export type TextViewCaretProps = ViewProps;

/**
 * A streaming text view's caret: a primary-colored block a line high that pulses. `TextView`'s
 * `streamingCaret={true}` draws it; place it on its own where there is no text to hang it on yet
 * (a reply that has not started).
 */
export function TextViewCaret(props: TextViewCaretProps) {
  const [, rest] = split(props, ['class', 'style']);
  return (
    <View
      {...rest}
      class={joinClass(textViewCaretClass, props.class)}
      style={[loopMotionStyle('pulse'), props.style ?? null]}
    />
  );
}

// Private helpers & looks

/** `streamingCaret`: `true` is the library's caret (`<testID>-caret`), an element is drawn as given, `false` or absent draws none. */
function drawnCaret(
  caret: TextViewProps['streamingCaret'],
  testID: string | undefined,
): JSX.Element | undefined {
  if (caret === true)
    return <TextViewCaret testID={partTestID(testID, 'caret')} />;
  return caret === false ? undefined : caret;
}

/**
 * A `TextView`'s default classes: primary-colored links over a quiet underline, a `tableGrid`
 * lined with the theme's hairline (`stroke.hairline`), and the selection highlight every selectable
 * surface of the library uses, so a copied passage looks the same here and in a `CodeBlock` or a
 * field.
 */
const textViewClasses: TextViewClasses = {
  link: 'text-primary-ink decoration-primary-ink/40',
  tableGrid: `${strokeWidthClass('top', stroke.hairline)} ${strokeWidthClass('left', stroke.hairline)} border-line`,
  root: selectionClass,
};

/** A streaming `TextView`'s caret: a primary-colored block a line high that pulses, standing still
 * (the block itself, no pulse) when the user asks for less motion. Its corner is its own small
 * fixed geometry (an 8-point-wide block), not a theme tier. */
const textViewCaretClass = 'ml-0.5 h-4 w-2 rounded-[4px] bg-primary-ink';
