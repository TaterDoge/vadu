import { expect, open, test } from 'nsh/test';

import config from './nsh.json';
import { reopenSettings } from './tests/fixtures/reopen-settings';
import { settingsDocument } from './tests/fixtures/settings-config';

const versionSelector = `text:v${config.version}`;

test('侧栏显示品牌与八个分类，切换时不显示公共标题与说明', async () => {
  const app = await open('./tests/fixtures/SettingsApp.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
  });
  await reopenSettings(app);

  expect(app.layout('id:settings-sidebar')?.width).toBe(216);
  expect(app.shows('label:折叠侧栏')).toBe(true);
  expect(app.shows('id:settings-logo')).toBe(true);
  const expandedLogo = app.layout('id:settings-logo')!;
  const name = app.layout('text:vadu')!;
  const version = app.layout(versionSelector)!;
  expect(name.x).toBeGreaterThan(expandedLogo.x + expandedLogo.width);
  expect(version.x).toBe(name.x);
  expect(version.y).toBeGreaterThan(name.y);
  expect(app.count('text:有新版本')).toBe(0);
  expect(app.count('text:管理面板')).toBe(0);
  expect(app.shows('label:设置分类')).toBe(true);
  expect(app.count('label:通用')).toBe(2);
  expect(app.count('text:应用偏好设置尚未迁移。')).toBe(0);
  expect(app.count('text:设置项业务尚未迁移，暂不可编辑。')).toBe(0);
  const sidebar = app.layout('id:settings-sidebar-scroll')!;
  let previousY = sidebar.y;
  const content = app.layout('id:settings-content')!;
  for (const [id, label] of [
    ['general', '通用'],
    ['providers', '服务商'],
    ['prompts', '提示词'],
    ['shortcuts', '快捷键'],
    ['appearance', '外观'],
    ['permissions', '权限'],
    ['backup', '备份恢复'],
    ['about', '关于'],
  ]) {
    expect(app.count(`id:settings-${id}`)).toBe(1);
    expect(app.shows(`label:${label}`)).toBe(true);
    expect(app.shows(`id:settings-${id} >> text:${label}`)).toBe(true);
    const row = app.layout(`id:settings-${id}`)!;
    expect(row.y).toBeGreaterThan(previousY);
    previousY = row.y;
    const leftInset = row.x - sidebar.x;
    expect(leftInset).toBeGreaterThan(0);
    expect(content.x - (row.x + row.width)).toBe(leftInset);
  }

  for (const [id, label] of [
    ['permissions', '权限'],
    ['providers', '服务商'],
    ['appearance', '外观'],
    ['shortcuts', '快捷键'],
    ['prompts', '提示词'],
    ['backup', '备份恢复'],
    ['about', '关于'],
    ['general', '通用'],
  ]) {
    await app.press(`id:settings-${id}`);
    expect(app.count(`label:${label}`)).toBe(2);
    expect(app.count(`id:settings-${id} >> text:${label}`)).toBe(1);
    expect(app.count(`id:settings-router >> text:${label}`)).toBe(0);
    expect(app.count('text:设置项业务尚未迁移，暂不可编辑。')).toBe(0);
    expect(app.count('id:settings-shortcuts-page')).toBe(
      id === 'shortcuts' ? 1 : 0,
    );
    expect(app.count('id:settings-content')).toBe(1);
    expect(app.layout('id:settings-content')!.y).toBe(
      app.layout('id:settings-router')!.y,
    );
  }
  await app.press('id:settings-general');
  // 原生驱动无历史时空操作，headless 则报告无可返回页面。
  await app.back().catch((error) => {
    expect(error).toMatchObject({ code: 'ERR_NSH_TEST_NO_BACK' });
  });
  expect(app.count('label:通用')).toBe(2);
});

test('先打开翻译浮窗，默认宽度的设置侧栏仍展开', async () => {
  const app = await open('./tests/fixtures/SettingsSidebar.tsx', {
    platform: 'macos',
    storage: { 'vadu.config': JSON.stringify(settingsDocument()) },
  });
  const settings = app.window('main');
  await app.waitFor('id:translation-toolbar >> label:打开设置');
  expect(settings.state()).toBeNull();
  expect(app.window('translate').state()?.contentBounds.size.width).toBe(480);

  await app.press('id:translation-toolbar >> label:打开设置');
  await app.waitFor('id:settings-sidebar');
  expect(settings.state()?.contentBounds.size.width).toBe(960);
  expect(app.layout('id:settings-sidebar')?.width).toBe(216);
  expect(app.shows('id:settings-general >> text:通用')).toBe(true);
});

