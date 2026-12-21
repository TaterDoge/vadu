import { expect, open, type OpenOptions, test } from 'nsh/test';

import type { ProviderProfile } from '../src/feature/settings/providers/config';
import { provider } from './fixtures/provider-config';
import {
  defaultShortcuts,
  freshSettingsDocument,
  settingsDocument,
} from './fixtures/settings-config';

const shortcutInput = 'id:shortcut-toggle-translate-input';
const recordingTip =
  'text:需要包含 ⌘ / Ctrl / Alt 等修饰键，主键可用字母、数字、方向键或标点键等；F1–F24 也可单独使用。';
const providerName = 'id:provider-name';
const providerAddress = 'id:provider-base-url';
const providerKey = 'id:provider-api-key';
const providerModelList = 'id:provider-model-list';
const manualModel = 'label:手动输入模型 ID';
const addModel = 'label:添加模型';
const finish = 'id:onboarding-finish';

function savedGeneral(app: Awaited<ReturnType<typeof open>>) {
  return JSON.parse(app.storage()['vadu.config']).settings.general;
}

function onboardingStorage(profiles: ProviderProfile[] = []) {
  return {
    'vadu.config': JSON.stringify({
      ...freshSettingsDocument(),
      profiles,
    }),
  };
}

async function openOnboarding(options: OpenOptions = {}) {
  const app = await open('./fixtures/SettingsApp.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    ...options,
  });
  await app.host.send('open-settings');
  await app.waitFor('id:onboarding');
  return app;
}

async function openSettings(
  storage: Record<string, string>,
  options: OpenOptions = {},
) {
  const app = await open('./fixtures/SettingsApp.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    storage,
    ...options,
  });
  await app.wait(200);
  expect(app.window('main').state()).toBeNull();
  await app.host.send('open-settings');
  await app.waitFor('id:settings-sidebar');
  return app;
}

async function goToShortcutStep(app: Awaited<ReturnType<typeof open>>) {
  await app.press('id:onboarding-next');
  await app.waitFor(shortcutInput);
}

async function goToProviderStep(app: Awaited<ReturnType<typeof open>>) {
  await goToShortcutStep(app);
  await app.press('id:onboarding-next');
  await app.waitFor('id:onboarding-provider-step');
}

test('全新配置首次启动自动弹出引导，第一步为 macOS 权限', async () => {
  const app = await open('./fixtures/SettingsApp.tsx', { platform: 'macos' });
  await app.waitFor('id:onboarding');
  expect(app.window('main').state()).toMatchObject({
    visible: true,
    focused: true,
  });

  expect(savedGeneral(app).onboardingPending).toBe(true);
  expect(app.shows('id:onboarding-skip')).toBe(true);
  expect(app.layout('id:onboarding')?.clipped).toBe(false);
  expect(app.shows('text:第 1 / 3 步')).toBe(true);
  expect(app.shows('text:按需开启系统权限')).toBe(true);
  expect(app.shows('id:permission-accessibility')).toBe(true);
  expect(app.shows('id:permission-screen-recording')).toBe(true);
  expect(app.shows(shortcutInput)).toBe(false);
  expect(app.shows('id:onboarding-next')).toBe(true);
  expect(app.shows(finish)).toBe(false);
  expect(app.shows('id:onboarding-back')).toBe(false);
});

test('已有配置缺少引导标记时不自动弹窗，打开设置也不显示引导', async () => {
  const storage = { 'vadu.config': JSON.stringify({ settings: {} }) };
  const app = await openSettings(storage);
  expect(app.shows('id:onboarding')).toBe(false);
  expect(app.storage()).toEqual(storage);
});

test('关闭后重开仍停留在当前引导步骤', async () => {
  const app = await openOnboarding();
  await goToShortcutStep(app);
  expect(app.shows('text:第 2 / 3 步')).toBe(true);
  await app.window('main').pressClose();
  expect(app.window('main').state()?.visible).toBe(false);

  await app.host.send('open-settings');
  await app.waitFor(shortcutInput);
  expect(app.shows('id:onboarding')).toBe(true);
  expect(app.shows('text:第 2 / 3 步')).toBe(true);
  expect(app.shows('id:onboarding-back')).toBe(true);
});

