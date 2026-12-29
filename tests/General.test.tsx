import { expect, open, test } from 'nsh/test';

import { reopenSettings } from './fixtures/reopen-settings';
import { settingsDocument } from './fixtures/settings-config';

test('切换程序坞图标立即应用，设置窗口保持可见并能接收键盘输入', async () => {
  const app = await open('../tests/fixtures/SettingsSidebar.tsx', {
    platform: 'macos',
    storage: { 'vadu.config': JSON.stringify(settingsDocument()) },
  });
  const settings = 'id:translation-toolbar >> label:打开设置';
  await app.waitFor(settings);
  await app.press(settings);
  const toggle = 'label:应用 >> id:show-dock-icon';
  await app.waitFor(toggle);
  await app.waitUntil(() => app.enabled(toggle));
  expect(app.accessibility(toggle)?.checked).toBe('true');
  await app.host.send('watch-dock-toggle');
  for (const [index, visible] of [false, true, false].entries()) {
    await app.press(toggle);
    await app.waitUntil(
      () =>
        app.enabled(toggle) &&
        app.accessibility(toggle)?.checked === String(visible),
    );
    // 等待失焦自动隐藏的判定结束，检查整个切换期间是否隐藏过。
    await app.wait(300);
    expect(app.storage()['dock-requests']).toBe(String(index + 1));
    expect(app.storage()['settings-hidden']).toBe(undefined);
    expect(app.window('main').state()?.visible).toBe(true);
    expect(app.window('main').state()?.focused).toBe(true);
    expect(
      JSON.parse(app.storage()['vadu.config']).settings.general.showDockIcon,
    ).toBe(visible);
  }
  await app.keyboard.press('cmd+w');
  await app.waitUntil(() => app.window('main').state()?.visible === false);
  await app.waitUntil(() => app.storage()['settings-hidden'] === 'true');
});

test('通用页保存划词开关、排除语言、最小长度和点击模式', async () => {
  const config = settingsDocument();
  const app = await open('./fixtures/SettingsApp.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    storage: {
      'vadu.config': JSON.stringify({
        ...config,
        settings: {
          ...config.settings,
          general: {
            ...config.settings.general,
            translatePosition: 'pointer',
            selectionTranslation: false,
            selectionExcludedLanguage: 'zh-Hans',
          },
        },
      }),
    },
    modules: {
      'vadu-pointer': {
        'Pointer.accessibilityGranted': false,
        'Selection.start': false,
        'Selection.stop': null,
      },
    },
  });
  const general = () =>
    JSON.parse(app.storage()['vadu.config']).settings.general;
  const excluded = 'id:selection-excluded-language';
  const clickOnly = 'id:selection-click-only';
  const shortcutPrefill = 'id:selection-shortcut-prefill';
  await reopenSettings(app);
  expect(app.enabled(excluded)).toBe(false);
  expect(app.enabled(clickOnly)).toBe(false);
  expect(app.shows('id:request-accessibility')).toBe(false);

  await app.press('id:selection-translation');
  await app.waitUntil(() => general().selectionTranslation);
  expect(general()).toMatchObject({
    translatePosition: 'pointer',
    selectionExcludedLanguage: 'zh-Hans',
    selectionMinLength: 0,
    selectionClickOnly: false,
    selectionShortcutPrefill: true,
  });
  await app.press(excluded);
  await app.press('text:日语');
  await app.waitUntil(() => general().selectionExcludedLanguage === 'ja');
  await app.drag('label:最小字符长度', { x: 90, y: 0 });
  await app.waitUntil(() => general().selectionMinLength > 0);
  const length = general().selectionMinLength;
  await app.press(clickOnly);
  await app.waitUntil(() => general().selectionClickOnly);
  await app.press(shortcutPrefill);
  await app.waitUntil(() => general().selectionShortcutPrefill === false);
  expect(general()).toMatchObject({
    translatePosition: 'pointer',
    selectionExcludedLanguage: 'ja',
    selectionMinLength: length,
    selectionShortcutPrefill: false,
  });
});

