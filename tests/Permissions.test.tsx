import { expect, open, test } from 'nsh/test';

import { reopenSettings } from './fixtures/reopen-settings';

const accessibilitySettings =
  'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility';
const screenRecordingSettings =
  'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture';
const waitingHint = 'text:请在系统设置中开启权限，返回后会自动检测。';

async function openPermissions(options: Parameters<typeof open>[1] = {}) {
  const app = await open('./fixtures/SettingsApp.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    ...options,
  });
  await reopenSettings(app);
  await app.press('id:settings-permissions');
  return app;
}

test('系统未弹窗时，两项权限各点击一次即可打开对应设置并轮询', async () => {
  let accessibilityGranted = false;
  let screenRecordingGranted = false;
  let accessibilityRequests = 0;
  let screenRecordingRequests = 0;
  const app = await openPermissions({
    clock: {},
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

  await app.waitFor('id:open-accessibility-settings >> text:前往设置');
  await app.waitFor('id:open-screen-recording-settings >> text:前往设置');
  expect(app.shows('id:permission-accessibility >> text:已授权')).toBe(false);
  expect(app.shows('id:request-accessibility')).toBe(false);
  expect(app.shows('id:recheck-accessibility')).toBe(false);

  await app.press('id:open-accessibility-settings');
  await app.waitUntil(() => accessibilityRequests === 1);
  expect(app.openedUrls()).toEqual([]);
  await app.clock!.fastForward(1500);
  await app.waitFor('id:open-accessibility-settings >> text:等待授权');
  await app.waitFor(waitingHint);
  expect(accessibilityRequests).toBe(1);
  expect(app.accessibility('id:open-accessibility-settings')?.busy).toBe(true);
  expect(app.openedUrls()).toEqual([accessibilitySettings]);

  await app.press('id:open-screen-recording-settings');
  await app.waitUntil(() => screenRecordingRequests === 1);
  await app.clock!.fastForward(1500);
  await app.waitFor('id:open-screen-recording-settings >> text:等待授权');
  expect(screenRecordingRequests).toBe(1);
  expect(app.accessibility('id:open-screen-recording-settings')?.busy).toBe(
    true,
  );
  expect(app.openedUrls()).toEqual([
    accessibilitySettings,
    screenRecordingSettings,
  ]);

  accessibilityGranted = true;
  screenRecordingGranted = true;
  await app.waitFor('id:permission-accessibility >> text:已授权');
  await app.waitFor('id:permission-screen-recording >> text:已授权');
  expect(app.shows('id:open-accessibility-settings')).toBe(false);
  expect(app.shows('id:open-screen-recording-settings')).toBe(false);
  expect(app.shows('id:request-accessibility')).toBe(false);
  expect(app.shows('id:recheck-accessibility')).toBe(false);
});

test('新手引导请求过的权限在设置页直接打开系统设置', async () => {
  let requests = 0;
  const app = await openPermissions({
    modules: {
      'vadu-pointer': {
        'Pointer.accessibilityGranted': false,
        'Pointer.requestAccessibility': () => {
          requests++;
          return false;
        },
      },
    },
  });
  await app.press('id:preview-onboarding');
  await app.waitFor('id:onboarding');
  await app.press('id:open-accessibility-settings');
  await app.waitUntil(() => requests === 1);
  expect(app.openedUrls()).toEqual([]);
  await app.press('id:onboarding-skip');
  await app.waitFor('id:settings-permissions-page');
  await app.press('id:open-accessibility-settings');
  await app.waitFor(waitingHint);
  expect(requests).toBe(1);
  expect(app.openedUrls()).toEqual([accessibilitySettings]);
});

test('未授权就退出，重启后第一次点击直接打开设置，其他权限仍独立请求', async () => {
  let requests = 0;
  let screenRequests = 0;
  const modules = {
    'vadu-pointer': {
      'Pointer.accessibilityGranted': false,
      'Pointer.requestAccessibility': () => {
        requests++;
        return false;
      },
    },
    'vadu-ocr': {
      'ScreenCapture.screenRecordingGranted': false,
      'ScreenCapture.requestScreenRecording': () => {
        screenRequests++;
        return false;
      },
    },
  };
  const app = await openPermissions({ modules, clock: {} });
  await app.press('id:open-accessibility-settings');
  await app.waitUntil(() => requests === 1);
  await app.window('main').pressClose();
  await app.clock!.fastForward(2000);
  expect(app.openedUrls()).toEqual([]);
  const reopened = await openPermissions({
    modules,
    storage: app.storage(),
    clock: {},
  });
  await reopened.press('id:open-accessibility-settings');
  await reopened.waitFor(waitingHint);
  expect(requests).toBe(1);
  expect(reopened.openedUrls()).toEqual([accessibilitySettings]);
  await reopened.press('id:open-screen-recording-settings');
  await reopened.waitUntil(() => screenRequests === 1);
});

test('首次请求后从系统提示返回，检测到授权后只显示已授权', async () => {
  let granted = false;
  const app = await openPermissions({
    modules: {
      'vadu-pointer': {
        'Pointer.accessibilityGranted': () => granted,
        'Pointer.requestAccessibility': false,
      },
    },
  });
  await app.press('id:open-accessibility-settings');
  await app.waitUntil(
    () => app.accessibility('id:open-accessibility-settings')?.busy === true,
  );
  await app.window('main').pressClose();
  granted = true;
  await app.host.send('open-settings');
  await app.waitFor('id:permission-accessibility >> text:已授权');
  expect(app.shows('id:open-accessibility-settings')).toBe(false);
  expect(app.openedUrls()).toEqual([]);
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
  expect(app.shows('id:open-accessibility-settings')).toBe(false);
  await app.press('id:settings-appearance');
  await app.press('id:settings-permissions');
  await app.waitFor('id:permission-accessibility >> text:已授权');
  const beforeFocus = checks;
  await app.window('main').pressClose();
  await app.host.send('open-settings');
  await app.waitUntil(() => checks > beforeFocus);
  await app.wait(50);
  expect(checks - beforeFocus).toBe(1);
});

test('权限检测和请求失败给出提示，等待后自动检测授权', async () => {
  let checkFails = true;
  const app = await openPermissions({
    clock: {},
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
  await app.waitFor('text:无法检测辅助功能权限，请在系统设置中确认授权状态。');
  expect(app.shows('id:permission-accessibility >> text:检测失败')).toBe(false);
  expect(app.shows('text:未授权')).toBe(false);

  await app.press('id:open-accessibility-settings');
  await app.waitFor('text:无法请求辅助功能权限，请在系统设置中手动开启。');
  await app.waitFor('id:open-accessibility-settings >> text:等待授权');
  expect(app.openedUrls()).toEqual([accessibilitySettings]);
  expect(app.shows(waitingHint)).toBe(false);
  expect(app.texts().join(' ')).not.toContain('private');

  checkFails = false;
  await app.waitFor('id:permission-accessibility >> text:已授权');
  expect(app.shows('text:请求失败')).toBe(false);
  expect(app.shows('text:无法请求辅助功能权限，请在系统设置中手动开启。')).toBe(
    false,
  );
});

test('无法打开系统设置时提示手动前往，并结束等待', async () => {
  const app = await openPermissions({
    clock: {},
    modules: {
      'vadu-pointer': {
        'Pointer.accessibilityGranted': () => false,
        'Pointer.requestAccessibility': () => false,
      },
    },
  });
  await app.waitFor('id:open-accessibility-settings');
  await app.failOpenUrls(accessibilitySettings);

  await app.press('id:open-accessibility-settings');
  await app.clock!.fastForward(1500);
  await app.waitFor(
    'text:无法打开系统设置，请手动前往“隐私与安全性 → 辅助功能”。',
  );
  await app.waitFor('id:open-accessibility-settings >> text:前往设置');
  expect(app.accessibility('id:open-accessibility-settings')?.busy).toBe(false);
});

test('等待授权超时后恢复前往设置，不一直显示忙碌', async () => {
  const app = await openPermissions({
    clock: {},
    modules: {
      'vadu-pointer': {
        'Pointer.accessibilityGranted': () => false,
        'Pointer.requestAccessibility': () => false,
      },
    },
  });
  await app.waitFor('id:open-accessibility-settings');
  await app.press('id:open-accessibility-settings');
  await app.clock!.fastForward(1500);
  await app.waitFor('id:open-accessibility-settings >> text:等待授权');

  await app.clock!.fastForward(60_000);
  await app.waitFor('id:open-accessibility-settings >> text:前往设置');
  expect(app.accessibility('id:open-accessibility-settings')?.busy).toBe(false);
});

test('不支持系统权限的平台显示说明，不渲染平台专属入口', async () => {
  const app = await openPermissions({ platform: 'windows' });
  expect(app.shows('id:permission-accessibility')).toBe(false);
  expect(app.shows('id:permission-screen-recording')).toBe(false);
  expect(app.shows('text:当前平台没有需要单独配置的系统权限。')).toBe(true);
});
