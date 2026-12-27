import { expect, open, test } from 'nsh/test';

import {
  checkProfile,
  normalizeBaseUrl,
} from '../src/feature/settings/providers/config';
import { provider } from './fixtures/provider-config';
import { reopenSettings } from './fixtures/reopen-settings';
import {
  defaultAppearance,
  defaultDictionarySettings,
  defaultGeneral,
  defaultSentencePrompts,
  defaultShortcuts as defaults,
  defaultTranslationPrompts,
  freshSettingsDocument,
  incompleteShortcuts,
  settingsDocument as config,
} from './fixtures/settings-config';

test('接口地址规范化并拒绝歧义或含凭据的地址', () => {
  const url = normalizeBaseUrl('https://EXAMPLE.com:443/proxy/v1///');
  expect(url.href).toBe('https://example.com/proxy/v1');
  expect(url.origin).toBe('https://example.com');
  expect(normalizeBaseUrl('https://example.com').href).toBe(
    'https://example.com/',
  );
  for (const raw of [
    'https://@example.com',
    'https://a:b@example.com/v1',
    'https://example.com?key=x',
    'https://example.com#',
    'https:///example.com',
    'file:///tmp/x',
  ]) {
    expect(() => normalizeBaseUrl(raw)).toThrow(
      '请输入有效的 HTTP 或 HTTPS 接口地址',
    );
  }
});

test('Profile 校验允许空模型，拒绝托管请求头、重复请求头和嵌套凭据', () => {
  const base = provider('one', '测试', { model: [] });
  expect(checkProfile(base).profile).toEqual(base);
  for (const [patch, message] of [
    [{ headers: '{"Host":"other.example"}' }, '请求头不能覆盖连接或消息格式。'],
    [{ headers: '{"X-App":"one","x-app":"two"}' }, '请求头名称重复。'],
    [{ providerOptions: '{"stream":false}' }, '服务商选项不能覆盖模型'],
    [
      { providerOptions: '{"nested":[{"X-Access-Token":"mock"}]}' },
      '服务商选项不能包含认证或凭据字段。',
    ],
  ] as const) {
    expect(() => checkProfile({ ...base, ...patch })).toThrow(message);
  }
});

test('模型列表保留选择顺序并拒绝非法项', () => {
  const base = provider('one', '测试');
  expect(
    checkProfile({ ...base, model: ['model-b', 'model-a'] }).profile.model,
  ).toEqual(['model-b', 'model-a']);
  expect(checkProfile({ ...base, model: [] }).profile.model).toEqual([]);
  for (const model of [
    null,
    1,
    'old-model',
    '',
    [7],
    [''],
    ['model-a', 'model-a'],
    ['x'.repeat(301)],
    ['bad\nmodel'],
  ]) {
    expect(() => checkProfile({ ...base, model })).toThrow();
  }
});

test('温度只接受 0 到 1 之间的有限数值', () => {
  const base = provider('one', '测试');
  expect(checkProfile({ ...base, temperature: 0 }).profile.temperature).toBe(0);
  expect(checkProfile({ ...base, temperature: 1 }).profile.temperature).toBe(1);
  for (const temperature of [
    '',
    ' ',
    '0x1',
    '7.5e-1',
    '1e999',
    -0.1,
    1.1,
    NaN,
    null,
    false,
  ]) {
    expect(() => checkProfile({ ...base, temperature })).toThrow(
      '温度须为 0 到 1 之间的数字。',
    );
  }
});

function status(app: Awaited<ReturnType<typeof open>>) {
  const text = app.texts().find((text) => text.startsWith('配置状态 '));
  return JSON.parse(text!.slice('配置状态 '.length));
}

/** 内存快照带运行时推导的 `global`，已保存文档不带。 */
function snapshot(shortcuts: Record<string, unknown>[]) {
  return shortcuts.map((binding) => ({
    ...binding,
    global: !['open-settings', 'pin-translate', 'copy-translation'].includes(
      binding.id as string,
    ),
  }));
}

function defaultSettings() {
  return {
    appearance: defaultAppearance,
    updater: config().settings.updater,
    general: defaultGeneral,
    shortcuts: snapshot(defaults),
    speechProvider: 'youdao',
    translationPrompts: defaultTranslationPrompts,
    dictionary: defaultDictionarySettings,
    sentencePrompts: defaultSentencePrompts,
    utilityModel: null,
    profiles: [],
  };
}

