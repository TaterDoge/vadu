import { expect, open, test } from 'nsh/test';

import { afterCheck, isDue } from '../src/app/updater';
import { defaultUpdater } from '../src/feature/settings/updater';
import { createUpdater } from '../src/feature/updater';
import {
  compareVersion,
  groupChanges,
  pendingReleases,
} from '../src/feature/updater/changelog';
import { reopenSettings } from './fixtures/reopen-settings';
import { settingsDocument } from './fixtures/settings-config';

const release = {
  version: '0.2.0',
  canInstall: true,
  url: 'https://example.org/vadu.zip',
  shell: false,
  notes: '修复问题',
};
const client = {
  shellInfo: () => ({
    version: '0.1.0',
    nshVersion: '0.10.1',
    packages: false,
  }),
  checkForUpdate: async () => release,
  downloadUpdate: async () => {},
  installAndRestart: async () => {
    throw new Error();
  },
};

test('后台忽略已跳过的版本，手动检查可重新下载；下载和安装期间不重复检查', async () => {
  let checks = 0;
  const service = createUpdater(
    {
      ...client,
      checkForUpdate: async () => {
        checks++;
        return release;
      },
    },
    () => ({ ...defaultUpdater, skippedVersion: release.version }),
  );
  await service.check(true);
  expect(service.update()).toBe(null);
  await Promise.all([service.check(), service.check()]);
  expect(checks).toBe(2);
  expect(service.phase()).toBe('available');
  await Promise.all([service.download(), service.check()]);
  expect(service.phase()).toBe('ready');
  await Promise.all([service.install(), service.check()]);
  expect(service.phase()).toBe('ready');
  expect(service.error()).toContain('安装失败');
  expect(checks).toBe(2);
});

test('自动下载需可安装，取消后允许重试，下载完成等待用户确认', async () => {
  let writable = false;
  let attempts = 0;
  const service = createUpdater(
    {
      ...client,
      checkForUpdate: async () => ({ ...release, canInstall: writable }),
      downloadUpdate: async (progress, options) => {
        attempts++;
        progress?.({ received: 123 });
        if (attempts === 1)
          await new Promise<void>((_, reject) =>
            options?.signal?.addEventListener('abort', () =>
              reject(new Error()),
            ),
          );
      },
    },
    () => defaultUpdater,
  );
  await service.check(true);
  await service.download();
  expect(attempts).toBe(0);
  writable = true;
  await service.check();
  const task = service.download();
  expect(service.progress().received).toBe(123);
  service.cancel();
  await task;
  expect(service.phase()).toBe('available');
  expect(service.error()).toBe('');
  await service.check(true);
  expect(service.phase()).toBe('ready');
  expect(attempts).toBe(2);
});

test('后台失败不打扰，手动失败显示提示且允许重试', async () => {
  const service = createUpdater(
    {
      ...client,
      checkForUpdate: async () => {
        throw new Error();
      },
    },
    () => defaultUpdater,
  );
  await service.check(true);
  expect(service.error()).toBe('');
  await service.check();
  expect(service.error()).toContain('检查失败');
  expect(service.canCheck()).toBe(true);
});

test('关于页保存更新偏好，关闭后台检查后仍可手动检查', async () => {
  const config = settingsDocument();
  const app = await open('./fixtures/SettingsApp.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    storage: { 'vadu.config': JSON.stringify(config) },
  });
  await reopenSettings(app);
  await app.press('id:settings-about');
  const saved = () => JSON.parse(app.storage()['vadu.config']).settings.updater;
  await app.waitUntil(() => app.enabled('id:auto-check'));
  await app.press('id:interval-60');
  await app.waitUntil(() => saved().intervalMinutes === 60);
  await app.press('id:auto-download');
  await app.waitUntil(() => saved().autoDownload === false);
  await app.press('id:auto-check');
  await app.waitUntil(() => !saved().autoCheck);
  expect(app.enabled('id:auto-download')).toBe(false);
  expect(app.enabled('id:check-update')).toBe(true);
  await app.press('id:check-update');
  await app.waitFor('text:请在已打包的 Vadu 中检查更新。');
});

