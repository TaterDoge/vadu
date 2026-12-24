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
    neutral: '#101319ff',
    primary: '#457f00ff',
    info: '#3d63d1ff',
    success: '#138a5aff',
    warning: '#b26a00ff',
    destructive: '#d43a4aff',
  };
  for (const [tone, ink] of Object.entries(inks)) {
    const tag = `text:${tone}`;
    expect(app.spanStyle(tag).color).toBe(ink);
    expect(app.viewStyle(tag)?.backgroundColor).toBeDefined();
  }
  expect(app.viewStyle('text:neutral')?.cornerRadii).toEqual([8, 8, 8, 8]);
  const light = app.viewStyle('text:destructive')?.backgroundColor;
  await app.setColorScheme('dark');
  expect(app.spanStyle('text:destructive').color).toBe('#ff6170ff');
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