async function expectInitialized(
  storage: Record<string, string>,
  platform: 'macos' | 'windows' | 'linux' = 'macos',
) {
  const app = await open('fixtures/Settings.tsx', { platform, storage });
  await app.press('id:read');
  expect(status(app).settings).toEqual(defaultSettings());
  expect(app.storage()['vadu.config']).toBe(storage['vadu.config']);
}

test('缺失参与偏好默认参与翻译，无效工具选择只在内存中清除', async () => {
  const profile = provider('one', '测试');
  const { translationEnabled, ...saved } = profile;
  const raw = JSON.stringify({
    profiles: [saved],
    settings: { utilityModel: { profileId: 'one', model: 'removed' } },
  });
  const app = await open('fixtures/Settings.tsx', {
    platform: 'macos',
    storage: { 'vadu.config': raw },
  });
  await app.press('id:read');
  expect(status(app).settings.profiles).toEqual([profile]);
  expect(status(app).settings.utilityModel).toBeNull();
  expect(app.storage()['vadu.config']).toBe(raw);
  expect(() =>
    checkProfile({ ...profile, translationEnabled: 'false' }),
  ).toThrow();
});

test('缺失字段和无效选项只影响对应设置，保存后保留用户数据和已有绑定', async () => {
  const profiles = [provider('one', '测试')];
  const custom = [
    { id: 'one', name: '我的模板', systemPrompt: '', prompt: '{{input}}' },
  ];
  const shortcuts = [
    { ...defaults[0], keystroke: 'alt+k' },
    { ...defaults[3], keystroke: 'k' },
  ];
  const raw = JSON.stringify({
    profiles,
    settings: {
      appearance: { mode: 'dark', accent: 'blue', removed: true },
      general: {
        selectionTranslation: false,
        selectionMinLength: 51,
        selectionExcludedLanguage: null,
      },
      shortcuts,
      translationPrompts: { activeId: 'removed', custom },
    },
  });
  const app = await open('fixtures/Settings.tsx', {
    platform: 'macos',
    storage: { 'vadu.config': raw },
  });
  await app.press('id:read');
  expect(status(app).settings).toEqual({
    ...defaultSettings(),
    profiles,
    appearance: { ...defaultAppearance, mode: 'dark', accent: 'blue' },
    general: {
      ...defaultGeneral,
      selectionTranslation: false,
      selectionExcludedLanguage: null,
    },
    shortcuts: snapshot([shortcuts[0], ...defaults.slice(1)]),
    translationPrompts: { activeId: 'standard', custom },
  });
  expect(app.storage()['vadu.config']).toBe(raw);
  await app.press('id:save-speech');
  const saved = JSON.parse(app.storage()['vadu.config']);
  expect(saved.profiles).toEqual(profiles);
  expect(saved.settings.translationPrompts.custom).toEqual(custom);
  expect(saved.settings.appearance).toEqual({
    ...defaultAppearance,
    mode: 'dark',
    accent: 'blue',
  });
  expect(saved.settings.shortcuts[0]).toEqual(shortcuts[0]);
  expect(saved.settings.speechProvider).toBe('bing');
  expect(saved.settings.dictionary).toEqual(defaultDictionarySettings);
});

test('损坏的服务商、提示词、词典和长难句模板在其他设置保存时保留，禁止覆盖或写入密钥', async () => {
  const profiles = [{ ...provider('one', '测试'), temperature: 'bad' }];
  const translationPrompts = { custom: [{ id: 'one' }] };
  const dictionary = {
    automatic: true,
    activeId: 'dictionary-daily',
    custom: [{ id: 'invalid' }],
  };
  const sentencePrompts = {
    activeId: 'sentence-analysis',
    custom: [{ id: 'invalid' }],
  };
  const app = await open('fixtures/Settings.tsx', {
    storage: {
      'vadu.config': JSON.stringify({
        profiles,
        settings: { translationPrompts, dictionary, sentencePrompts },
      }),
    },
  });
  await app.press('id:save-speech');
  const saved = JSON.parse(app.storage()['vadu.config']);
  expect(saved.settings.speechProvider).toBe('bing');
  expect(saved.profiles).toEqual(profiles);
  expect(saved.settings.translationPrompts).toEqual(translationPrompts);
  expect(saved.settings.dictionary).toEqual(dictionary);
  expect(saved.settings.sentencePrompts).toEqual(sentencePrompts);
  const before = app.storage();
  for (const action of ['save-profile', 'save-prompt', 'save-dictionary']) {
    await app.press('id:' + action);
    expect(status(app)).toEqual({ code: 'INVALID_CONFIG' });
    expect(app.storage()).toEqual(before);
  }
});

