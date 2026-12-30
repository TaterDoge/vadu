import { expect, open, test } from 'nsh/test';

import { reopenSettings } from './fixtures/reopen-settings';
import { settingsDocument } from './fixtures/settings-config';

test('设置窗口向翻译浮窗交接焦点后，延迟检查不会隐藏窗口', async () => {
  const app = await open('./fixtures/SettingsApp.tsx', {
    platform: 'macos',
    host: {},
    clock: {},
    storage: { 'vadu.config': JSON.stringify(settingsDocument()) },
  });
  await reopenSettings(app);
  await app.host.send('open-translate');
  await app.clock!.fastForward(200);
  expect(app.window('translate').state()).toMatchObject({
    visible: true,
    focused: true,
  });
  expect(app.window('main').state()).toMatchObject({
    visible: true,
    focused: false,
  });
});

test('设置窗口快速重开时取消上次失焦的延迟隐藏', async () => {
  const app = await open('./fixtures/SettingsApp.tsx', {
    platform: 'macos',
    clock: {},
  });
  const main = app.window('main');
  await reopenSettings(app);
  await main.pressClose();
  expect(main.state()?.visible).toBe(false);

  await app.host.send('open-settings');
  // 让重开请求和上次失焦的隐藏检查在同一帧到期。
  await app.clock!.fastForward(150);
  expect(main.state()).toMatchObject({ visible: true, focused: true });
});

test('已有配置启动不显示设置窗口，托盘聚焦后保留分类', async () => {
  const app = await open('./fixtures/SettingsApp.tsx', {
    width: 1200,
    height: 800,
    platform: 'macos',
    host: {},
    storage: { 'vadu.config': JSON.stringify(settingsDocument()) },
  });
  const main = app.window('main');

  await app.wait(200);
  expect(main.state()).toBeNull();

  await reopenSettings(app);
  expect(main.state()).toMatchObject({ visible: true, focused: true });
  await app.press('id:settings-appearance');

  for (let round = 0; round < 2; round += 1) {
    await main.pressClose();
    expect(main.state()).toMatchObject({ visible: false });
    await reopenSettings(app);
    expect(main.state()).toMatchObject({ visible: true, focused: true });
    expect(app.count('label:外观')).toBe(2);
  }
});