test('设置窗口失焦后隐藏，重新打开保留当前分类', async () => {
  const app = await open('./tests/fixtures/SettingsSidebar.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    storage: { 'vadu.config': JSON.stringify(settingsDocument()) },
  });
  const settings = app.window('main');
  await app.waitFor('id:translation-toolbar >> label:打开设置');
  await app.press('id:translation-toolbar >> label:打开设置');
  await app.waitFor('id:settings-sidebar');
  await app.press('id:settings-shortcuts');
  expect(settings.state()).toMatchObject({ visible: true, focused: true });

  await app.host.send('open-translate');
  await app.waitUntil(() => settings.state()?.visible === false);
  expect(settings.state()).toMatchObject({ focused: false, minimized: false });

  await reopenSettings(app);
  expect(settings.state()).toMatchObject({ visible: true, focused: true });
  expect(app.shows('id:settings-shortcuts-page')).toBe(true);
});

test('快捷键分类挂载独立页面，切换后不残留内容', async () => {
  const app = await open('./tests/fixtures/SettingsApp.tsx', {
    width: 1200,
    height: 800,
    platform: 'macos',
  });
  await reopenSettings(app);

  expect(app.count('id:settings-shortcuts-page')).toBe(0);
  await app.press('id:settings-shortcuts');
  expect(app.shows('id:settings-shortcuts-page')).toBe(true);
  expect(app.shows('text:全局快捷键')).toBe(true);
  expect(app.shows('text:局内快捷键')).toBe(true);
  for (const id of ['toggle-translate', 'open-settings', 'pin-translate']) {
    expect(app.count(`id:shortcut-${id}`)).toBe(1);
    const selector = `id:shortcut-${id}-enabled`;
    expect(app.accessibility(selector)).toMatchObject({
      checked: 'true',
      disabled: id !== 'toggle-translate',
    });
  }
  for (const [id, keys] of [
    ['toggle-translate', ['点击录入']],
    ['open-settings', ['⌘', ',']],
    ['pin-translate', ['⌘', 'P']],
  ] as const) {
    expect(app.enabled(`id:shortcut-${id}-input`)).toBe(
      id === 'toggle-translate',
    );
    for (const key of keys) {
      expect(app.shows(`id:shortcut-${id} >> text:${key}`)).toBe(true);
    }
  }
  expect(app.enabled('label:重置唤起翻译浮窗快捷键')).toBe(true);
  expect(app.count('label:重置浮窗内打开设置快捷键')).toBe(0);
  expect(app.count('label:重置浮窗内切换固定窗口快捷键')).toBe(0);
  expect(app.count('id:settings-content')).toBe(1);

  await app.press('id:settings-general');
  expect(app.count('label:通用')).toBe(2);
  expect(app.count('id:settings-shortcuts-page')).toBe(0);

  await app.press('id:settings-shortcuts');
  expect(app.count('id:settings-shortcuts-page')).toBe(1);
});

test('首次手动折叠和窄窗口自动折叠时，侧栏图标与切换按钮均居中', async () => {
  const app = await open('./tests/fixtures/SettingsApp.tsx', {
    width: 960,
    height: 800,
    platform: 'macos',
  });
  await reopenSettings(app);
  const collapsedWidth = 72;
  const expandedWidth = 216;
  const assertCollapsed = () => {
    const sidebar = app.layout('id:settings-sidebar')!;
    const content = app.layout('id:settings-content')!;
    expect(sidebar.width).toBe(collapsedWidth);
    expect(content.x).toBe(sidebar.x + sidebar.width);
    expect(app.count('text:vadu')).toBe(0);
    expect(app.count(versionSelector)).toBe(0);
    const center = (sidebar.x + content.x) / 2;
    for (const [id, label] of [
      ['general', '通用'],
      ['permissions', '权限'],
      ['providers', '服务商'],
      ['appearance', '外观'],
      ['shortcuts', '快捷键'],
      ['prompts', '提示词'],
      ['backup', '备份恢复'],
      ['about', '关于'],
    ]) {
      const selector = `id:settings-${id}`;
      expect(app.count(`${selector} >> text:${label}`)).toBe(0);
      expect(app.shows(`label:${label}`)).toBe(true);
      const row = app.layout(selector)!;
      expect(row.clipped).toBe(false);
      expect(row.width).toBe(row.height);
      expect(Math.abs(row.x + row.width / 2 - center)).toBeLessThanOrEqual(1);
    }
    const logo = app.layout('id:settings-logo')!;
    expect(logo.clipped).toBe(false);
    expect(Math.abs(logo.x + logo.width / 2 - center)).toBeLessThanOrEqual(1);
    const toggle = app.layout('label:展开侧栏')!;
    expect(toggle.clipped).toBe(false);
    expect(toggle.x + toggle.width / 2).toBe(center);
  };

  expect(app.layout('id:settings-sidebar')!.width).toBe(expandedWidth);
  await app.press('label:折叠侧栏');
  assertCollapsed();
  await app.press('label:展开侧栏');

  await app.setViewport(560, 800);
  await app.waitFor('label:展开侧栏');
  assertCollapsed();
  await app.press('label:展开侧栏');
  const expandedSidebar = app.layout('id:settings-sidebar')!;
  const expandedToggle = app.layout('label:折叠侧栏')!;
  expect(expandedSidebar.width).toBe(expandedWidth);
  expect(expandedToggle.x + expandedToggle.width).toBe(
    expandedSidebar.x + expandedSidebar.width - 12,
  );
  expect(app.layout('id:settings-content')!.x).toBe(
    expandedSidebar.x + expandedSidebar.width,
  );
  expect(app.shows('id:settings-logo')).toBe(true);
  expect(app.shows('id:settings-general >> text:通用')).toBe(true);
  await app.setViewport(700, 800);
  expect(app.layout('id:settings-sidebar')!.width).toBe(expandedWidth);
  await app.setViewport(0, 800);
  await app.setViewport(700, 800);
  expect(app.layout('id:settings-sidebar')!.width).toBe(expandedWidth);

  await app.press('label:折叠侧栏');
  assertCollapsed();
  await app.press('id:settings-backup');
  expect(app.count('label:备份恢复')).toBe(2);

  await app.setViewport(768, 800);
  await app.waitFor('label:折叠侧栏');
  expect(app.layout('id:settings-sidebar')!.width).toBe(expandedWidth);
  expect(app.shows(versionSelector)).toBe(true);
  expect(app.count('label:备份恢复')).toBe(2);
  await app.setViewport(767, 800);
  await app.waitFor('label:展开侧栏');
  assertCollapsed();
  expect(app.count('label:备份恢复')).toBe(2);
});