for (const raw of ['{', 'null', '[]', '{"settings":null}']) {
  test(`文档损坏时拒绝读写并保留原文 ${raw}`, async () => {
    const app = await open('fixtures/Settings.tsx', {
      storage: { 'vadu.config': raw },
    });
    for (const action of ['read', 'save-speech']) {
      await app.press('id:' + action);
      expect(status(app)).toEqual({ code: 'INVALID_CONFIG' });
      expect(app.storage()['vadu.config']).toBe(raw);
    }
  });
}

const invalidDocuments = [
  ...[
    ['当前提示词不存在', { activeId: 'unavailable', custom: [] }],
    [
      '自定义提示词占用内置 ID',
      {
        activeId: 'standard',
        custom: [
          {
            id: 'standard',
            name: '测试',
            systemPrompt: '',
            prompt: '{{input}}',
          },
        ],
      },
    ],
    [
      '用户消息缺少原文',
      {
        activeId: 'one',
        custom: [
          {
            id: 'one',
            name: '测试',
            systemPrompt: '',
            prompt: '{{targetLanguage}}',
          },
        ],
      },
    ],
  ].map(([name, translationPrompts]) => ({
    name,
    value: {
      ...config(),
      settings: { ...config().settings, translationPrompts },
    },
  })),
  ...[
    [
      '自定义词典模板占用内置 ID',
      {
        automatic: true,
        activeId: 'dictionary-daily',
        custom: [
          {
            id: 'dictionary-daily',
            name: '测试',
            systemPrompt: '',
            prompt: '{{input}}',
          },
        ],
      },
    ],
    [
      '词典模板缺少原文',
      {
        automatic: true,
        activeId: 'one',
        custom: [
          {
            id: 'one',
            name: '测试',
            systemPrompt: '',
            prompt: '{{targetLanguage}}',
          },
        ],
      },
    ],
    [
      '词典开关不是布尔值',
      {
        automatic: 'true',
        activeId: 'dictionary-daily',
        custom: [],
      },
    ],
  ].map(([name, dictionary]) => ({
    name,
    value: {
      ...config(),
      settings: { ...config().settings, dictionary },
    },
  })),
  ...[
    [
      '自定义长难句模板占用内置 ID',
      {
        activeId: 'sentence-analysis',
        custom: [
          {
            id: 'sentence-analysis',
            name: '测试',
            systemPrompt: '',
            prompt: '{{input}}',
          },
        ],
      },
    ],
    [
      '长难句模板缺少原文',
      {
        activeId: 'one',
        custom: [
          {
            id: 'one',
            name: '测试',
            systemPrompt: '',
            prompt: '{{targetLanguage}}',
          },
        ],
      },
    ],
  ].map(([name, sentencePrompts]) => ({
    name,
    value: {
      ...config(),
      settings: { ...config().settings, sentencePrompts },
    },
  })),
  {
    name: '服务商温度不是数字',
    value: {
      ...config(),
      profiles: [{ ...provider('one', '测试'), temperature: '7.5e-1' }],
    },
  },
  { name: '缺少设置', value: { profiles: [] } },
  { name: '缺少服务商列表', value: { settings: config().settings } },
  {
    name: '外观缺失',
    value: { ...config(), settings: { shortcuts: defaults } },
  },
  ...[
    ['未知字段', { ...defaultAppearance, additional: true }],
    ['显示模式无效', { ...defaultAppearance, mode: 'auto' }],
    ['主题色无效', { ...defaultAppearance, accent: 'unknown' }],
    ['风格无效', { ...defaultAppearance, style: null }],
  ].map(([name, appearance]) => ({
    name: '外观' + name,
    value: { ...config(), settings: { shortcuts: defaults, appearance } },
  })),
  {
    name: '朗读服务未知',
    value: {
      ...config(),
      settings: { ...config().settings, speechProvider: 'unknown' },
    },
  },
  {
    name: '旧版系统朗读开关不是布尔值',
    value: {
      ...config(),
      settings: {
        appearance: defaultAppearance,
        shortcuts: defaults,
        systemSpeechEnabled: 'false',
      },
    },
  },
  { name: '未知顶层字段', value: { ...config(), extra: true } },
  {
    name: '未知设置字段',
    value: { ...config(), settings: { ...config().settings, extra: true } },
  },
  {
    name: '通用设置缺少字段',
    value: { ...config(), settings: { ...config().settings, general: {} } },
  },
  {
    name: '通用设置含未知字段',
    value: {
      ...config(),
      settings: {
        ...config().settings,
        general: { ...defaultGeneral, extra: true },
      },
    },
  },
  {
    name: '通用设置位置无效',
    value: {
      ...config(),
      settings: {
        ...config().settings,
        general: { translatePosition: 'corner' },
      },
    },
  },
  ...(
    [
      ['划词开关不是布尔值', { selectionTranslation: 'true' }],
      ['最小字符长度不是整数', { selectionMinLength: 1.5 }],
      ['最小字符长度越界', { selectionMinLength: 51 }],
      ['排除语言无法识别', { selectionExcludedLanguage: 'zh-Hant' }],
      ['仅点击开关不是布尔值', { selectionClickOnly: 1 }],
      ['程序坞图标开关不是布尔值', { showDockIcon: 'false' }],
      ['快捷键带入开关不是布尔值', { selectionShortcutPrefill: 'true' }],
      ['默认目标语言无法识别', { defaultTargetLanguage: 'xx' }],
      ['第二目标语言无法识别', { secondTargetLanguage: 'xx' }],
    ] as const
  ).map(([name, fields]) => ({
    name,
    value: {
      ...config(),
      settings: {
        ...config().settings,
        general: { ...defaultGeneral, ...fields },
      },
    },
  })),
  {
    name: '未知绑定字段',
    value: config([{ ...defaults[0], extra: true }, ...defaults.slice(1)]),
  },
  { name: '缺少动作', value: config(defaults.slice(1)) },
  { name: '重复动作', value: config([defaults[0], defaults[0], defaults[2]]) },
  {
    name: '未知 API 协议',
    value: {
      ...config(),
      profiles: [{ ...provider('one', '测试'), protocol: 'unknown' }],
    },
  },
  {
    name: '未知动作',
    value: config([
      { ...defaults[0], id: 'unknown', keystroke: 'alt+k' },
      ...defaults.slice(1),
    ]),
  },
  {
    name: '快捷键不是字符串或空值',
    value: config([{ ...defaults[0], keystroke: 7 }, ...defaults.slice(1)]),
  },
  {
    name: '局内键位为空',
    value: config([
      defaults[0],
      { ...defaults[1], keystroke: null },
      defaults[2],
    ]),
  },
  {
    name: '开关不是布尔值',
    value: config([{ ...defaults[0], enabled: 1 }, ...defaults.slice(1)]),
  },
  {
    name: '混用新旧绑定字段',
    value: config([
      { id: 'toggle-translate', keystroke: 'alt+k' },
      ...defaults.slice(1),
    ]),
  },
  {
    name: '已关闭的绑定使用非法键位',
    value: config([
      { ...defaults[0], enabled: false, keystroke: 'k' },
      ...defaults.slice(1),
    ]),
  },
];