test('托盘进入关于，窄窗可查看更新说明和跳过，跳过后清除侧栏标记', async () => {
  const app = await open('./fixtures/SettingsApp.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    storage: { 'vadu.config': JSON.stringify(settingsDocument()) },
  });
  await reopenSettings(app);
  const headerPositions = () => [
    app.layout('id:settings-logo')!.y,
    app.layout('label:Vadu')!.y,
    app.layout('id:settings-sidebar-scroll')!.height,
  ];
  const initialPositions = headerPositions();
  await app.host.send('show-update');
  await app.waitFor('id:settings-about-page');
  await app.waitFor('id:settings-update');
  expect(headerPositions()).toEqual(initialPositions);
  await app.press('id:settings-general');
  await app.waitUntil(() => !app.shows('id:settings-about-page'));
  await app.press('id:settings-update');
  await app.waitFor('id:settings-about-page');
  await app.setViewport(424, 520);
  await app.press('label:查看更新内容');
  await app.waitFor('text:改进翻译窗口');
  expect(app.count('id:notes-directory')).toBe(0);
  await app.press('id:close-notes');
  await app.waitUntil(() => !app.shows('id:update-notes-dialog'));
  await app.press('text:跳过此版本');
  await app.waitUntil(
    () =>
      JSON.parse(app.storage()['vadu.config']).settings.updater
        .skippedVersion !== '',
  );
  await app.setViewport(960, 620);
  expect(app.count('id:settings-update')).toBe(0);
});

test('全量比较跨越十个版本，排除已安装及未来记录，按类型模块聚合且保留版本来源', () => {
  const releases = Array.from({ length: 16 }, (_, i) => ({
    version: `0.1.${i}`,
    changes: [{ type: 'fix', scope: 'ocr', description: `修复 ${i}` }],
  }));
  releases[13].changes.push({
    type: 'security',
    scope: '新增模块',
    description: '安全提示',
  });
  const result = pendingReleases(
    JSON.stringify({ releases }),
    '0.1.1',
    '0.1.13',
  );
  expect(result.length).toBe(12);
  const groups = groupChanges(result);
  expect(groups[0].label).toBe('安全更新');
  expect(groups[0].modules[0].label).toBe('新增模块');
  expect(groups[1].count).toBe(12);
  expect(groups[1].modules[0].items.map((item) => item.version)).toEqual(
    releases
      .slice(2, 14)
      .reverse()
      .map((item) => item.version),
  );
  expect(compareVersion('0.9.9', '0.10.0') < 0).toBe(true);
  expect(() => compareVersion('0.1.09', '0.1.9')).toThrow();
  expect(() =>
    pendingReleases(JSON.stringify({ releases }), '0.1.2', '0.1.16'),
  ).toThrow();
  expect(() =>
    pendingReleases(
      JSON.stringify({ releases: [...releases, releases[0]] }),
      '0.1.2',
      '0.1.13',
    ),
  ).toThrow();
});

test('本地日志离线可读，跨版本目录定位，异常日志不阻止更新', async () => {
  const app = await open('./fixtures/SettingsApp.tsx', {
    clock: {},
    width: 960,
    height: 620,
    platform: 'macos',
    storage: { 'vadu.config': JSON.stringify(settingsDocument()) },
  });
  // 用虚拟时间完成页面切换和弹窗动画，再点击或测量滚动位置。
  async function openNotes() {
    await app.wait(350);
    await app.press('label:查看更新内容');
    await app.wait(350);
  }
  await reopenSettings(app);
  await app.press('id:settings-about');
  await openNotes();
  await app.waitFor('text:当前版本');
  await app.keyboard.press('escape');
  await app.waitUntil(() => !app.shows('id:update-notes-dialog'));
  await app.host.send('show-update');
  await openNotes();
  await app.waitFor('id:notes-directory');
  const first = () => app.layout('id:notes-section-0')!.y;
  const before = first();
  await app.press('label:定位到改进');
  await app.waitUntil(() => first() < before - 30);
  await app.press('id:close-notes');
  await app.waitUntil(() => !app.shows('id:update-notes-dialog'));
  await app.host.send('single-update');
  await openNotes();
  await app.waitFor('text:尚未安装');
  expect(app.count('id:notes-directory')).toBe(0);
  expect(app.count('text:支持快速切换目标语言。')).toBe(0);
  await app.press('id:close-notes');
  await app.waitUntil(() => !app.shows('id:update-notes-dialog'));
  await app.host.send('bad-notes');
  await openNotes();
  await app.waitFor(
    'text:无法完整读取更新记录，请前往发布页面查看。此问题不影响安装更新。',
  );
  await app.press('id:close-notes');
  await app.waitUntil(() => !app.shows('id:update-notes-dialog'));
  expect(app.shows('text:下载更新')).toBe(true);
});