test('跳过会保存已做的选择、退出引导，重启后不再显示', async () => {
  const app = await openOnboarding();
  await app.press('id:onboarding-skip');
  await app.waitFor('id:settings-sidebar');
  expect(app.shows('id:onboarding')).toBe(false);
  expect(savedGeneral(app).onboardingPending).toBe(false);

  const restarted = await openSettings(app.storage());
  expect(restarted.shows('id:onboarding')).toBe(false);
  expect(savedGeneral(restarted).onboardingPending).toBe(false);
});

test('录入快捷键实时保存，取消不修改配置，重启后仍待引导', async () => {
  const app = await openOnboarding();
  await goToShortcutStep(app);
  await app.press(shortcutInput);
  expect(app.shows(recordingTip)).toBe(true);
  await app.keyboard.press('mod+shift+k');
  await app.waitUntil(
    () =>
      JSON.parse(app.storage()['vadu.config']).settings.shortcuts[0]
        .keystroke === 'shift+mod+k',
  );
  expect(app.shows(`${shortcutInput} >> text:K`)).toBe(true);
  expect(app.shows(recordingTip)).toBe(false);

  const saved = app.storage();
  await app.press(shortcutInput);
  await app.keyboard.press('escape');
  await app.waitUntil(() => !app.shows(recordingTip));
  expect(app.storage()).toEqual(saved);

  const restarted = await open('./fixtures/SettingsApp.tsx', {
    platform: 'macos',
    storage: app.storage(),
  });
  await restarted.wait(200);
  expect(restarted.window('main').state()).toBeNull();
  await restarted.host.send('open-settings');
  await restarted.waitFor('id:onboarding');
  await goToShortcutStep(restarted);
  expect(savedGeneral(restarted).onboardingPending).toBe(true);
  expect(restarted.shows(`${shortcutInput} >> text:K`)).toBe(true);
  expect(
    JSON.parse(restarted.storage()['vadu.config']).settings.shortcuts[0],
  ).toEqual({ ...defaultShortcuts[0], keystroke: 'shift+mod+k' });
});

test('macOS 权限步骤展示入口，按顺序进入快捷键和已有服务商后完成', async () => {
  const app = await openOnboarding({
    storage: onboardingStorage([provider('ready', '已有服务商')]),
  });
  await app.waitFor('id:permission-accessibility');
  await app.waitFor('id:permission-screen-recording');

  expect(app.shows('text:按需开启系统权限')).toBe(true);
  expect(
    app.shows(
      'text:按需开启后即可使用划词和截图识别，稍后也可以在「设置 → 权限」中调整；只有点击「前往设置」时才会请求授权。',
    ),
  ).toBe(true);
  expect(app.shows('id:request-accessibility')).toBe(false);
  expect(app.shows('id:recheck-accessibility')).toBe(false);
  expect(app.shows(finish)).toBe(false);
  expect(app.shows('id:onboarding-next')).toBe(true);
  expect(app.shows('id:onboarding-back')).toBe(false);

  // 真实系统可能已经授权：已授权时显示徽章，否则只显示前往设置。
  await app.waitUntil(
    () =>
      app.shows('id:permission-accessibility >> text:已授权') ||
      app.shows('id:open-accessibility-settings >> text:前往设置'),
  );
  const accessibilityGranted = app.shows(
    'id:permission-accessibility >> text:已授权',
  );
  expect(app.shows('id:open-accessibility-settings')).toBe(
    !accessibilityGranted,
  );
  expect(app.shows('id:request-accessibility')).toBe(false);
  expect(app.shows('id:recheck-accessibility')).toBe(false);

  await goToShortcutStep(app);
  expect(app.shows('text:第 2 / 3 步')).toBe(true);
  expect(app.shows('id:onboarding-back')).toBe(true);
  await app.press('id:onboarding-next');
  await app.waitFor('id:onboarding-provider-step');
  expect(app.shows('text:第 3 / 3 步')).toBe(true);
  expect(app.shows('text:配置翻译服务')).toBe(true);
  await app.waitFor('id:onboarding-provider-ready');
  expect(app.enabled(finish)).toBe(true);

  await app.press('id:onboarding-back');
  await app.waitFor(shortcutInput);
  expect(app.shows('text:第 2 / 3 步')).toBe(true);

  await app.press('id:onboarding-next');
  await app.waitFor('id:onboarding-provider-step');
  await app.press(finish);
  await app.waitFor('id:settings-sidebar');
  expect(savedGeneral(app).onboardingPending).toBe(false);

  const restarted = await openSettings(app.storage());
  expect(restarted.shows('id:onboarding')).toBe(false);
});

