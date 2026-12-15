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

const TAIL = 'tail';

type StreamingTextViewProps = TextViewProps & {
  markdown: string;
  streaming?: boolean;
};

export function StreamingTextView(props: StreamingTextViewProps) {
  // 同时传入 markdown 时，TextView 会忽略自定义文档。
  const [, rest] = split(props, [
    'markdown',
    'streaming',
    'document',
    'renderCustom',
    'streamingCaret',
  ]);
  let shown = '';
  let tail = 0;
  const document = (): TextViewDocument => {
    const { markdown, streaming, options } = props;
    // 无新文本的重绘保留当前尾部，避免打断入场动画。
    if (!streaming) tail = 0;
    else if (markdown !== shown) {
      tail = markdown.startsWith(shown)
        ? markdown.length - shown.length
        : markdown.length;
    }
    shown = markdown;
    const doc = TextView.parse(markdown, options);
    if (!tail) return doc;
    const tailed = withTail(doc, tail);
    // 代码块等无法承载尾部节点时，光标独占一行。
    return tailed === doc && props.streamingCaret ? caretBlock(doc) : tailed;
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

// TextView 会把自定义节点的光标放在段首，改为在节点内绘制。
function renderTail(
  node: TextViewCustomNode,
  testID?: string,
  caret?: JSX.Element,
): JSX.Element {
  if (node.name !== TAIL) return <Text>{node.text}</Text>;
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

function caretBlock(doc: TextViewDocument): TextViewDocument {
  const block = {
    type: 'paragraph',
    content: [{ type: 'custom', name: TAIL, text: '' }],
  } as TextViewBlock;
  return { ...doc, blocks: [...doc.blocks, block] };
}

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