test('启动和设置聚焦立即检查，只有定时器受间隔和失败退避限制', () => {
  const minute = 60000;
  let state = { lastSuccessAt: 0, lastAttemptAt: 0, failures: 0 };
  let now = 1000;
  expect(isDue(state, 'startup', 360, now)).toBe(true);
  state = afterCheck(state, true, now);
  expect(isDue(state, 'startup', 360, now)).toBe(true);
  expect(isDue(state, 'settings', 360, now)).toBe(true);
  expect(isDue(state, 'timer', 360, now + 359 * minute)).toBe(false);
  expect(isDue(state, 'timer', 360, now + 360 * minute)).toBe(true);
  now += 360 * minute;
  for (const delay of [5, 15, 30, 60, 60]) {
    state = afterCheck(state, false, now);
    expect(state.lastSuccessAt).toBe(1000);
    now += delay * minute;
    expect(isDue(state, 'startup', 360, now - 1)).toBe(true);
    expect(isDue(state, 'settings', 360, now - 1)).toBe(true);
    expect(isDue(state, 'timer', 360, now - 1)).toBe(false);
    expect(isDue(state, 'timer', 360, now)).toBe(true);
  }
  state = afterCheck(state, true, now);
  expect(state.failures).toBe(0);
  expect(isDue(state, 'timer', 360, now + 60 * minute)).toBe(false);
  expect(isDue(state, 'timer', 360, now - 1)).toBe(true);
});

test('浮窗更新入口直达关于，下载完成和重新打开设置均不弹通知', async () => {
  const app = await open('./fixtures/SettingsApp.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    clock: {},
    storage: {
      'vadu.config': JSON.stringify(settingsDocument()),
      'vadu.macOnboarding': 'done',
    },
  });
  await reopenSettings(app);
  await app.host.send('show-update');
  await app.waitFor('id:settings-about-page');
  expect(app.shows('id:update-ready')).toBe(false);
  await app.press('id:settings-general');
  await app.wait(400);
  await app.window('main').pressClose();
  await app.host.send('open-translate');
  await app.wait(400);
  await app.waitFor('id:translation-update');
  expect(app.window('main').state()?.visible).toBe(false);
  await app.host.send('download-ready');
  await app.wait(300);
  expect(app.storage()['vadu.updater.notifiedVersion']).toBe(undefined);
  expect(app.shows('id:update-ready')).toBe(false);
  await app.press('id:translation-update');
  await app.waitFor('id:settings-about-page');
  await app.waitFor('text:立即重启并更新');
  expect(app.shows('text:退出时安装')).toBe(false);
  expect(app.shows('id:update-ready')).toBe(false);
  await app.host.send('single-update');
  await app.host.send('download-ready');
  await app.wait(300);
  expect(app.shows('text:立即重启并更新')).toBe(true);
  expect(app.shows('id:update-ready')).toBe(false);
  expect(app.storage()['vadu.updater.notifiedVersion']).toBe(undefined);
});

test('启动与设置每次聚焦立即检查，唤起翻译浮窗不检查，手动检查仍可用', async () => {
  let checks = 0;
  const app = await open('./fixtures/SettingsApp.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    clock: {},
    storage: {
      'vadu.config': JSON.stringify(settingsDocument()),
      'vadu.macOnboarding': 'done',
    },
    modules: {
      'nsh/updater': {
        shellInfo: client.shellInfo(),
        checkForUpdate: () => {
          checks++;
          return null;
        },
      },
    },
  });
  await app.wait(300);
  expect(checks).toBe(1);
  await app.host.send('open-translate');
  await app.host.send('open-translate');
  await app.wait(400);
  expect(checks).toBe(1);
  await reopenSettings(app);
  await app.wait(400);
  expect(checks).toBe(2);
  await app.host.send('open-translate');
  await app.wait(400);
  expect(checks).toBe(2);
  await reopenSettings(app);
  await app.press('id:settings-about');
  await app.wait(400);
  expect(checks).toBe(3);
  await app.press('id:check-update');
  await app.wait(300);
  expect(checks).toBe(4);
});

test('关闭自动检查后启动、定时和开窗均不请求，手动检查仍可用', async () => {
  let checks = 0;
  const config = settingsDocument();
  config.settings.updater.autoCheck = false;
  const app = await open('./fixtures/SettingsApp.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    clock: {},
    storage: {
      'vadu.config': JSON.stringify(config),
      'vadu.macOnboarding': 'done',
    },
    modules: {
      'nsh/updater': {
        shellInfo: client.shellInfo(),
        checkForUpdate: () => {
          checks++;
          return null;
        },
      },
    },
  });
  await app.wait(76000);
  await app.host.send('open-translate');
  await reopenSettings(app);
  await app.press('id:settings-about');
  await app.wait(400);
  expect(checks).toBe(0);
  const detailsY = app.layout('label:查看更新内容')!.y;
  await app.press('id:check-update');
  await app.waitFor('text:已是最新版本');
  expect(checks).toBe(1);
  const version = app.layout('text:版本')!;
  const status = app.layout('text:已是最新版本')!;
  expect(status.x).toBeGreaterThan(version.x + version.width);
  expect(status.y).toBeLessThan(version.y + version.height);
  expect(app.layout('label:查看更新内容')!.y).toBe(detailsY);
});
