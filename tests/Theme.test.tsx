import { type App, expect, open, test } from 'nsh/test';

import { settingsDocument } from './fixtures/settings-config';

function status(app: App) {
  const text = app.texts().find((text) => text.startsWith('主题状态 '));
  expect(text).toBeDefined();
  return JSON.parse(text!.slice('主题状态 '.length));
}

const savedSettings = settingsDocument();
savedSettings.settings.appearance = {
  ...savedSettings.settings.appearance,
  style: 'shadcn',
};
const viewport = {
  width: 960,
  height: 900,
  platform: 'macos',
  storage: { 'vadu.config': JSON.stringify(savedSettings) },
} as const;

for (const [platform, style] of [
  ['macos', 'apple'],
  ['windows', 'winui'],
  ['linux', 'shadcn'],
] as const) {
  test(`${platform} 首次启动应用并保存默认风格 ${style}`, async () => {
    const app = await open('./fixtures/Theme.tsx', { platform });
    expect(status(app)).toMatchObject({ style, theme: style, mode: 'system' });
    expect(
      JSON.parse(app.storage()['vadu.config']).settings.appearance.style,
    ).toBe(style);
  });
}

const themes = [
  { id: 'shadcn', label: 'shadcn/ui', radius: 14, glass: false },
  { id: 'apple', label: 'Apple', radius: 16, glass: true },
  { id: 'winui', label: 'WinUI 3', radius: 8, glass: true },
];

test('外观保存后重开，在进入外观页前应用已保存的主题', async () => {
  const app = await open('./fixtures/Theme.tsx', viewport);
  await app.press('id:settings-appearance');
  await app.press('id:appearance-dark');
  await app.press('id:accent-blue');
  await app.press('id:style-apple');
  expect(app.texts().includes('图标风格')).toBe(false);
  const storage = app.storage();
  const appearance = {
    mode: 'dark',
    accent: 'blue',
    style: 'apple',
  };
  expect(JSON.parse(storage['vadu.config']).settings.appearance).toEqual(
    appearance,
  );

  const reopened = await open('./fixtures/Theme.tsx', {
    ...viewport,
    storage,
    colorScheme: 'light',
  });
  expect(status(reopened)).toMatchObject({
    ...appearance,
    scheme: 'dark',
    theme: 'apple',
  });
  expect(status(reopened).primary).toBe(status(reopened).blue);
  expect(reopened.storage()).toEqual(storage);
});

test('各风格重开后恢复风格和自选强调色', async () => {
  const app = await open('./fixtures/Theme.tsx', viewport);
  await app.press('id:settings-appearance');
  await app.press('id:accent-blue');
  for (const style of ['apple', 'winui']) {
    await app.press('id:style-' + style);
    const reopened = await open('./fixtures/Theme.tsx', {
      ...viewport,
      storage: app.storage(),
    });
    const selected = status(reopened);
    expect(selected).toMatchObject({
      style,
      theme: style,
      accent: 'blue',
      primary: selected.blue,
    });
  }
});

test('外观保存失败时显示错误，保留原主题与配置，下一次保存可重试', async () => {
  let saved = JSON.stringify(savedSettings);
  const original = saved;
  let fail = true;
  const app = await open('./fixtures/Theme.tsx', {
    ...viewport,
    modules: {
      nsh: {
        'Storage.getItem': () => saved,
        'Storage.setItem': (_key: string, value: string) => {
          if (fail) {
            fail = false;
            throw new Error('private failure detail');
          }
          saved = value;
        },
      },
    },
  });
  await app.press('id:settings-appearance');
  await app.press('id:style-apple');
  expect(app.shows('text:无法访问配置，请稍后重试。')).toBe(true);
  expect(status(app).theme).toBe('shadcn');
  expect(saved).toBe(original);
  await app.press('id:style-apple');
  expect(status(app).theme).toBe('apple');
  expect(JSON.parse(saved).settings.appearance.style).toBe('apple');
});

