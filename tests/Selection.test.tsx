import { expect, open, test } from 'nsh/test';

import type { GeneralSettings } from '../src/feature/settings/general/config';
import { provider, providerStorageWithKeys } from './fixtures/provider-config';

const selection = {
  id: 1,
  text: 'Selected in another app',
  pointer: { x: 95, y: 82 },
};
const icon = 'id:selection-translate';
const input = 'id:translation-source-input';

async function openSelectionApp(
  settings: Partial<GeneralSettings> = {},
  rejectTake = false,
  targetPlatform: 'macos' | 'windows' | 'linux' = 'macos',
  supported = true,
) {
  const storage = providerStorageWithKeys(provider('selection', '测试'));
  const config = JSON.parse(storage['vadu.config']);
  Object.assign(
    config.settings.general,
    { selectionTranslation: true, selectionExcludedLanguage: 'zh-Hans' },
    settings,
  );
  storage['vadu.config'] = JSON.stringify(config);
  // 快捷键即时读取原生选区，浮标用例注入独立的动作快照。
  return open('./fixtures/Selection.tsx', {
    platform: targetPlatform,
    clock: {},
    host: {},
    storage,
    modules: {
      'vadu-pointer': {
        'Selection.start': true,
        'Selection.stop': null,
        'Selection.shortcutText': rejectTake ? null : selection.text,
        'Pointer.supported': supported,
        'Pointer.moveX11Panel': true,
      },
    },
  });
}

test('浮标定位在松手位置旁且不抢焦点，悬停直接提交翻译', async () => {
  const app = await openSelectionApp();
  await app.host.send('selection', selection);
  await app.waitFor(icon);
  const panel = app.window('selection-icon');
  expect(panel.state()?.focused).toBe(false);
  expect(panel.state()?.bounds.size).toEqual({ width: 28, height: 28 });
  expect(panel.state()?.bounds.origin).toEqual({ x: 103, y: 90 });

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

test('浮标唤起翻译时按设置的鼠标模式定位在浮标处', async () => {
  const app = await openSelectionApp({ translatePosition: 'pointer' });
  await app.host.send('selection', selection);
  await app.waitFor(icon);
  await app.press(icon);
  const window = app.window('translate');
  await app.waitUntil(() => window.state()?.visible === true);
  expect(window.state()?.bounds.origin).toEqual({ x: 103, y: 90 });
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

test('Windows 同一次划词的浮标固定，重新划选相同文字才更新位置', async () => {
  const app = await openSelectionApp({}, false, 'windows');
  await app.host.send('selection', selection);
  await app.waitFor(icon);
  const panel = app.window('selection-icon');
  expect(panel.state()?.bounds.origin).toEqual({ x: 103, y: 90 });
  const moved = { ...selection, pointer: { x: 600, y: 410 } };
  await app.host.send('selection', moved);
  await app.clock!.runFor(1200);
  expect(panel.state()?.bounds.origin).toEqual({ x: 103, y: 90 });
  await app.host.send('selection', { ...moved, id: 2 });
  await app.clock!.runFor(200);
  expect(panel.state()?.bounds.origin).toEqual({ x: 608, y: 418 });
});

test('同文重新划选取消旧浮标的悬停提交', async () => {
  const app = await openSelectionApp();
  await app.host.send('selection', selection);
  await app.waitFor(icon);
  await app.hover(icon);
  await app.host.send('selection', {
    ...selection,
    id: 2,
    pointer: { x: 300, y: 200 },
  });
  await app.clock!.runFor(300);
  expect(app.window('translate').state()).toBeNull();
  expect(app.window('selection-icon').state()?.bounds.origin).toEqual({
    x: 308,
    y: 208,
  });
});

test('Linux X11 在松手处显示浮标，不支持全局定位的会话不显示', async () => {
  for (const supported of [true, false]) {
    const app = await openSelectionApp({}, false, 'linux', supported);
    await app.host.send('selection', selection);
    await app.clock!.runFor(200);
    expect(app.shows(icon)).toBe(supported);
  }
});

test('关闭快捷键带入后不填充划词内容', async () => {
  const app = await openSelectionApp({ selectionShortcutPrefill: false });
  await app.host.send('selection', selection);
  await app.host.send('open-translate');
  await app.waitFor(input);
  expect(app.value(input)).toBe('');
  expect(app.requests().length).toBe(0);
});