for (const { name, value } of invalidDocuments) {
  test(`缺失或无效配置使用默认值且不写回：${name}`, async () => {
    await expectInitialized({ 'vadu.config': JSON.stringify(value) });
  });
}

for (const keystroke of [
  'k',
  'shift+k',
  'mod++',
  'mod+unknown',
  'mod+f25',
  'ctrl+ctrl+k',
  'mod+q',
  'mod+h',
  'alt+mod+h',
  'mod+m',
  'ctrl+cmd+f',
  'x'.repeat(129),
]) {
  test(`含非法或保留快捷键的配置按默认初始化：${keystroke}`, async () => {
    await expectInitialized({
      'vadu.config': JSON.stringify(
        config([{ ...defaults[0], keystroke }, ...defaults.slice(1)]),
      ),
    });
  });

  test(`保存时拒绝非法或保留快捷键：${keystroke}`, async () => {
    const app = await open('fixtures/Settings.tsx', {
      platform: 'macos',
      host: { params: { first: keystroke } },
    });
    await app.press('id:update');
    expect(status(app).results).toEqual([
      { status: 'rejected', code: 'INVALID_CONFIG' },
      { status: 'fulfilled' },
    ]);
    expect(
      JSON.parse(app.storage()['vadu.config']).settings.shortcuts[0],
    ).toEqual({ ...defaults[0], enabled: false });
  });
}