test('配置损坏时保留原文并提示错误', async () => {
  const app = await open('./fixtures/Theme.tsx', {
    ...viewport,
    storage: { 'vadu.config': '{' },
  });
  await app.press('id:settings-appearance');
  expect(app.texts().join('')).toContain('配置文件损坏');
  expect(app.storage()['vadu.config']).toBe('{');
});

test('未知或已移除的风格仅重置风格并保留显示模式', async () => {
  for (const style of [
    'nova',
    'lyra',
    'material',
    'nsh-gallery',
    'retroui',
    'solid-glass',
  ]) {
    const legacy = settingsDocument();
    legacy.settings.appearance = {
      ...legacy.settings.appearance,
      mode: 'dark',
      accent: 'blue',
      style,
    };
    const app = await open('./fixtures/Theme.tsx', {
      ...viewport,
      storage: { 'vadu.config': JSON.stringify(legacy) },
    });
    expect(status(app)).toMatchObject({ style: 'apple', mode: 'dark' });
    expect(JSON.parse(app.storage()['vadu.config'])).toEqual(legacy);
  }
});

test('主题默认跟随系统，手动选择优先，切回系统后继续响应', async () => {
  const app = await open('./fixtures/Theme.tsx', {
    ...viewport,
    colorScheme: 'dark',
  });
  await app.press('id:settings-appearance');
  expect(status(app)).toMatchObject({
    mode: 'system',
    scheme: 'dark',
    accent: 'neutral',
    style: 'shadcn',
  });
  expect(app.spanStyle('text:界面风格').color).toBe('#fafafaff');

  await app.setColorScheme('light');
  expect(status(app).scheme).toBe('light');
  expect(app.spanStyle('text:界面风格').color).toBe('#0a0a0aff');
  await app.press('id:appearance-dark');
  await app.setColorScheme('dark');
  await app.setColorScheme('light');
  expect(status(app)).toMatchObject({ mode: 'dark', scheme: 'dark' });

  await app.press('id:appearance-light');
  await app.setColorScheme('dark');
  expect(status(app)).toMatchObject({ mode: 'light', scheme: 'light' });
  await app.press('id:appearance-system');
  expect(status(app)).toMatchObject({ mode: 'system', scheme: 'dark' });
  await app.setColorScheme('light');
  expect(status(app).scheme).toBe('light');
});

test('切换强调色时深浅前景可读，焦点保持预设光环，恢复默认色时清除覆盖', async () => {
  const app = await open('./fixtures/Theme.tsx', viewport);
  await app.press('id:settings-appearance');

  for (const scheme of ['light', 'dark'] as const) {
    await app.setColorScheme(scheme);
    const preset = status(app);
    expect(preset.neutral).toBe(preset.primary);
    expect(preset.focus).toMatchObject({
      borderColor: preset.ring,
      outlineWidth: 3,
      outlineOffset: 0,
    });
    for (const accent of ['blue', 'emerald', 'amber', 'rose', 'violet']) {
      await app.press('id:accent-' + accent);
      const selected = status(app);
      expect(selected.primary).toBe(selected[accent]);
      expect(selected.primaryInk).toBe(selected[accent]);
      expect(selected.chartPrimary).toBe(selected.primary);
      expect(selected.accentSurface).toBe(selected.primary);
      expect(selected.border).toBe(preset.border);
      expect(selected.focus).toEqual(preset.focus);
      expect(selected.neutral).toBe(preset.primary);
      expect(app.viewStyle('id:accent-swatch-neutral')?.backgroundColor).toBe(
        preset.neutral,
      );
      expect(app.viewStyle('id:accent-swatch-' + accent)?.backgroundColor).toBe(
        selected[accent],
      );
      expect(selected.primaryForeground).toBe(
        accent === 'amber' || scheme === 'dark' ? '#0a0a0aff' : '#fafafaff',
      );
    }
    await app.press('id:accent-neutral');
    expect(status(app)).toMatchObject({
      primary: preset.primary,
      primaryForeground: preset.primaryForeground,
      chartPrimary: preset.chartPrimary,
      accentSurface: preset.accentSurface,
    });
    expect(app.viewStyle('id:accent-swatch-neutral')?.backgroundColor).toBe(
      preset.neutral,
    );
  }
});

