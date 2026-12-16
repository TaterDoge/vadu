import { expect, test } from 'nsh/test';

import { blurPieces } from '../src/windows/translate/components/BlurText';

test('按词切分，空白原样保留，按顺序错开', () => {
  expect(blurPieces('one two')).toEqual([
    { text: 'one', rank: 0 },
    { text: ' ', rank: -1 },
    { text: 'two', rank: 1 },
  ]);
});

test('中文按字切分，与拉丁词混排时各自是独立片段', () => {
  expect(blurPieces('你好 world')).toEqual([
    { text: '你', rank: 0 },
    { text: '好', rank: 1 },
    { text: ' ', rank: -1 },
    { text: 'world', rank: 2 },
  ]);
});
