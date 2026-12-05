import { expect, open, test } from 'nsh/test';

import { settingsDocument } from './fixtures/settings-config';

test('通用页保存划词开关、排除语言、最小长度和点击模式', async () => {
  const config = settingsDocument();
  const app = await open('../App.tsx', {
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
  await app.reopen();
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

test('通用页保存默认和第二目标语言', async () => {
  const app = await open('../App.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    storage: { 'vadu.config': JSON.stringify(settingsDocument()) },
  });
  const general = () =>
    JSON.parse(app.storage()['vadu.config']).settings.general;

  await app.reopen();
  await app.press('id:default-target-language');
  await app.press('text:日语');
  await app.waitUntil(() => general().defaultTargetLanguage === 'ja');
  await app.press('id:second-target-language');
  await app.press('text:韩语');
  await app.waitUntil(() => general().secondTargetLanguage === 'ko');
  expect(general()).toMatchObject({
    defaultTargetLanguage: 'ja',
    secondTargetLanguage: 'ko',
  });
});

test('通用页保存浮窗位置', async () => {
  const app = await open('../App.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
  });
  await app.reopen();
  await app.press('id:settings-general');
  await app.press('id:translate-position-pointer');
  await app.waitUntil(
    () =>
      JSON.parse(app.storage()['vadu.config']).settings.general
        .translatePosition === 'pointer',
  );
});
