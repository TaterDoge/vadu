import { expect, open, test } from 'nsh/test';

import { TextView } from '../components/ui/text-view';
import { withTail } from '../src/windows/translate/components/StreamingTextView';

const parse = (markdown: string) =>
  TextView.parse(markdown, { streaming: true, preserveLineBreaks: true });

test('新增的尾部文字单独成为自定义节点', () => {
  const doc = withTail(parse('第一段'), 2);
  expect(doc.blocks).toHaveLength(1);
  expect(doc.blocks[0]).toMatchObject({
    type: 'paragraph',
    content: [
      { type: 'text', text: '第' },
      { type: 'custom', name: 'tail', text: '一段' },
    ],
  });
});

test('正文长于新增文字时只切尾部', () => {
  const doc = withTail(parse('甲\n\n乙'), 1);
  // 新增文字就是整段时，末段只剩尾部节点，不留下空文本。
  expect(doc.blocks.at(-1)).toMatchObject({
    content: [{ type: 'custom', name: 'tail', text: '乙' }],
  });
});

test('尾部之后的文字不再切开，末块不是文本（如代码块）时不处理', () => {
  const doc = parse('前言\n\n```txt\n代码\n```');
  expect(withTail(doc, 2)).toBe(doc);
});

test('新增文字超过末段文本时原样返回', () => {
  const doc = parse('短文');
  expect(withTail(doc, 99)).toBe(doc);
});

test('流式光标停在尾部文字之后，与静态文本一致', async () => {
  const app = await open('./fixtures/Streaming.tsx', {
    width: 480,
    height: 320,
  });
  const base = app.layout('id:base');
  const baseCaret = app.layout('id:base-caret');
  const stream = app.layout('id:stream');
  const streamCaret = app.layout('id:stream-caret');
  expect(base && baseCaret && stream && streamCaret).toBeTruthy();
  // 尾部逐词动效把文字放进行内 View，headless 引擎不量它的宽度，光标偏移只在会绘制的平台上
  // 与静态文本一致；headless 里至少确认光标不在段落开头（`nsh/base` 把落在自定义节点的光标
  // 放到段落开头时的位置）。
  const drawn = await app.screenshot().then(
    () => true,
    () => false,
  );
  if (drawn) {
    expect(
      Math.abs(streamCaret!.x - stream!.x - (baseCaret!.x - base!.x)),
    ).toBeLessThanOrEqual(1);
  } else {
    expect(streamCaret!.x).toBeGreaterThan(stream!.x);
  }
  // 末块是代码块时尾部放不进去，光标单独占一行。
  expect(app.shows('id:block-caret')).toBe(true);
});