test('侧栏支持 Tab 移焦、Enter 与 Space 激活', async () => {
  const app = await open('./tests/fixtures/SettingsApp.tsx', {
    width: 1200,
    height: 800,
    platform: 'macos',
  });
  await reopenSettings(app);

  await app.keyboard.press('tab');
  await app.keyboard.press('tab');
  expect(app.count('label:通用')).toBe(2);
  await app.keyboard.press('enter');
  expect(app.count('label:服务商')).toBe(2);
  expect(app.count('label:通用')).toBe(1);
  await app.keyboard.press('tab');
  await app.keyboard.press('space');
  expect(app.count('label:提示词')).toBe(2);
  expect(app.shows('id:settings-prompts-page')).toBe(true);
  expect(app.count('label:服务商')).toBe(1);
  await app.keyboard.press('tab');
  await app.keyboard.press('tab');
  await app.keyboard.press('enter');
  expect(app.count('label:外观')).toBe(2);
});

for (const reducedMotion of [false, true]) {
  test(`侧栏图标悬停不切页，重复悬停后仍可激活（减少动态效果：${reducedMotion}）`, async () => {
    const app = await open('./tests/fixtures/SettingsApp.tsx', {
      width: 1200,
      height: 800,
      platform: 'macos',
      reducedMotion,
      clock: {},
    });
    await reopenSettings(app);

    for (const id of [
      'general',
      'permissions',
      'providers',
      'appearance',
      'shortcuts',
      'prompts',
      'backup',
    ]) {
      await app.hover(`id:settings-${id}`);
      expect(app.count('label:通用')).toBe(2);
    }

    await app.hover('id:settings-providers');
    await app.hover('id:settings-general');
    await app.hover('id:settings-providers');
    await app.press('id:settings-providers');
    expect(app.count('label:服务商')).toBe(2);
    expect(app.count('label:通用')).toBe(1);
  });
}

test('矮窗口可滚动侧栏，调整尺寸保留分类', async () => {
  const app = await open('./tests/fixtures/SettingsApp.tsx', {
    width: 1200,
    height: 800,
    platform: 'macos',
  });
  await reopenSettings(app);

  await app.setViewport(600, 240);
  await app.scroll('id:settings-sidebar-scroll', 400);
  await app.press('id:settings-backup');
  expect(app.count('label:备份恢复')).toBe(2);
  await app.setViewport(1200, 800);
  expect(app.count('label:备份恢复')).toBe(2);
});

test('通知位置跟随配置页和侧栏', async () => {
  const app = await open('./tests/fixtures/SettingsApp.tsx', {
    width: 960,
    height: 800,
    platform: 'macos',
    storage: { 'vadu.config': JSON.stringify(settingsDocument()) },
  });
  await reopenSettings(app);
  await app.press('id:settings-appearance');
  const checkPosition = (edge: string, align: string) => {
    const page = app.layout('id:settings-content')!;
    const toast = app.layout('id:position-preview')!;
    const space = page.width - toast.width;
    expect(toast.x - page.x).toBe(
      align === 'left' ? 16 : align === 'center' ? space / 2 : space - 16,
    );
    expect(toast.y - page.y).toBe(
      edge === 'top' ? 16 : page.height - toast.height - 16,
    );
    expect(space).toBeGreaterThanOrEqual(32);
  };
  for (const edge of ['bottom', 'top']) {
    for (const align of ['left', 'center', 'right']) {
      const value = edge + '-' + align;
      await app.press('id:toast-' + value);
      await app.waitFor('id:position-preview');
      checkPosition(edge, align);
    }
  }
  await app.press('id:toast-top-center');
  await app.press('label:折叠侧栏');
  checkPosition('top', 'center');
  await app.setViewport(420, 800);
  checkPosition('top', 'center');
});
