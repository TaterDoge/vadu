import { expect, open, test } from 'nsh/test';

const requestNotice =
  'text:已请求系统授权。若没有看到提示，请打开系统设置手动开启；授权后可能需要重启应用。';

test('通用页保存浮窗位置，授权后重新聚焦会清除旧提示', async () => {
  let granted = false;
  const app = await open('../App.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    modules: {
      'vadu-pointer': {
        'Pointer.accessibilityGranted': () => granted,
        'Pointer.requestAccessibility': false,
      },
    },
  });
  await app.reopen();
  await app.press('id:settings-general');
  await app.waitFor('text:未授权');
  await app.press('id:translate-position-pointer');
  await app.waitUntil(
    () =>
      JSON.parse(app.storage()['vadu.config']).settings.general
        .translatePosition === 'pointer',
  );

  await app.press('id:request-accessibility');
  await app.waitFor(requestNotice);
  await app.press('id:open-accessibility-settings');
  expect(app.openedUrls()).toEqual([
    'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility',
  ]);

  const main = app.window('main');
  await main.pressClose();
  granted = true;
  await app.reopen();
  await app.waitFor('text:已授权');
  expect(app.shows(requestNotice)).toBe(false);
  expect(app.shows('id:request-accessibility')).toBe(false);
  expect(app.shows('id:recheck-accessibility')).toBe(true);
});

test('权限检测与请求出错时分别提示，可重新检测恢复', async () => {
  let checkFails = true;
  const app = await open('../App.tsx', {
    platform: 'macos',
    modules: {
      'vadu-pointer': {
        'Pointer.accessibilityGranted': () => {
          if (checkFails) throw new Error('private detection failure');
          return true;
        },
        'Pointer.requestAccessibility': () => {
          throw new Error('private request failure');
        },
      },
    },
  });
  await app.reopen();
  await app.waitFor('text:检测失败');
  expect(app.shows('text:未授权')).toBe(false);
  await app.press('id:request-accessibility');
  await app.waitFor('text:无法请求辅助功能权限，请重试或打开系统设置。');
  expect(app.shows(requestNotice)).toBe(false);
  expect(app.texts().join(' ')).not.toContain('private');

  checkFails = false;
  await app.press('id:recheck-accessibility');
  await app.waitFor('text:已授权');
  expect(app.shows('text:请求失败')).toBe(false);
});