for (const [first, second] of [
  ['Command+P', 'mod+p'],
  ['mod+return', 'cmd+enter'],
  ['mod+plus', 'cmd+='],
]) {
  test(`冲突快捷键恢复默认值并保留其他动作：${first} / ${second}`, async () => {
    const third = { ...defaults[2], keystroke: 'alt+k' };
    const raw = JSON.stringify(
      config([
        { ...defaults[0], keystroke: first },
        { ...defaults[1], keystroke: second },
        third,
        ...defaults.slice(3),
      ]),
    );
    const app = await open('fixtures/Settings.tsx', {
      platform: 'macos',
      storage: { 'vadu.config': raw },
    });
    await app.press('id:read');
    expect(status(app).settings.shortcuts).toEqual(
      snapshot([defaults[0], defaults[1], third, ...defaults.slice(3)]),
    );
    expect(app.storage()['vadu.config']).toBe(raw);
  });
}

for (const platform of ['macos', 'windows', 'linux'] as const) {
  test(`${platform} 两项并发保存不互相覆盖，键表可绑定且无重复`, async () => {
    const apple = platform === 'macos';
    const appearance = {
      ...defaultAppearance,
      style: { macos: 'apple', windows: 'winui', linux: 'shadcn' }[platform],
    };
    const general = { ...defaultGeneral, onboardingPending: true };
    const app = await open('fixtures/Settings.tsx', {
      platform,
      host: { params: { first: apple ? 'Command+Alt+K' : 'CTRL+SHIFT+K' } },
    });
    await app.press('id:update');
    const settings = {
      shortcuts: [
        {
          ...defaults[0],
          keystroke: apple ? 'alt+mod+k' : 'mod+shift+k',
          enabled: false,
        },
        ...defaults.slice(1),
      ],
    };
    expect(status(app)).toEqual({
      results: [{ status: 'fulfilled' }, { status: 'fulfilled' }],
      settings: {
        ...settings,
        shortcuts: snapshot(settings.shortcuts),
        appearance,
        updater: config().settings.updater,
        general,
        speechProvider: 'youdao',
        translationPrompts: defaultTranslationPrompts,
        dictionary: defaultDictionarySettings,
        sentencePrompts: defaultSentencePrompts,
        utilityModel: null,
        profiles: [],
      },
    });
    const saved = config(settings.shortcuts);
    saved.settings.appearance = appearance;
    saved.settings.general = general;
    expect(JSON.parse(app.storage()['vadu.config'])).toEqual(saved);
    await app.press('id:check-keys');
    expect(status(app)).toEqual({
      unique: true,
      navigationExcluded: true,
      lastFunctionKey: true,
    });
  });

  if (platform !== 'macos') {
    for (const keystroke of ['ctrl+q', 'alt+f4', 'f11']) {
      test(`${platform} 含保留键 ${keystroke} 的配置按默认初始化`, async () => {
        await expectInitialized(
          {
            'vadu.config': JSON.stringify(
              config([{ ...defaults[0], keystroke }, ...defaults.slice(1)]),
            ),
          },
          platform,
        );
      });
    }
  }
}

test('局内快捷键在设置接口也拒绝改键、重置和开关', async () => {
  const storage = { 'vadu.config': JSON.stringify(config()) };
  for (const [target, first] of [
    ['open-settings', 'alt+k'],
    ['pin-translate', null],
  ]) {
    const app = await open('fixtures/Settings.tsx', {
      platform: 'macos',
      storage,
      host: { params: { target, first } },
    });
    await app.press('id:update');
    expect(status(app).results).toEqual([
      { status: 'rejected', code: 'INVALID_CONFIG' },
      { status: 'rejected', code: 'INVALID_CONFIG' },
    ]);
    expect(app.storage()).toEqual(storage);
  }
});

