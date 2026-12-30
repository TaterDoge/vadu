import { expect, open, test } from 'nsh/test';

import { reopenSettings } from './fixtures/reopen-settings';
import { settingsDocument } from './fixtures/settings-config';

const switchId = 'id:launch-at-login';
const pendingHint =
  'text:已提交登录项注册，需在「系统设置 > 通用 > 登录项」中允许后才生效。';
const failedHint = 'text:无法修改登录项，请稍后重试。';

type Modules = NonNullable<Parameters<typeof open>[1]>['modules'];
type ModuleStubs = NonNullable<Modules>[string];

async function openGeneral(modules: Modules) {
  const app = await open('./fixtures/SettingsApp.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    storage: {
      'vadu.config': JSON.stringify(settingsDocument()),
      'vadu.macOnboarding': 'done',
    },
    modules,
  });
  await reopenSettings(app);
  return app;
}

function releaseModules(desktop: ModuleStubs): Modules {
  return {
    nsh: { appInfo: () => ({ development: false }) },
    'nsh/desktop': desktop,
  };
}

test('进入通用页读取系统登录项状态', async () => {
  let reads = 0;
  const app = await openGeneral(
    releaseModules({
      'Application.launchAtLogin': () => {
        reads++;
        return true;
      },
    }),
  );

  await app.waitUntil(
    () => app.accessibility(switchId)?.checked === 'true' && reads === 1,
  );
});

test('切换登录时启动写入系统，并按读回状态更新开关', async () => {
  let enabled = false;
  const writes: boolean[] = [];
  const app = await openGeneral(
    releaseModules({
      'Application.launchAtLogin': () => enabled,
      'Application.setLaunchAtLogin': (value: boolean) => {
        writes.push(value);
        enabled = value;
      },
    }),
  );
  await app.waitUntil(() => app.enabled(switchId));
  expect(app.accessibility(switchId)?.checked).toBe('false');

  await app.press(switchId);
  await app.waitUntil(
    () => enabled && app.accessibility(switchId)?.checked === 'true',
  );
  expect(writes).toEqual([true]);

  await app.press(switchId);
  await app.waitUntil(
    () => !enabled && app.accessibility(switchId)?.checked === 'false',
  );
  expect(writes).toEqual([true, false]);
});

test('重新显示设置窗口时重新读取系统登录项状态', async () => {
  let enabled = false;
  const app = await open('../tests/fixtures/SettingsSidebar.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    storage: {
      'vadu.config': JSON.stringify(settingsDocument()),
      'vadu.macOnboarding': 'done',
    },
    modules: releaseModules({
      'Application.launchAtLogin': () => enabled,
    }),
  });
  await app.waitFor('id:translation-toolbar >> label:打开设置');
  await app.press('id:translation-toolbar >> label:打开设置');
  await app.waitFor('id:settings-sidebar');
  await app.waitUntil(() => app.enabled(switchId));
  expect(app.accessibility(switchId)?.checked).toBe('false');

  enabled = true;
  await app.window('main').pressClose();
  await app.waitUntil(() => app.window('main').state()?.visible === false);
  await app.host.send('open-translate');
  await app.press('id:translation-toolbar >> label:打开设置');
  await app.waitUntil(() => app.accessibility(switchId)?.checked === 'true');
});

test('切换失败时提示错误并把开关恢复到系统状态', async () => {
  let enabled = true;
  const app = await openGeneral(
    releaseModules({
      'Application.launchAtLogin': () => enabled,
      'Application.setLaunchAtLogin': () => {
        throw { code: 'ERR_ACCESS_DENIED' };
      },
    }),
  );
  await app.waitUntil(
    () =>
      app.accessibility(switchId)?.checked === 'true' && app.enabled(switchId),
  );

  await app.press(switchId);
  await app.waitFor(failedHint);
  expect(app.accessibility(switchId)).toMatchObject({
    checked: 'true',
    disabled: false,
  });
  expect(enabled).toBe(true);
});

test('macOS 等待批准时保留用户选择并说明需在系统设置中允许', async () => {
  let enabled = false;
  const app = await openGeneral(
    releaseModules({
      'Application.launchAtLogin': () => enabled,
      'Application.setLaunchAtLogin': () => {
        // 注册已提交，但系统在用户批准前仍报告未启用。
      },
    }),
  );
  await app.waitUntil(() => app.enabled(switchId));

  await app.press(switchId);
  await app.waitFor(pendingHint);
  expect(app.accessibility(switchId)?.checked).toBe('true');
  expect(app.shows(failedHint)).toBe(false);

  await app.press(switchId);
  await app.waitUntil(() => !app.shows(pendingHint));
  expect(app.accessibility(switchId)?.checked).toBe('false');
});
