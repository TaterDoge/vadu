import { expect, open, test } from 'nsh/test';

import { reopenSettings } from './fixtures/reopen-settings';

const requestNotice =
  'text:已请求系统授权。若没有看到提示，请打开系统设置手动开启；授权后可能需要重启应用。';

async function openPermissions(options: Parameters<typeof open>[1] = {}) {
  const app = await open('../App.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    ...options,
  });
  await reopenSettings(app);
  await app.press('id:settings-permissions');
  return app;
}

test('权限中心统一管理辅助功能和屏幕录制授权', async () => {
  let accessibilityGranted = false;
  let screenRecordingGranted = false;
  let accessibilityRequests = 0;
  let screenRecordingRequests = 0;
  const app = await openPermissions({
    modules: {
      'vadu-pointer': {
        'Pointer.accessibilityGranted': () => accessibilityGranted,
        'Pointer.requestAccessibility': () => {
          accessibilityRequests++;
          return false;
        },
      },
      'vadu-ocr': {
        'ScreenCapture.screenRecordingGranted': () => screenRecordingGranted,
        'ScreenCapture.requestScreenRecording': () => {
          screenRecordingRequests++;
          return false;
        },
      },
    },
  });

  await app.waitFor('id:permission-accessibility >> text:未授权');
  await app.waitFor('id:permission-screen-recording >> text:未授权');
  await app.press('id:request-accessibility');
  await app.waitFor(requestNotice);
  expect(accessibilityRequests).toBe(1);
  await app.press('id:open-accessibility-settings');
  await app.press('id:request-screen-recording');
  await app.waitFor(requestNotice);
  expect(screenRecordingRequests).toBe(1);
  await app.press('id:open-screen-recording-settings');
  expect(app.openedUrls()).toEqual([
    'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility',
    'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture',
  ]);

  accessibilityGranted = true;
  screenRecordingGranted = true;
  await app.press('id:recheck-accessibility');
  await app.waitFor('id:permission-accessibility >> text:已授权');
  await app.press('id:recheck-screen-recording');
  await app.waitFor('id:permission-screen-recording >> text:已授权');
  expect(app.shows('id:request-accessibility')).toBe(false);
  expect(app.shows('id:request-screen-recording')).toBe(false);
});

test('离开权限页后清理焦点监听，重新进入后只注册一次', async () => {
  let checks = 0;
  const app = await openPermissions({
    modules: {
      'vadu-pointer': {
        'Pointer.accessibilityGranted': () => {
          checks++;
          return true;
        },
      },
    },
  });
  await app.waitFor('id:permission-accessibility >> text:已授权');
  await app.press('id:settings-appearance');
  await app.press('id:settings-permissions');
  await app.waitFor('id:permission-accessibility >> text:已授权');
  const beforeFocus = checks;
  await app.window('main').pressClose();
  await app.reopen();
  await app.waitUntil(() => checks > beforeFocus);
  await app.wait(50);
  expect(checks - beforeFocus).toBe(1);
});

test('权限检测与请求失败分别提示，错误正文不泄露', async () => {
  let checkFails = true;
  const app = await openPermissions({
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
  await app.waitFor('id:permission-accessibility >> text:检测失败');
  expect(app.shows('text:未授权')).toBe(false);
  await app.press('id:request-accessibility');
  await app.waitFor('text:无法请求辅助功能权限，请重试或打开系统设置。');
  expect(app.shows(requestNotice)).toBe(false);
  expect(app.texts().join(' ')).not.toContain('private');

  checkFails = false;
  await app.press('id:recheck-accessibility');
  await app.waitFor('id:permission-accessibility >> text:已授权');
  expect(app.shows('text:请求失败')).toBe(false);
});

test('不支持系统权限的平台显示说明，不渲染平台专属入口', async () => {
  const app = await openPermissions({ platform: 'windows' });
  expect(app.shows('id:permission-accessibility')).toBe(false);
  expect(app.shows('id:permission-screen-recording')).toBe(false);
  expect(app.shows('text:当前平台没有需要单独配置的系统权限。')).toBe(true);
});
