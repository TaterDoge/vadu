import { expect, open, test } from 'nsh/test';

import { settingsDocument } from './fixtures/settings-config';

test('取消 JSON 导入和导出后设置窗口保有焦点', async () => {
  const app = await open('./fixtures/SettingsSidebar.tsx', {
    platform: 'macos',
    width: 960,
    height: 620,
    storage: { 'vadu.config': JSON.stringify(settingsDocument()) },
  });
  const openSettings = 'id:translation-toolbar >> label:打开设置';
  await app.waitFor(openSettings);
  await app.press(openSettings);
  await app.waitFor('id:settings-backup');
  await app.press('id:settings-backup');

  const settings = app.window('main');
  for (const action of ['import', 'export']) {
    const button = `id:backup-${action}`;
    await app.waitUntil(() => app.enabled(button));
    await app.press(button);
    if (action === 'export') {
      await app.waitFor('id:backup-confirm');
      await app.press('id:backup-confirm');
    }
    await app.waitUntil(
      () => app.enabled(button) || settings.state()?.focused === false,
    );
    // 无界面驱动会自动取消文件面板。原生驱动等面板取得焦点后按 Escape。
    if (!app.enabled(button)) await app.keyboard.press('escape');
    await app.waitUntil(() => app.enabled(button));

    // 面板关闭动画结束后还可能失焦，检查窗口最终的可见性与键盘焦点。
    await app.wait(900);
    expect(settings.state()).toMatchObject({ visible: true, focused: true });
  }

  await app.host.send('focus-other-window');
  await app.waitUntil(() => settings.state()?.visible === false);
});