test('每张风格卡同时预览浅色和深色，主题色同步更新并可恢复各自的默认色', async () => {
  const app = await open('./fixtures/Theme.tsx', viewport);
  await app.press('id:settings-appearance');
  expect(app.count('text:控件与快捷键预览')).toBe(0);
  const samples = () =>
    themes.map(({ id }) => ({
      light: app.viewStyle(`id:style-${id}-light-primary`)?.backgroundColor,
      dark: app.viewStyle(`id:style-${id}-dark-primary`)?.backgroundColor,
    }));
  const defaults = samples();
  await app.setColorScheme('dark');
  expect(samples()).toEqual(defaults);
  const dark = status(app).violet;
  await app.press('id:accent-violet');
  await app.setColorScheme('light');
  const light = status(app).violet;
  expect(samples()).toEqual(themes.map(() => ({ light, dark })));
  await app.press('id:accent-neutral');
  expect(samples()).toEqual(defaults);
  expect(status(app).style).toBe('shadcn');

  await app.press('id:style-apple-dark-primary');
  expect(status(app)).toMatchObject({
    style: 'apple',
    mode: 'system',
    scheme: 'light',
  });
});

test('WinUI 空原文时清空按钮与复制按钮使用相同的禁用透明度', async () => {
  const app = await open('./fixtures/Theme.tsx', viewport);
  await app.press('id:settings-appearance');
  await app.press('id:style-winui');
  await app.press('id:open-translate');
  for (const tool of ['label:清空原文', 'label:复制原文']) {
    expect(app.enabled(tool)).toBe(false);
    expect(app.viewStyle(tool)?.opacity).toBe(1);
  }
});

test('各套风格随浅深显示模式切换，应用各自的主色、圆角与材质', async () => {
  const app = await open('./fixtures/Theme.tsx', viewport);
  await app.press('id:settings-appearance');

  for (const scheme of ['light', 'dark'] as const) {
    await app.setColorScheme(scheme);
    const palettes = new Set<string>();
    for (const { id, label, radius, glass } of themes) {
      expect(app.shows('label:' + label)).toBe(true);
      const sample = `id:style-${id}-${scheme}`;
      const background = app.viewStyle(sample)?.backgroundColor;
      const primary = app.viewStyle(`${sample}-primary`)?.backgroundColor;
      await app.press('id:style-' + id);
      const selected = status(app);
      expect(background).toBe(selected.background);
      expect(primary).toBe(selected.primary);
      expect(selected).toMatchObject({
        style: id,
        theme: id,
        scheme,
        modalRadius: radius,
        glassOverlay: glass,
      });
      if (id === 'winui') {
        expect(selected.disabledIcon.primary).toBe(
          selected.disabledIcon.secondary,
        );
        expect(selected.disabledIcon.primary).toBe(selected.disabledInk);
        expect(selected.disabledClear.primary).toBe(selected.disabledInk);
        expect(selected.disabledClear.secondary).not.toBe(selected.disabledInk);
      }
      expect(selected.neutral).toBe(selected.primary);
      palettes.add(JSON.stringify([selected.background, selected.primary]));
    }
    expect(palettes.size).toBe(themes.length);
  }

  const winui = status(app);
  await app.press('id:accent-amber');
  await app.press('id:style-shadcn');
  const shadcnStyle = status(app);
  expect(shadcnStyle.accent).toBe('amber');
  expect(shadcnStyle.primary).toBe(shadcnStyle.amber);
  expect(shadcnStyle.neutral).not.toBe(winui.neutral);
  expect(app.viewStyle('id:accent-swatch-neutral')?.backgroundColor).toBe(
    shadcnStyle.neutral,
  );
  expect(shadcnStyle.buttonCorner).not.toBe(winui.buttonCorner);
  await app.press('id:accent-neutral');
  expect(status(app).primary).toBe(shadcnStyle.neutral);
  await app.press('id:settings-shortcuts');
  expect(app.spanStyle('id:shortcut-open-settings >> text:⌘').fontSize).toBe(
    12,
  );
  await app.press('id:settings-appearance');
  expect(status(app).style).toBe('shadcn');
});

