import { expect, open, test } from 'nsh/test';

import { provider, providerStorageWithKeys } from './fixtures/provider-config';
import { settingsDocument } from './fixtures/settings-config';

const storage: Record<string, string> = providerStorageWithKeys(
  provider('test', '测试服务商'),
);
async function openBackup(options: Parameters<typeof open>[1] = {}) {
  const app = await open('./fixtures/Windows.tsx', {
    platform: 'macos',
    width: 960,
    height: 700,
    clock: {},
    storage,
    ...options,
  });
  await app.waitFor('id:settings-backup');
  await app.press('id:settings-backup');
  await app.waitUntil(() => app.enabled('id:backup-import'));
  return app;
}

function backup() {
  const { settings } = settingsDocument();
  const custom = [
    {
      id: 'custom',
      name: '技术',
      systemPrompt: '保留术语。',
      prompt: '{{input}}',
    },
  ];
  return {
    settings: {
      ...settings,
      general: { ...settings.general, selectionMinLength: 12 },
      translationPrompts: { activeId: 'custom', custom },
      dictionary: { ...settings.dictionary, custom },
      sentencePrompts: { ...settings.sentencePrompts, custom },
    },
    profiles: [],
  };
}

test('本地 JSON 完整校验后确认恢复，取消和无效文件不改动配置', async () => {
  const app = await openBackup();
  let data = '';
  app.onPick(() =>
    data
      ? [{ name: 'backup.json', data: new TextEncoder().encode(data) }]
      : null,
  );
  await app.press('id:backup-import');
  await app.waitUntil(() => app.enabled('id:backup-import'));
  for (const invalid of [
    '{',
    '[]',
    '{"settings":{}}',
    JSON.stringify(backup()).replace('{{input}}', 'bad'),
  ]) {
    data = invalid;
    await app.press('id:backup-import');
    await app.waitFor(
      'text:备份格式无效或内容不完整，请选择完整的 vadu 备份。',
    );
    expect(app.storage()).toEqual(storage);
  }
  data = JSON.stringify(backup());
  await app.press('id:backup-import');
  await app.waitFor('id:backup-cancel');
  await app.press('id:backup-cancel');
  await app.waitUntil(() => !app.shows('id:backup-confirm'));
  expect(app.storage()).toEqual(storage);
  await app.press('id:backup-import');
  await app.waitFor('id:backup-confirm');
  await app.press('id:backup-confirm');
  await app.waitFor('text:已恢复配置。请为缺少 API Key 的服务商重新填写密钥。');
  expect(JSON.parse(app.storage()['vadu.config'])).toEqual(backup());
  expect(app.storage()['vadu.secret.test']).toBe(storage['vadu.secret.test']);
});

test('WebDAV 上传和恢复使用同一个 JSON，密钥留在本机', async () => {
  let uploaded = '';
  const app = await openBackup({
    network: {
      'PUT https://example.org/dav/vadu-backup.json': ({ body }) => {
        uploaded = body!;
        return { status: 201 };
      },
      'GET https://example.org/dav/vadu-backup.json': { body: backup() },
    },
  });
  await app.type('id:backup-directory', 'https://example.org/dav/');
  await app.type('id:backup-username', 'demo');
  await app.type('id:backup-password', 'secret');
  await app.press('id:backup-upload');
  await app.waitFor('id:backup-confirm');
  expect(app.requests().length).toBe(0);
  await app.press('id:backup-confirm');
  await app.waitFor('text:已上传到 WebDAV。');
  expect(JSON.parse(uploaded)).toEqual(JSON.parse(storage['vadu.config']));
  expect(app.requests()[0].headers.authorization).toBe(
    'Basic ZGVtbzpzZWNyZXQ=',
  );
  await app.waitUntil(() => !app.shows('id:backup-confirm'));
  await app.press('id:backup-download');
  await app.waitFor('id:backup-confirm');
  expect(app.storage()).toEqual(storage);
  await app.press('id:backup-confirm');
  await app.waitFor('text:已恢复配置。请为缺少 API Key 的服务商重新填写密钥。');
  expect(JSON.parse(app.storage()['vadu.config'])).toEqual(backup());
});

test('本地导出允许取消，确认后显示用户选定的位置', async () => {
  let exported = '';
  let path: string | null = null;
  const app = await openBackup({
    modules: {
      'vadu-backup': {
        'BackupFile.save': (json: string) => {
          if (path) exported = json;
          return path;
        },
      },
    },
  });
  await app.press('id:backup-export');
  await app.waitUntil(() => app.enabled('id:backup-export'));
  expect(exported).toBe('');
  expect(app.storage()).toEqual(storage);
  path = '/other/备份.json';
  await app.press('id:backup-export');
  await app.waitFor('text:已导出：' + path);
  expect(JSON.parse(exported)).toEqual(JSON.parse(storage['vadu.config']));
});