test('切换默认目标语言同步排除语言，第二目标语言单独保存', async () => {
  const config = settingsDocument();
  config.settings.general = {
    ...config.settings.general,
    defaultTargetLanguage: 'zh-Hans',
    selectionExcludedLanguage: 'zh-Hans',
  };
  const app = await open('./fixtures/SettingsApp.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    storage: { 'vadu.config': JSON.stringify(config) },
  });
  const general = () =>
    JSON.parse(app.storage()['vadu.config']).settings.general;

  await reopenSettings(app);
  await app.press('id:default-target-language');
  await app.press('text:日语');
  await app.waitUntil(() => general().defaultTargetLanguage === 'ja');
  expect(general().selectionExcludedLanguage).toBe('ja');
  await app.waitFor('id:selection-excluded-language >> text:日语');

  await app.press('id:second-target-language');
  await app.press('text:韩语');
  await app.waitUntil(() => general().secondTargetLanguage === 'ko');
  expect(general()).toMatchObject({
    defaultTargetLanguage: 'ja',
    secondTargetLanguage: 'ko',
    selectionExcludedLanguage: 'ja',
  });
});

test('通用页语言列表可搜索、键盘选择和空状态', async () => {
  const app = await open('./fixtures/SettingsApp.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    storage: { 'vadu.config': JSON.stringify(settingsDocument()) },
  });
  const general = () =>
    JSON.parse(app.storage()['vadu.config']).settings.general;
  const trigger = 'id:default-target-language';
  const popup = `${trigger}-popover`;
  const search = 'label:搜索语言';

  await reopenSettings(app);
  await app.press(trigger);
  await app.waitFor(search);
  const button = app.layout(trigger)!;
  const panel = app.layout(popup)!;
  expect(button.width).toBe(200);
  expect(panel.x).toBe(button.x);
  expect(panel.width).toBe(button.width);
  expect(app.layout(search)?.clipped).toBe(false);

  // 当前目标语言高亮，方向键移到下一项后回车确认。
  await app.keyboard.press('down');
  await app.keyboard.press('enter');
  await app.waitUntil(() => general().defaultTargetLanguage === 'ja');
  expect(app.shows(`${trigger} >> text:日语`)).toBe(true);

  await app.press(trigger);
  await app.type(search, '阿塞拜疆');
  await app.keyboard.press('enter');
  await app.waitUntil(() => general().defaultTargetLanguage === 'az');
  expect(general().selectionExcludedLanguage).toBeNull();
  await app.waitFor('id:selection-excluded-language >> text:不过滤');
  expect(app.shows(`${trigger} >> text:阿塞拜疆语`)).toBe(true);

  // 无匹配项显示空状态，Esc 关闭且不改变已保存语言。
  await app.press(trigger);
  await app.type(search, '没有这种语言');
  await app.waitFor('text:没有匹配的语言');
  await app.keyboard.press('escape');
  await app.waitUntil(() => !app.shows(popup));
  expect(general().defaultTargetLanguage).toBe('az');
});

test('通用页保存浮窗位置', async () => {
  const app = await open('./fixtures/SettingsApp.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
  });
  await reopenSettings(app);
  await app.press('id:settings-general');
  await app.press('id:translate-position-pointer');
  await app.waitUntil(
    () =>
      JSON.parse(app.storage()['vadu.config']).settings.general
        .translatePosition === 'pointer',
  );
});

test('尽量关闭思考默认开启，关闭后保存为模型默认', async () => {
  const app = await open('./fixtures/SettingsApp.tsx', {
    platform: 'macos',
    height: 900,
    storage: { 'vadu.config': JSON.stringify(settingsDocument()) },
  });
  await reopenSettings(app);
  const toggle = 'id:minimize-thinking';
  const title = app.layout('text:尽量关闭模型思考')!;
  const control = app.layout(toggle)!;
  expect(control.x).toBeGreaterThan(title.x + title.width);
  expect(control.y).toBeLessThan(title.y + title.height);
  const utility = app.layout('id:utility-model')!;
  expect(control.x + control.width).toBe(utility.x + utility.width);
  expect(app.accessibility(toggle)?.checked).toBe('true');
  for (const strategy of ['default', 'auto']) {
    await app.press(toggle);
    await app.waitUntil(
      () =>
        JSON.parse(app.storage()['vadu.config']).settings.general
          .thinkingStrategy === strategy,
    );
  }
});

test('Windows 开放指针定位和划词设置，不要求 macOS 辅助功能权限', async () => {
  const app = await open('./fixtures/SettingsApp.tsx', {
    width: 960,
    height: 900,
    platform: 'windows',
    storage: { 'vadu.config': JSON.stringify(settingsDocument()) },
  });
  await reopenSettings(app);
  await app.waitFor('id:translate-position-pointer');
  expect(app.enabled('id:selection-translation')).toBe(true);
  await app.press('id:translate-position-pointer');
  await app.waitUntil(
    () =>
      JSON.parse(app.storage()['vadu.config']).settings.general
        .translatePosition === 'pointer',
  );
});
