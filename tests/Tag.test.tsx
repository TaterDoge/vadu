import { expect, open, test } from 'nsh/test';

const viewport = {
  platform: 'macos',
  width: 620,
  height: 200,
  colorScheme: 'light',
} as const;

test('Tag 使用六种主题配色，随系统切换深浅模式', async () => {
  const app = await open('./fixtures/Tag.tsx', viewport);
  const inks = {
    neutral: '#0a0a0aff',
    primary: '#171717ff',
    info: '#155dfcff',
    success: '#007a55ff',
    warning: '#bb4d00ff',
    destructive: '#e7000bff',
  };
  for (const [tone, ink] of Object.entries(inks)) {
    const tag = `text:${tone}`;
    expect(app.spanStyle(tag).color).toBe(ink);
    expect(app.viewStyle(tag)?.backgroundColor).toBeDefined();
  }
  expect(app.viewStyle('text:neutral')?.cornerRadii).toEqual([
    999, 999, 999, 999,
  ]);
  const light = app.viewStyle('text:destructive')?.backgroundColor;
  await app.setColorScheme('dark');
  expect(app.spanStyle('text:destructive').color).toBe('#ff6467ff');
  expect(app.viewStyle('text:destructive')?.backgroundColor).not.toBe(light);
});

test('Tag 支持动态切换尺寸、圆角、类型和文字，保留自定义样式', async () => {
  const app = await open('./fixtures/Tag.tsx', viewport);
  const tag = 'id:status';
  const medium = app.layout('text:neutral')!.height;
  expect(app.layout('text:直角')!.width).toBe(60);
  expect(app.viewStyle('text:直角')?.cornerRadii).toBeUndefined();
  expect(app.layout(tag)!.height).toBeLessThan(medium);
  expect(app.viewStyle(tag)?.cornerRadii).toEqual([4, 4, 4, 4]);
  expect(app.spanStyle('text:失效').color).toBe(
    app.spanStyle('text:destructive').color,
  );
  await app.press('id:change-tag');
  const large = app.layout(tag)!.height;
  expect(large).toBeGreaterThan(medium);
  expect(app.viewStyle(tag)!.cornerRadii![0]).toBeGreaterThanOrEqual(large / 2);
  expect(app.spanStyle('text:正常').color).toBe(
    app.spanStyle('text:success').color,
  );
});