test('没有权限步骤的平台从快捷键开始，服务商没有模型时不能完成', async () => {
  const app = await openOnboarding({ platform: 'windows' });
  expect(app.shows('text:第 1 / 2 步')).toBe(true);
  expect(app.shows('text:随时唤起 Vadu')).toBe(true);
  expect(app.shows(shortcutInput)).toBe(true);
  expect(app.shows('id:permission-accessibility')).toBe(false);
  expect(app.shows(finish)).toBe(false);

  await app.press('id:onboarding-next');
  await app.waitFor('id:onboarding-provider-step');
  expect(app.shows('text:第 2 / 2 步')).toBe(true);
  expect(app.shows('text:配置翻译服务')).toBe(true);
  expect(app.shows('id:onboarding-provider-required')).toBe(true);
  expect(app.enabled(finish)).toBe(false);
  await expect(app.press(finish)).rejects.toMatchObject({
    code: 'ERR_NSH_TEST_DISABLED',
  });

  await app.press('id:onboarding-skip');
  await app.waitFor('id:settings-sidebar');
  expect(savedGeneral(app).onboardingPending).toBe(false);
});

test('引导内新增服务商、手动添加模型并启用后可以完成', async () => {
  const app = await openOnboarding({ height: 900 });
  await goToProviderStep(app);
  await app.waitFor(providerName);
  expect(app.shows('id:providers-empty')).toBe(false);
  expect(app.shows('text:第 3 / 3 步')).toBe(true);
  expect(app.shows('id:onboarding-provider-required')).toBe(true);
  expect(app.enabled(finish)).toBe(false);

  await app.type(providerName, '新服务商');
  await app.type(providerAddress, 'https://example.com/v1');
  // 先手动添加模型，再填写密钥，避免在引导中请求模型列表。
  await app.press(providerModelList);
  await app.type(manualModel, 'custom-model');
  await app.press(addModel);
  await app.press('label:完成选择');
  await app.waitUntil(() => !app.shows('label:管理模型'));
  await app.type(providerKey, 'fake-onboarding-key');
  await app.press('label:新增服务商');
  await app.waitFor('label:新服务商，已启用');
  await app.waitFor('id:onboarding-provider-ready');
  expect(app.shows('id:onboarding-provider-required')).toBe(false);
  expect(app.enabled(finish)).toBe(true);

  const stored = app.storage();
  const [profile] = JSON.parse(stored['vadu.config']).profiles;
  expect(profile).toMatchObject({
    name: '新服务商',
    baseUrl: 'https://example.com/v1',
    model: ['custom-model'],
    enabled: true,
  });
  expect(JSON.parse(stored[`vadu.secret.${profile.id}`])).toEqual({
    base_url: 'https://example.com/v1',
    key: 'fake-onboarding-key',
  });
  expect(stored['vadu.config']).not.toContain('fake-onboarding-key');

  await app.press(finish);
  await app.waitFor('id:settings-sidebar');
  expect(app.shows('id:onboarding')).toBe(false);
  expect(savedGeneral(app).onboardingPending).toBe(false);
});