test('保存时按别名检查冲突', async () => {
  const app = await open('fixtures/Settings.tsx', {
    platform: 'macos',
    storage: { 'vadu.config': JSON.stringify(config()) },
    host: { params: { first: 'Command+P' } },
  });
  await app.press('id:update');
  expect(status(app).results[0]).toEqual({
    status: 'rejected',
    code: 'SHORTCUT_CONFLICT',
  });
  expect(
    JSON.parse(app.storage()['vadu.config']).settings.shortcuts[0].keystroke,
  ).toBeNull();
});

for (const [locale, target, excluded] of [
  ['zh-Hans-CN', 'zh-Hans', 'zh-Hans'],
  ['ja-JP', 'ja', 'ja'],
  ['zh-TW', 'zh-Hant', null],
] as const) {
  test(`首次配置按系统语言 ${locale} 初始化目标语言和排除语言`, async () => {
    const app = await open('fixtures/Settings.tsx', {
      platform: 'macos',
      locale,
    });
    await app.press('id:read');
    expect(status(app).settings.general).toMatchObject({
      defaultTargetLanguage: target,
      secondTargetLanguage: 'en',
      selectionExcludedLanguage: excluded,
    });
  });
}

test('全局动作默认不预设键位', async () => {
  const app = await open('fixtures/Settings.tsx', { platform: 'macos' });
  await app.press('id:read');
  const shortcuts = status(app).settings.shortcuts as {
    id: string;
    keystroke: string | null;
  }[];
  for (const id of ['toggle-translate', 'ocr-translate', 'ocr-copy']) {
    expect(
      shortcuts.find((binding) => binding.id === id)?.keystroke,
    ).toBeNull();
  }
});

for (const [name, shortcuts] of [
  [
    '未知动作',
    [
      ...incompleteShortcuts,
      { id: 'unknown', keystroke: 'alt+k', enabled: true },
    ],
  ],
  [
    '重复动作',
    [incompleteShortcuts[0], incompleteShortcuts[0], incompleteShortcuts[2]],
  ],
  [
    '混用新旧字段',
    [
      ...incompleteShortcuts.slice(0, 2),
      { id: 'pin-translate', keystroke: 'mod+p', enabled: true },
    ],
  ],
  [
    '缺少 OCR 动作',
    [
      ...incompleteShortcuts,
      { id: 'ocr-translate', keystroke: null, enabled: true },
    ],
  ],
  [
    '非法键位',
    [
      ...incompleteShortcuts,
      { id: 'ocr-translate', keystroke: 'k', enabled: true },
      { id: 'ocr-copy', keystroke: null, enabled: true },
    ],
  ],
] as [string, unknown[]][]) {
  test(`快捷键配置${name}时按默认初始化`, async () => {
    await expectInitialized({
      'vadu.config': JSON.stringify(config(shortcuts)),
    });
  });
}

test('首次读取写入失败可重试，初始化成功后只读已有配置', async () => {
  let saved: string | null = null;
  let writes = 0;
  const app = await open('fixtures/Settings.tsx', {
    platform: 'macos',
    modules: {
      nsh: {
        'Storage.getItem': () => saved,
        'Storage.setItem': (_key: string, value: string) => {
          if (++writes === 1) throw new Error('unavailable');
          saved = value;
        },
      },
    },
  });
  await app.press('id:read');
  expect(status(app)).toEqual({ code: 'INTERNAL' });
  expect(saved).toBeNull();
  await app.press('id:read');
  await app.press('id:read');
  expect(JSON.parse(saved!)).toEqual(freshSettingsDocument());
  expect(writes).toBe(2);
});

