// Streaming text whose newest characters arrive with a blur. `nsh/base`'s `TextView` has no
// text entrance: each delta pops in. Here the tail of the last paragraph is drawn as a custom
// node, which the view re-makes as the tail moves, so the motion made for it plays once per
// delta. Once the stream ends no tail is drawn again, so the whole text is one selectable run
// as `markdown` would be.

import { type JSX, split, Text } from 'nsh';
import type {
  TextViewBlock,
  TextViewCustomNode,
  TextViewDocument,
  TextViewInline,
} from 'nsh/base';

import { TextView, type TextViewProps } from '@/components/ui/text-view';
import { BlurText } from '@/lib/ui/motion';
import { motion } from '@/lib/ui/theme';
import { partTestID } from '@/lib/ui/utils';

/** The name of the custom node the tail is drawn by. */
const TAIL = 'tail';

export type StreamingTextViewProps = TextViewProps & {
  /** The text so far. */
  markdown: string;
  /** It still grows: the characters it gained since the last render fade in. */
  streaming?: boolean;
};

/**
 * A `TextView` for a reply streamed as Markdown: the characters added since the previous render
 * come in blurred, the rest stays put. Parsed as `markdown` is, so its blocks look the same as a
 * finished reply's.
 */
export function StreamingTextView(props: StreamingTextViewProps) {
  // `markdown` is read here and must not reach the view: the view would show it instead of the
  // document built below. Read in the binding, not once in the body, so a delta reaches it.
  const [, rest] = split(props, [
    'markdown',
    'streaming',
    'document',
    'renderCustom',
    'streamingCaret',
  ]);
  // What was drawn last, so a delta is the text's new suffix; text that is not the last one grown
  // (the first, or after a reset) is all new. The count outlives a binding run that brings no new
  // text (a re-render for anything else), so the tail does not vanish mid-delta.
  let shown = '';
  let tail = 0;
  const document = (): TextViewDocument => {
    const markdown = props.markdown;
    if (markdown !== shown) {
      tail = !props.streaming
        ? 0
        : markdown.startsWith(shown)
          ? markdown.length - shown.length
          : markdown.length;
      shown = markdown;
    }
    if (!props.streaming) tail = 0;
    const doc = TextView.parse(markdown, props.options);
    if (tail <= 0) return doc;
    const tailed = withTail(doc, tail);
    if (tailed !== doc) return tailed;
    // 末块放不下尾部（代码块等）时，光标单独占一行，与 `nsh/base` 的放置一致。
    return props.streaming && props.streamingCaret ? caretBlock(doc) : doc;
  };
  return (
    <TextView
      {...rest}
      document={document()}
      streamingCaret={props.streaming ? undefined : props.streamingCaret}
      renderCustom={(node: TextViewCustomNode) =>
        renderTail(
          node,
          props.testID,
          props.streaming ? props.streamingCaret : undefined,
        )
      }
    />
  );
}

/**
 * The tail node as its own text, arriving with a blur, followed by the streaming caret. Any other
 * custom node shows its text as it is.
 *
 * The caret is drawn here rather than by `nsh/base`: the view places its `streamingCaret` slot at
 * the start of a paragraph whose last inline is a custom node, so the caret would sit inside the
 * text instead of after it.
 */
function renderTail(
  node: TextViewCustomNode,
  testID?: string,
  caret?: JSX.Element,
): JSX.Element {
  if (node.name !== TAIL) return <Text>{node.text}</Text>;
  // `nsh/base` asks for this once per node it places: a new tail is a new node, so the motion made
  // here belongs to this delta and plays once. Reduced motion lands on its last frame at once.
  return (
    <Text>
      <BlurText
        testID={partTestID(testID, TAIL)}
        text={node.text ?? ''}
        delay={20}
        duration={motion.default.duration}
        blur={6}
        distance={10}
      />
      {caret}
    </Text>
  );
}

/** A paragraph holding only the caret, for a last block that cannot carry a text tail. */
function caretBlock(doc: TextViewDocument): TextViewDocument {
  const block = {
    type: 'paragraph',
    content: [{ type: 'custom', name: TAIL, text: '' }],
  } as TextViewBlock;
  return { ...doc, blocks: [...doc.blocks, block] };
}

/** The document with the last `count` characters of its last text run drawn as the tail. */
export function withTail(
  doc: TextViewDocument,
  count: number,
): TextViewDocument {
  const last = doc.blocks.at(-1);
  if (!last || (last.type !== 'paragraph' && last.type !== 'heading'))
    return doc;
  const end = last.content.at(-1);
  if (!end || end.type !== 'text' || end.text.length < count) return doc;
  const tail: TextViewInline = {
    type: 'custom',
    name: TAIL,
    text: end.text.slice(-count),
  };
  const head = end.text.slice(0, -count);
  const block = {
    ...last,
    content: [
      ...last.content.slice(0, -1),
      ...(head ? [{ ...end, text: head }] : []),
      tail,
    ],
  } as TextViewBlock;
  return { ...doc, blocks: [...doc.blocks.slice(0, -1), block] };
}
