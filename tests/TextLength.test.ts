import { expect, test } from 'nsh/test';

import { exceedsCodePointLimit } from '../src/lib/utils/text-length';

test('长度按 Unicode 码点计算，保留组合字符与单独代理项的计数语义', () => {
  for (const text of [
    '',
    '原文',
    'a😀',
    '😀😀',
    'e\u0301',
    '\ud800a',
    '😀中😀',
  ]) {
    for (const limit of [0, 1, 2, 3]) {
      expect(exceedsCodePointLimit(text, limit)).toBe([...text].length > limit);
    }
  }
});

test('翻译长度上限允许五万个补充平面字符，超出一个码点即拒绝', () => {
  const text = '😀'.repeat(50_000);
  expect(exceedsCodePointLimit(text, 50_000)).toBe(false);
  expect(exceedsCodePointLimit(text + '字', 50_000)).toBe(true);
});