test('存在服务商但没有启用带模型的配置时不能完成，可以跳过', async () => {
  const app = await openOnboarding({
    storage: onboardingStorage([
      provider('empty', '没有模型', { model: [] }),
      provider('disabled', '已停用', { model: ['demo-model'], enabled: false }),
    ]),
  });
  await goToProviderStep(app);
  await app.waitFor('id:onboarding-provider-required');
  expect(app.enabled(finish)).toBe(false);
  await expect(app.press(finish)).rejects.toMatchObject({
    code: 'ERR_NSH_TEST_DISABLED',
  });

  await app.press('id:onboarding-skip');
  await app.waitFor('id:settings-sidebar');
  expect(savedGeneral(app).onboardingPending).toBe(false);
});

test('开发预览从权限页进入和退出，不修改待引导标记', async () => {
  const storage = {
    'vadu.config': JSON.stringify(settingsDocument()),
  };
  const app = await openSettings(storage);
  await app.press('id:settings-permissions');
  await app.waitFor('id:preview-onboarding');
  await app.press('id:preview-onboarding');
  await app.waitFor('id:onboarding');
  expect(app.shows('text:第 1 / 3 步')).toBe(true);

  await app.press('id:onboarding-skip');
  await app.waitFor('id:settings-sidebar');
  expect(app.storage()).toEqual(storage);
  expect(savedGeneral(app).onboardingPending).toBe(false);
});

test('窄小窗口保留底部操作，切换步骤后滚动回顶部，服务商区有界', async () => {
  const app = await openOnboarding({
    width: 420,
    height: 360,
    storage: onboardingStorage([provider('ready', '已启用服务商')]),
  });
  expect(app.layout('id:onboarding-skip')?.clipped).toBe(false);
  expect(app.layout('id:onboarding-next')?.clipped).toBe(false);
  const scroll = app.layout('id:onboarding-scroll')!;
  expect(scroll.height).toBeGreaterThan(0);

  await app.scroll('id:onboarding-scroll', 600);
  await app.press('id:onboarding-next');
  await app.waitFor(shortcutInput);
  expect(app.shows('text:第 2 / 3 步')).toBe(true);
  const input = app.layout(shortcutInput)!;
  const updated = app.layout('id:onboarding-scroll')!;
  expect(input.y).toBeGreaterThanOrEqual(updated.y);
  expect(input.y).toBeLessThan(updated.y + updated.height);
  expect(app.layout('id:onboarding-next')?.clipped).toBe(false);

  await app.press('id:onboarding-next');
  await app.waitFor('id:onboarding-provider-step');
  const providerStep = app.layout('id:onboarding-provider-step')!;
  expect(providerStep.height).toBeGreaterThan(0);
  expect(app.layout('id:provider-editor-scroll')?.height).toBeGreaterThan(0);
  expect(app.layout(finish)?.clipped).toBe(false);
});

test('420x360 新用户直接显示服务商表单，可滚动到保存按钮', async () => {
  const app = await openOnboarding({ width: 420, height: 360 });
  await goToProviderStep(app);
  await app.waitFor(providerName);
  expect(app.shows('id:providers-empty')).toBe(false);
  expect(app.layout(providerName)?.clipped).toBe(false);

  const editor = app.layout('id:provider-editor-scroll')!;
  expect(editor.height).toBeGreaterThan(0);
  const initialY = app.layout(providerName)!.y;
  await app.scroll('id:provider-editor-scroll', 800);
  expect(app.layout(providerName)!.y).toBeLessThan(initialY);
  expect(app.layout('label:新增服务商')?.clipped).toBe(false);
});

