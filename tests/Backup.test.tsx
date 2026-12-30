import { expect, open, test } from 'nsh/test';

import { provider, providerStorageWithKeys } from './fixtures/provider-config';
import { settingsDocument } from './fixtures/settings-config';

const storage: Record<string, string> = providerStorageWithKeys(
  provider('test', '测试服务商', {
    model: ['demo-model', 'other'],
    modelThinking: { 'demo-model': 'high', other: 'default' },
  }),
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
      general: {
        ...settings.general,
        selectionMinLength: 12,
        thinkingStrategy: 'default',
      },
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

test('取消导出或上传时关闭动画不闪现恢复确认框', async () => {
  const app = await openBackup();
  for (const action of ['export', 'upload']) {
    await app.press('id:backup-' + action);
    await app.waitFor('id:backup-cancel');
    await app.press('id:backup-cancel');
    expect(app.texts()).not.toContain('覆盖本地配置？');
    expect(app.texts()).not.toContain('确认恢复');
    await app.waitUntil(() => !app.shows('id:backup-confirm'));
  }
  expect(app.requests().length).toBe(0);
});

test('WebDAV 上传和恢复使用同一个 JSON，密钥留在本机', async () => {
  let uploaded = '';
  const app = await openBackup({
    network: {
      'PUT https://example.org/dav/vadu-backup.json': ({ body }) => {
        uploaded = body!;
        return { status: 201, delay: 1500 };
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
  await app.waitFor('id:backup-toast >> text:正在处理…');
  function expectLeftAlignedRow(part: 'spinner' | 'icon') {
    const frame = app.layout('id:backup-toast')!;
    const mark = app.layout('id:backup-toast-' + part)!;
    const title = app.layout('id:backup-toast-title')!;
    const middle = frame.y + frame.height / 2;
    expect(Math.abs(mark.y + mark.height / 2 - middle)).toBeLessThan(1.1);
    expect(Math.abs(title.y + title.height / 2 - middle)).toBeLessThan(1.1);
    expect(Math.abs(mark.x - frame.x - 14)).toBeLessThan(1.1);
    expect(Math.abs(title.x - mark.x - mark.width - 12)).toBeLessThan(1.1);
  }
  expectLeftAlignedRow('spinner');
  await app.waitFor('id:backup-toast >> text:已上传到 WebDAV。');
  expectLeftAlignedRow('icon');
  expect(app.count('id:backup-toast')).toBe(1);
  await app.wait(4000);
  expect(app.shows('id:backup-toast')).toBe(false);
  expect(JSON.parse(uploaded)).toEqual(JSON.parse(storage['vadu.config']));
  expect(app.requests()[0].headers.authorization).toBe(
    'Basic ZGVtbzpzZWNyZXQ=',
  );
  await app.waitUntil(() => !app.shows('id:backup-confirm'));
  await app.press('id:backup-download');
  await app.waitFor('id:backup-confirm');
  const saved = {
    ...storage,
    'vadu.webdav': JSON.stringify({
      directory: 'https://example.org/dav/',
      username: 'demo',
      password: 'secret',
    }),
  };
  expect(app.storage()).toEqual(saved);
  await app.press('id:backup-confirm');
  await app.waitFor('text:已恢复配置。请为缺少 API Key 的服务商重新填写密钥。');
  expect(JSON.parse(app.storage()['vadu.config'])).toEqual(backup());
});

test('WebDAV 同源修改用户名和目录保留密码，换服务器不发送旧密码', async () => {
  const saved = {
    directory: 'https://example.org/dav/',
    username: 'demo',
    password: 'secret',
  };
  const app = await openBackup({
    storage: { ...storage, 'vadu.webdav': JSON.stringify(saved) },
    network: {
      'GET https://example.org/new/vadu-backup.json': { body: backup() },
    },
  });
  for (const url of ['https://other.org/', 'https://example.org:8443/']) {
    await app.clear('id:backup-directory');
    await app.type('id:backup-directory', url);
    await app.press('id:backup-download');
    await app.waitFor('text:请填写有效的 WebDAV 用户名和密码。');
    expect(app.requests().length).toBe(0);
  }
  await app.clear('id:backup-directory');
  await app.type('id:backup-directory', 'https://example.org/new/');
  await app.clear('id:backup-username');
  await app.type('id:backup-username', 'renamed');
  expect(JSON.parse(app.storage()['vadu.webdav'])).toEqual({
    ...saved,
    username: 'renamed',
    directory: 'https://example.org/new/',
  });
  await app.press('id:backup-download');
  await app.waitFor('id:backup-confirm');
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
  await app.waitFor('id:backup-confirm');
  await app.press('id:backup-confirm');
  await app.waitUntil(
    () => !app.shows('id:backup-confirm') && app.enabled('id:backup-export'),
  );
  expect(exported).toBe('');
  expect(app.storage()).toEqual(storage);
  expect(app.shows('id:backup-toast')).toBe(false);
  path = '/other/备份.json';
  await app.press('id:backup-export');
  await app.waitFor('id:backup-confirm');
  await app.press('id:backup-confirm');
  await app.waitFor('id:backup-toast >> text:已导出：' + path);
  await app.wait(4000);
  expect(app.shows('id:backup-toast')).toBe(false);
  expect(JSON.parse(exported)).toEqual(JSON.parse(storage['vadu.config']));
});

test('导出和上传仅在本次勾选后包含匹配的密钥，取消后重置', async () => {
  let exported = '';
  let uploaded = '';
  const local = {
    ...providerStorageWithKeys(
      provider('test', '测试服务商'),
      provider('other', '其他服务商'),
    ),
    'vadu.secret.other': JSON.stringify({
      base_url: 'https://old.example.org',
      key: 'old-key',
    }),
  };
  const app = await openBackup({
    storage: local,
    modules: {
      'vadu-backup': {
        'BackupFile.save': (json: string) => {
          exported = json;
          return '/backup.json';
        },
      },
    },
    network: {
      'PUT https://example.org/vadu-backup.json': ({ body }) => {
        uploaded = body!;
        return { status: 201 };
      },
    },
  });
  await app.type('id:backup-directory', 'https://example.org');
  await app.type('id:backup-username', 'demo');
  await app.type('id:backup-password', 'test-password');
  async function submit(action: 'export' | 'upload', includeKeys: boolean) {
    await app.press('id:backup-' + action);
    await app.waitFor('id:backup-include-keys');
    if (includeKeys) await app.press('id:backup-include-keys');
    await app.press('id:backup-confirm');
    await app.waitFor(
      action === 'export'
        ? 'text:已导出：/backup.json'
        : 'text:已上传到 WebDAV。',
    );
    await app.waitUntil(() => !app.shows('id:backup-confirm'));
  }
  await app.press('id:backup-export');
  await app.waitFor('id:backup-include-keys');
  await app.press('id:backup-include-keys');
  await app.press('id:backup-cancel');
  await app.waitUntil(() => !app.shows('id:backup-confirm'));
  expect(exported).toBe('');
  await submit('export', true);
  await submit('upload', true);
  expect(uploaded).toBe(exported);
  await submit('export', false);
  const config = JSON.parse(local['vadu.config']);
  expect(JSON.parse(uploaded)).toEqual({
    ...config,
    apiKeys: [
      {
        id: 'test',
        baseUrl: 'https://example.com/v1',
        key: 'fake-provider-key',
      },
    ],
  });
  expect(JSON.parse(exported)).toEqual(config);
  expect(app.storage()).toEqual({
    ...local,
    'vadu.webdav': JSON.stringify({
      directory: 'https://example.org',
      username: 'demo',
      password: 'test-password',
    }),
  });
});

test('恢复密钥需单独勾选，地址不匹配的备份被拒绝', async () => {
  const app = await openBackup();
  const entry = {
    id: 'test',
    baseUrl: 'https://wrong.example.org',
    key: 'new-key',
  };
  app.onPick(() => [
    {
      name: 'backup.json',
      data: new TextEncoder().encode(
        JSON.stringify({
          ...JSON.parse(storage['vadu.config']),
          apiKeys: [entry],
        }),
      ),
    },
  ]);
  await app.press('id:backup-import');
  await app.waitFor('text:备份格式无效或内容不完整，请选择完整的 vadu 备份。');
  entry.baseUrl = 'https://example.com/v1';
  for (const restore of [false, true]) {
    await app.press('id:backup-import');
    await app.waitFor('id:backup-include-keys');
    if (restore) await app.press('id:backup-include-keys');
    await app.press('id:backup-confirm');
    await app.waitFor(
      'text:已恢复配置。请为缺少 API Key 的服务商重新填写密钥。',
    );
    expect(JSON.parse(app.storage()['vadu.secret.test']).key).toBe(
      restore ? 'new-key' : 'fake-provider-key',
    );
    expect(JSON.parse(app.storage()['vadu.config'])).toEqual(
      JSON.parse(storage['vadu.config']),
    );
    await app.waitUntil(() => !app.shows('id:backup-confirm'));
  }
});

test('WebDAV 填齐后即保存，修改密码无需连接，离开后可以回填', async () => {
  const app = await openBackup();
  const directory = 'https://example.org/dav/';
  await app.type('id:backup-directory', directory);
  await app.type('id:backup-username', 'demo');
  expect(app.storage()).toEqual(storage);
  await app.type('id:backup-password', 'first');
  await app.press('label:Show password');
  await app.press('label:Hide password');
  expect(JSON.parse(app.storage()['vadu.webdav'])).toEqual({
    directory,
    username: 'demo',
    password: 'first',
  });
  await app.clear('id:backup-password');
  await app.type('id:backup-password', 'second');
  await app.type('id:backup-username', '2');
  await app.press('id:settings-general');
  await app.waitUntil(() => !app.shows('id:backup-directory'));
  await app.press('id:settings-backup');
  await app.waitUntil(() => app.enabled('id:backup-directory'));
  await app.type('id:backup-directory', 'new/');
  expect(JSON.parse(app.storage()['vadu.webdav'])).toEqual({
    directory: directory + 'new/',
    username: 'demo2',
    password: 'second',
  });
  expect(app.requests().length).toBe(0);
});

test('WebDAV 先输入密码也能在地址填齐后保存', async () => {
  const app = await openBackup();
  await app.type('id:backup-password', 'secret');
  await app.type('id:backup-username', 'demo');
  await app.type('id:backup-directory', 'https://example.org/dav/');
  expect(JSON.parse(app.storage()['vadu.webdav'])).toEqual({
    directory: 'https://example.org/dav/',
    username: 'demo',
    password: 'secret',
  });
  expect(app.requests().length).toBe(0);
});

test('WebDAV 鉴权失败仍保存输入，不暴露响应或变更其他设置', async () => {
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
  await app.waitFor(
    'id:backup-toast >> text:WebDAV 拒绝访问，请检查账号、密码和目录权限。',
  );
  expect(app.texts().join(' ')).not.toContain('private-reply');
  expect(app.storage()).toEqual({
    ...storage,
    'vadu.webdav': JSON.stringify({
      directory: 'https://example.org',
      username: 'demo',
      password: 'test-password',
    }),
  });
});

test('本地受保护模块损坏时禁止备份及覆盖', async () => {
  const damaged = {
    ...storage,
    'vadu.config': JSON.stringify({ ...settingsDocument(), profiles: [{}] }),
  };
  const app = await openBackup({ storage: damaged });
  const error = 'text:本地配置损坏，已保留原数据。请修复后再备份或恢复。';
  await app.press('id:backup-export');
  await app.waitFor('id:backup-confirm');
  await app.press('id:backup-confirm');
  await app.waitFor(error);
  await app.waitUntil(() => !app.shows('id:backup-confirm'));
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

test('密钥恢复后配置提交失败时回滚原密钥', async () => {
  const writes: string[] = [];
  const app = await openBackup({
    modules: {
      nsh: {
        'Storage.setItem': (key: string, value: string) => {
          if (key === 'vadu.config') throw new Error('write failed');
          if (key === 'vadu.secret.test') writes.push(JSON.parse(value).key);
        },
      },
    },
  });
  const data = JSON.stringify({
    ...JSON.parse(storage['vadu.config']),
    apiKeys: [
      { id: 'test', baseUrl: 'https://example.com/v1', key: 'new-key' },
    ],
  });
  app.onPick(() => [
    { name: 'backup.json', data: new TextEncoder().encode(data) },
  ]);
  await app.press('id:backup-import');
  await app.waitFor('id:backup-include-keys');
  await app.press('id:backup-include-keys');
  await app.press('id:backup-confirm');
  await app.waitFor('text:操作失败，请检查配置存储后重试。');
  expect(writes).toEqual(['new-key', 'fake-provider-key']);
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