test('WebDAV 拒绝不安全地址和鉴权失败，不暴露响应或变更设置', async () => {
  const app = await openBackup({
    network: {
      'GET https://example.org/vadu-backup.json': {
        status: 401,
        body: 'private-reply',
      },
    },
  });
  await app.type('id:backup-directory', 'http://example.org');
  await app.type('id:backup-username', 'demo');
  await app.type('id:backup-password', 'test-password');
  await app.press('id:backup-download');
  await app.waitFor('text:请使用 HTTPS 连接 WebDAV。');
  expect(app.requests().length).toBe(0);
  await app.clear('id:backup-directory');
  await app.type('id:backup-directory', 'https://example.org');
  await app.type('id:backup-password', 'test-password');
  await app.press('id:backup-download');
  await app.waitFor('text:WebDAV 拒绝访问，请检查账号、密码和目录权限。');
  expect(app.texts().join(' ')).not.toContain('private-reply');
  expect(app.storage()).toEqual(storage);
});

test('本地受保护模块损坏时禁止备份及覆盖', async () => {
  const damaged = {
    ...storage,
    'vadu.config': JSON.stringify({ ...settingsDocument(), profiles: [{}] }),
  };
  const app = await openBackup({ storage: damaged });
  const error = 'text:本地配置损坏，已保留原数据。请修复后再备份或恢复。';
  await app.press('id:backup-export');
  await app.waitFor(error);
  app.onPick(() => [
    {
      name: 'backup.json',
      data: new TextEncoder().encode(JSON.stringify(backup())),
    },
  ]);
  await app.press('id:backup-import');
  await app.waitFor('id:backup-confirm');
  await app.press('id:backup-confirm');
  await app.waitFor(error);
  expect(app.storage()).toEqual(damaged);
});

test('恢复写入失败时保留原配置与凭据', async () => {
  const app = await openBackup({
    modules: {
      nsh: {
        'Storage.setItem': () => {
          throw new Error('private failure');
        },
      },
    },
  });
  app.onPick(() => [
    {
      name: 'backup.json',
      data: new TextEncoder().encode(JSON.stringify(backup())),
    },
  ]);
  await app.press('id:backup-import');
  await app.waitFor('id:backup-confirm');
  await app.press('id:backup-confirm');
  await app.waitFor('text:操作失败，请检查配置存储后重试。');
  expect(app.storage()).toEqual(storage);
});

test('系统面板期间暂停失焦隐藏并降低窗口层级，最后一次释放恢复置顶', async () => {
  const { Window } = await import('nsh/desktop');
  const { holdSettingsFocus, settingsFocusHeld } =
    await import('../src/windows/settings/open');
  const levels: string[] = [];
  const get = Window.get;
  Window.get = () =>
    ({
      set: ({ level }: { level: string }) => levels.push(level),
    }) as unknown as ReturnType<typeof get>;
  try {
    expect(settingsFocusHeld()).toBe(false);
    const release = holdSettingsFocus();
    const releaseAnother = holdSettingsFocus();
    release();
    release();
    expect(settingsFocusHeld()).toBe(true);
    expect(levels).toEqual(['normal']);
    releaseAnother();
    expect(settingsFocusHeld()).toBe(false);
    expect(levels).toEqual(['normal', 'floating']);
  } finally {
    Window.get = get;
  }
});

test('文件面板取消后归还焦点，保留设置窗口，正常失焦仍会隐藏', async () => {
  const { Window } = await import('nsh/desktop');
  const { holdSettingsFocus, settingsFocusChanged } =
    await import('../src/windows/settings/open');
  const get = Window.get;
  let visible = true;
  let focused = false;
  let focusedCount = 0;
  Window.get = () =>
    ({
      set: () => {},
      state: () => ({ visible, focused, minimized: false }),
      focus: () => {
        focusedCount++;
        focused = true;
      },
      hide: () => {
        visible = false;
      },
    }) as unknown as ReturnType<typeof get>;
  try {
    const release = holdSettingsFocus({ restoreFocus: true });
    settingsFocusChanged(false);
    release();
    expect(focusedCount).toBe(1);
    expect(focused).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(visible).toBe(true);
    focused = false;
    settingsFocusChanged(false);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(visible).toBe(false);
    holdSettingsFocus({ restoreFocus: true })();
    expect(focusedCount).toBe(1);
  } finally {
    settingsFocusChanged(true);
    Window.get = get;
  }
});