test('权限步骤暂停失焦隐藏，进入下一步后恢复', async () => {
  const app = await open('./fixtures/SettingsSidebar.tsx', {
    platform: 'macos',
    host: {},
  });
  const main = app.window('main');
  await app.waitFor('id:translation-toolbar >> label:打开设置');
  await app.press('id:translation-toolbar >> label:打开设置');
  await app.waitFor('id:permission-accessibility');

  await app.host.send('open-translate');
  await app.wait(200);
  expect(main.state()).toMatchObject({ visible: true, focused: false });

  await app.host.send('open-settings');
  await app.waitUntil(() => main.state()?.focused === true);
  await app.press('id:onboarding-next');
  await app.waitFor(shortcutInput);
  await app.host.send('open-translate');
  await app.waitUntil(() => main.state()?.visible === false);
});

test('工具专用服务商不满足翻译就绪条件，不能完成引导', async () => {
  const app = await openOnboarding({
    storage: onboardingStorage([
      provider('tool', '工具专用', {
        model: ['tool-model'],
        translationEnabled: false,
      }),
    ]),
  });
  await goToProviderStep(app);
  await app.waitFor('id:onboarding-provider-required');
  expect(app.shows('id:onboarding-provider-ready')).toBe(false);
  expect(app.enabled(finish)).toBe(false);
  await expect(app.press(finish)).rejects.toMatchObject({
    code: 'ERR_NSH_TEST_DISABLED',
  });
});

test('存储配额不足时提示错误并进入设置，保留待引导标记', async () => {
  const config = JSON.stringify(freshSettingsDocument());
  const storage = {
    'vadu.config': config,
    padding: 'x'.repeat(
      5 * 1024 * 1024 - 'padding'.length - 'vadu.config'.length - config.length,
    ),
  };
  const app = await openOnboarding({ storage });
  expect(savedGeneral(app).onboardingPending).toBe(true);

  await app.press('id:onboarding-skip');
  await app.waitFor('text:配置存储空间不足，修改未保存。');
  await app.waitFor('id:settings-sidebar');
  expect(app.shows('id:onboarding')).toBe(false);
  expect(app.storage()).toEqual(storage);
  expect(savedGeneral(app).onboardingPending).toBe(true);
});

const packagedModules = {
  nsh: { appInfo: () => ({ development: false }) },
  'vadu-pointer': { 'Dock.useBundleIcon': () => true },
};

test('macOS 安装版首次启动独立引导，跳过后重启和聚焦搜索均保持静默', async () => {
  const config = JSON.stringify(settingsDocument());
  const options = {
    platform: 'macos' as const,
    modules: packagedModules,
    clock: {},
  };
  const app = await open('../App.tsx', {
    ...options,
    storage: { 'vadu.config': config },
  });
  await app.reopen();
  await app.waitFor('id:onboarding');
  await app.press('id:onboarding-skip');
  await app.waitFor('id:settings-sidebar');
  expect(app.storage()['vadu.config']).toBe(config);
  await app.window('main').pressClose();
  await app.reopen();
  await app.wait(200);
  expect(app.window('main').state()?.visible).toBe(false);
  const restart = await open('./fixtures/SettingsApp.tsx', {
    ...options,
    storage: app.storage(),
  });
  await restart.wait(200);
  await restart.reopen();
  await restart.wait(200);
  expect(restart.window('main').state()).toBeNull();
  await restart.host.send('open-settings');
  await restart.waitFor('id:settings-sidebar');
});

test('macOS 安装版首次通过链接启动保留翻译浮窗，普通启动仍显示引导', async () => {
  const options = {
    platform: 'macos' as const,
    modules: packagedModules,
    clock: {},
  };
  const app = await open('../App.tsx', {
    ...options,
    urlScheme: 'vadu://translate?text=hello',
  });
  await app.waitFor('id:translation-source-input');
  await app.wait(200);
  expect(app.window('main').state()).toBeNull();
  const restart = await open('../App.tsx', {
    ...options,
    storage: app.storage(),
  });
  await restart.waitFor('id:onboarding');
  const resume = await open('./fixtures/SettingsApp.tsx', {
    ...options,
    storage: restart.storage(),
  });
  await resume.wait(200);
  expect(resume.window('main').state()).toBeNull();
  await resume.host.send('open-settings');
  await resume.waitFor('id:onboarding');
});