test('界面风格在窄窗自动换列并支持方向键', async () => {
  const app = await open('./fixtures/Theme.tsx', viewport);
  for (let index = 0; index < 5; index++) await app.keyboard.press('tab');
  await app.keyboard.press('enter');
  const rows = () =>
    new Set(themes.map(({ id }) => app.layout('id:style-' + id)!.y)).size;
  expect(rows()).toBe(Math.ceil(themes.length / 3));

  await app.setViewport(768, 760);
  expect(rows()).toBe(2);
  expect(app.layout('id:style-shadcn')!.width).toBe(
    app.layout('id:style-apple')!.width,
  );

  await app.setViewport(320, 520);
  expect(rows()).toBe(themes.length);
  const light = app.layout('id:style-apple-light')!;
  const dark = app.layout('id:style-apple-dark')!;
  expect(light.y).toBe(dark.y);
  expect(light.x + light.width).toBe(dark.x);
  expect(Math.abs(light.width - dark.width)).toBeLessThanOrEqual(1);
  // 越过侧栏剩余项目、折叠按钮、显示模式和主题色。
  for (let index = 0; index < 7; index++) await app.keyboard.press('tab');
  await app.keyboard.press('right');
  expect(status(app).theme).toBe('apple');
});

test('外观单选组支持方向键，翻译窗口打开期间共享主题且重开不重置', async () => {
  const app = await open('./fixtures/Theme.tsx', viewport);
  for (let index = 0; index < 5; index++) await app.keyboard.press('tab');
  await app.keyboard.press('enter');
  // 越过剩余四个分类及侧栏折叠按钮，聚焦显示模式。
  for (let index = 0; index < 5; index++) await app.keyboard.press('tab');
  await app.keyboard.press('right');
  expect(status(app).mode).toBe('light');
  await app.keyboard.press('right');
  expect(status(app).mode).toBe('dark');

  await app.press('id:open-translate');
  await app.press('label:固定窗口');
  for (const [mode, color] of [
    ['light', '#ffffffff'],
    ['dark', '#0a0a0aff'],
  ]) {
    await app.press(`id:appearance-${mode}`);
    expect(app.window('translate').state()?.visible).toBe(true);
    for (const region of ['settings-center', 'translation-workspace']) {
      expect(app.viewStyle(`id:${region}`)?.backgroundColor).toBe(color);
    }
  }
  await app.press('id:accent-blue');
  await app.press('id:style-apple');
  expect(status(app)).toMatchObject({
    mode: 'dark',
    accent: 'blue',
    style: 'apple',
    theme: 'apple',
  });
  for (const region of ['settings-center', 'translation-workspace']) {
    expect(app.viewStyle(`id:${region}`)?.backgroundColor).toBe('#000000ff');
  }
  await app.press('id:close-translate');
  expect(app.window('translate').state()).toBeNull();
  await app.press('id:open-translate');
  expect(app.window('translate').state()).not.toBeNull();
  expect(status(app)).toMatchObject({
    mode: 'dark',
    accent: 'blue',
    style: 'apple',
    theme: 'apple',
  });
  expect(app.viewStyle('id:translation-workspace')?.backgroundColor).toBe(
    '#000000ff',
  );
});