test('并发加载只读一次，失败可重试，成功后复用配置快照', async () => {
  let reads = 0;
  const app = await open('fixtures/Settings.tsx', {
    platform: 'macos',
    modules: {
      nsh: {
        'Storage.getItem': () => {
          if (++reads === 1) throw new Error('unavailable');
          return JSON.stringify(config());
        },
      },
    },
  });
  await app.press('id:load-shared');
  expect(status(app)).toEqual({ code: 'INTERNAL' });
  expect(reads).toBe(1);
  await app.press('id:load-shared');
  expect(status(app).settings.appearance).toEqual(defaultAppearance);
  expect(reads).toBe(2);
  await app.press('id:load-shared');
  expect(reads).toBe(2);
});

test('外观、快捷键、朗读、提示词与服务商并发保存，各项保留且密钥独立', async () => {
  const app = await open('fixtures/Settings.tsx', { platform: 'macos' });
  await app.press('id:update-modules');
  const appearance = { ...defaultAppearance, mode: 'dark', accent: 'blue' };
  const shortcuts = [{ ...defaults[0], enabled: false }, ...defaults.slice(1)];
  const profiles = [provider('one', '测试')];
  const settings = {
    appearance,
    updater: config().settings.updater,
    general: { ...defaultGeneral, onboardingPending: true },
    shortcuts,
    speechProvider: 'bing',
    translationPrompts: { activeId: 'natural', custom: [] },
    dictionary: defaultDictionarySettings,
    sentencePrompts: defaultSentencePrompts,
    utilityModel: null,
  };
  expect(status(app).settings).toEqual({
    ...settings,
    shortcuts: snapshot(shortcuts),
    profiles,
  });
  const storage = app.storage();
  expect(JSON.parse(storage['vadu.config'])).toEqual({ settings, profiles });
  expect(JSON.parse(storage['vadu.secret.one'])).toEqual({
    base_url: profiles[0].baseUrl,
    key: 'test-key',
  });
});

test('校验失败不阻塞后续保存队列', async () => {
  const app = await open('fixtures/Settings.tsx', {
    platform: 'macos',
    host: { params: { first: 'mod+p' } },
  });
  await app.press('id:update');
  expect(status(app).results).toEqual([
    { status: 'rejected', code: 'SHORTCUT_CONFLICT' },
    { status: 'fulfilled' },
  ]);
  expect(JSON.parse(app.storage()['vadu.config'])).toEqual(
    freshSettingsDocument([
      { ...defaults[0], enabled: false },
      ...defaults.slice(1),
    ]),
  );
});

test('意外读取异常显示安全提示，禁用编辑且不覆盖数据', async () => {
  const storage = { unrelated: 'retained' };
  const app = await open('./fixtures/SettingsApp.tsx', {
    platform: 'macos',
    storage,
    modules: {
      nsh: {
        'Storage.getItem': () => {
          throw new Error('private failure detail');
        },
      },
    },
  });
  await reopenSettings(app);
  await app.press('id:settings-shortcuts');
  expect(app.shows('text:无法访问配置，请稍后重试。')).toBe(true);
  expect(app.enabled('id:shortcut-toggle-translate-input')).toBe(false);
  expect(app.storage()).toEqual(storage);
});

test('意外写入失败不修改原值，后续保存仍读取最新文档', async () => {
  let saved: string | null = null;
  let writes = 0;
  const app = await open('fixtures/Settings.tsx', {
    platform: 'macos',
    modules: {
      nsh: {
        'Storage.getItem': () => saved,
        'Storage.setItem': (_key: string, value: string) => {
          if (writes++ === 0) throw new Error('private failure detail');
          saved = value;
        },
      },
    },
  });
  await app.press('id:update');
  expect(status(app)).toEqual({
    results: [
      { status: 'rejected', code: 'INTERNAL' },
      { status: 'fulfilled' },
    ],
    settings: {
      appearance: defaultAppearance,
      updater: config().settings.updater,
      general: { ...defaultGeneral, onboardingPending: true },
      shortcuts: snapshot([
        { ...defaults[0], enabled: false },
        ...defaults.slice(1),
      ]),
      speechProvider: 'youdao',
      translationPrompts: defaultTranslationPrompts,
      dictionary: defaultDictionarySettings,
      sentencePrompts: defaultSentencePrompts,
      utilityModel: null,
      profiles: [],
    },
  });
  expect(JSON.parse(saved!)).toEqual(
    freshSettingsDocument([
      { ...defaults[0], enabled: false },
      ...defaults.slice(1),
    ]),
  );
});
