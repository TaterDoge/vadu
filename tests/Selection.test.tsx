import { expect, open, test } from 'nsh/test';

import type { GeneralSettings } from '../src/feature/settings/general/config';
import { provider, providerStorageWithKeys } from './fixtures/provider-config';

const selection = {
  id: 1,
  text: 'Selected in another app',
  pointer: { x: 95, y: 82 },
  bounds: { x: 100, y: 85, width: 12, height: 22 },
};
const icon = 'id:selection-translate';
const input = 'id:translation-source-input';

async function openSelectionApp(
  settings: Partial<GeneralSettings> = {},
  rejectTake = false,
) {
  const storage = providerStorageWithKeys(provider('selection', '测试'));
  const config = JSON.parse(storage['vadu.config']);
  Object.assign(
    config.settings.general,
    { selectionTranslation: true, selectionExcludedLanguage: 'zh-Hans' },
    settings,
  );
  storage['vadu.config'] = JSON.stringify(config);
  // 快捷键读取原生选区缓存；浮标用例走 fixtures 注入的替身。
  return open('./fixtures/Selection.tsx', {
    platform: 'macos',
    clock: {},
    host: {},
    storage,
    modules: {
      'vadu-pointer': {
        'Selection.start': true,
        'Selection.stop': null,
        'Selection.current': selection,
        'Selection.take': rejectTake ? null : selection,
      },
    },
  });
}

test('浮标定位在选区末尾且不抢焦点，悬停直接提交翻译', async () => {
  const app = await openSelectionApp();
  await app.host.send('selection', selection);
  await app.waitFor(icon);
  const panel = app.window('selection-icon');
  expect(panel.state()?.focused).toBe(false);
  expect(panel.state()?.bounds.size).toEqual({ width: 28, height: 28 });
  expect(panel.state()?.bounds.origin).toEqual({ x: 120, y: 90 });

  await app.hover(icon);
  await app.clock!.runFor(100);
  expect(app.window('translate').state()).toBeNull();
  await app.clock!.runFor(200);
  await app.waitUntil(() => app.value(input) === selection.text);
  await app.waitUntil(() => app.requests().length === 1);
  expect(panel.state()?.visible).toBe(false);
});

test('浮标只提交选中的单词，自动附带词典字段', async () => {
  const app = await openSelectionApp();
  await app.host.send('selection', { ...selection, text: 'branches' });
  await app.waitFor(icon);
  await app.press(icon);
  await app.waitUntil(() => app.requests().length === 1);
  const body = JSON.parse(app.requests()[0].body!);
  expect(body.messages[1].content).toBe('branches');
  expect(body.response_format.type).toBe('json_schema');
});

test('浮标唤起翻译时按设置的居中模式定位', async () => {
  const app = await openSelectionApp({ translatePosition: 'center' });
  await app.host.send('selection', selection);
  await app.waitFor(icon);
  await app.press(icon);
  const window = app.window('translate');
  await app.waitUntil(() => window.state()?.visible === true);
  const frame = window.state()!.bounds;
  expect(frame.origin.x).toBe((1920 - frame.size.width) / 2);
  // 结果渲染后窗口会向下增高，只校验窗口中心仍贴近屏幕中心。
  expect(Math.abs(frame.origin.y + frame.size.height / 2 - 540)).toBeLessThan(
    100,
  );
});

test('浮标唤起翻译时按设置的鼠标模式定位在选区', async () => {
  const app = await openSelectionApp({ translatePosition: 'pointer' });
  await app.host.send('selection', selection);
  await app.waitFor(icon);
  await app.press(icon);
  const window = app.window('translate');
  await app.waitUntil(() => window.state()?.visible === true);
  expect(window.state()?.bounds.origin).toEqual({ x: 120, y: 90 });
});

test('悬停期间选区失效时不打开翻译窗口', async () => {
  const app = await openSelectionApp();
  await app.host.send('selection', selection);
  await app.waitFor(icon);
  await app.hover(icon);
  await app.host.send('selection', null);
  await app.clock!.runFor(300);
  expect(app.window('selection-icon').state()?.visible).toBe(false);
  expect(app.window('translate').state()).toBeNull();
});

test('悬停期间撤销权限时不打开翻译窗口', async () => {
  const app = await openSelectionApp();
  await app.host.send('selection', selection);
  await app.waitFor(icon);
  await app.hover(icon);
  await app.host.send('revoke');
  await app.clock!.runFor(300);
  expect(app.window('translate').state()).toBeNull();
  expect(app.window('selection-icon').state()?.visible).toBe(false);
});

test('语言排除与最小字符长度同时限制浮标', async () => {
  const app = await openSelectionApp({
    selectionExcludedLanguage: 'zh-Hans',
    selectionMinLength: 4,
  });
  await app.host.send('selection', {
    ...selection,
    text: '你好，欢迎使用划词翻译。',
  });
  await app.clock!.runFor(200);
  expect(app.shows(icon)).toBe(false);
  await app.host.send('selection', { ...selection, id: 2, text: '  hi😀  ' });
  await app.clock!.runFor(200);
  expect(app.shows(icon)).toBe(false);
  await app.host.send('selection', { ...selection, id: 3, text: '  hi😀!  ' });
  await app.waitFor(icon);
});

test('仅点击模式要求主窗口隐藏，悬停保持浮标，点击提交翻译', async () => {
  const app = await openSelectionApp({ selectionClickOnly: true });
  await app.host.send('show-main');
  await app.host.send('selection', selection);
  await app.clock!.runFor(200);
  expect(app.shows(icon)).toBe(false);
  await app.host.send('hide-main');
  await app.waitFor(icon);
  await app.hover(icon);
  await app.clock!.runFor(300);
  expect(app.window('translate').state()).toBeNull();
  await app.press(icon);
  await app.waitUntil(() => app.requests().length === 1);
  expect(app.value(input)).toBe(selection.text);
  expect(app.window('selection-icon').state()?.visible).toBe(false);
});

test('关闭划词翻译后销毁浮标并取消悬停', async () => {
  const app = await openSelectionApp();
  await app.host.send('selection', selection);
  await app.waitFor(icon);
  await app.hover(icon);
  await app.host.send('disable-selection');
  await app.clock!.runFor(300);
  expect(app.window('selection-icon').state()).toBeNull();
  expect(app.window('translate').state()).toBeNull();
});

test('快捷键唤起带入划词内容并触发翻译', async () => {
  const app = await openSelectionApp({ selectionTranslation: false });
  await app.host.send('selection', selection);
  await app.host.send('open-translate');
  await app.waitUntil(() => app.value(input) === selection.text);
  await app.waitUntil(() => app.requests().length === 1);
});

test('快捷键取用选区时复核失败，打开空白浮窗且不发送原文', async () => {
  const app = await openSelectionApp({ selectionTranslation: false }, true);
  await app.host.send('open-translate');
  await app.waitFor(input);
  expect(app.value(input)).toBe('');
  expect(app.requests()).toEqual([]);
});

test('关闭快捷键带入后不填充划词内容', async () => {
  const app = await openSelectionApp({ selectionShortcutPrefill: false });
  await app.host.send('selection', selection);
  await app.host.send('open-translate');
  await app.waitFor(input);
  expect(app.value(input)).toBe('');
  expect(app.requests().length).toBe(0);
});
