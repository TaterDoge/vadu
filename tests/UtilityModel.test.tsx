import { expect, open, test } from 'nsh/test';

import type { ProviderProfile } from '../src/feature/settings/providers/config';
import {
  llmResponses,
  plainTranslationBody,
  translationBody,
} from './fixtures/llm-responses';
import { provider, providerStorageWithKeys } from './fixtures/provider-config';

const ready = provider('ready', '翻译一', {
  baseUrl: 'https://translate.example.com/v1',
  model: ['generation', 'other-model'],
});
const second = provider('second', '翻译二', {
  baseUrl: 'https://second.example.com/v1',
});
const tool = provider('tool', '分类服务', {
  model: ['vendor/fast'],
});
const utilityModel = { profileId: tool.id, model: tool.model[0] };
const classify = `POST ${tool.baseUrl}/chat/completions`;
const firstRoute = `POST ${ready.baseUrl}/chat/completions`;
const secondRoute = `POST ${second.baseUrl}/chat/completions`;
const headers = { 'content-type': 'text/event-stream' };
const input = 'id:translation-source-input';
const card = 'id:translation-result-ready';
const other = 'id:translation-result-second';
const viewport = {
  platform: 'macos',
  width: 480,
  height: 850,
  reducedMotion: true,
} as const;
const entry = JSON.stringify({
  translation: '树枝',
  definition: '树干上分出的部分。',
  term: 'branch',
  phonetic: '',
  partOfSpeech: 'noun',
  example: '',
  exampleTranslation: '',
  etymology: '',
  synonyms: '',
  difficulty: '',
});
const dictionary = {
  headers,
  body: plainTranslationBody('{"action":"dictionary"}'),
};
const translate = {
  headers,
  body: plainTranslationBody(' { "action" : "translate" }\n'),
};
const generation = { headers, body: plainTranslationBody('普通译文') };
const auto = { headers, body: translationBody('自主判断') };

function storage(...profiles: ProviderProfile[]) {
  const saved = providerStorageWithKeys(...profiles);
  const config = JSON.parse(saved['vadu.config']);
  config.settings.utilityModel = utilityModel;
  return { ...saved, 'vadu.config': JSON.stringify(config) };
}

function sharedStorage(...others: ProviderProfile[]) {
  const shared = { ...ready, model: [...ready.model, utilityModel.model] };
  const saved = providerStorageWithKeys(shared, ...others);
  const config = JSON.parse(saved['vadu.config']);
  config.settings.utilityModel = {
    profileId: shared.id,
    model: utilityModel.model,
  };
  return { ...saved, 'vadu.config': JSON.stringify(config) };
}

test('在设置中选择工具模型后浮窗使用独立分类结果', async () => {
  const app = await open('./fixtures/Windows.tsx', {
    platform: 'macos',
    width: 1080,
    height: 780,
    storage: providerStorageWithKeys(ready, tool),
    network: {
      [classify]: ({ body }) =>
        JSON.parse(body!).response_format
          ? { headers, body: plainTranslationBody(entry) }
          : dictionary,
      [firstRoute]: { headers, body: plainTranslationBody(entry) },
    },
  });
  await app.press('id:settings-general');
  await app.press('id:utility-model');
  await app.press('text:分类服务 · vendor/fast');
  await app.waitFor('id:utility-model >> text:分类服务 · vendor/fast');
  await app.press('id:open-translate');
  await app.waitFor(input);
  await app.type(input, 'branch');
  await app.submit(input);
  await app.waitFor(card + ' >> text:树枝');
  await app.waitFor('id:translation-result-tool >> text:树枝');
  expect(app.requests().map((r) => JSON.parse(r.body!).model)).toEqual([
    utilityModel.model,
    'generation',
    utilityModel.model,
  ]);
});

test('同一服务商可用不同模型完成分类和翻译，关闭查词后仅翻译', async () => {
  const shared = {
    ...tool,
    model: ['generation', utilityModel.model],
  };
  for (const automatic of [true, false]) {
    const saved = storage(shared);
    const config = JSON.parse(saved['vadu.config']);
    config.settings.dictionary.automatic = automatic;
    saved['vadu.config'] = JSON.stringify(config);
    const app = await open('./fixtures/Translate.tsx', {
      ...viewport,
      storage: saved,
      network: {
        [classify]: ({ body }) =>
          JSON.parse(body!).model === utilityModel.model
            ? translate
            : generation,
      },
    });
    await app.type(input, 'branch');
    await app.submit(input);
    await app.waitFor('id:translation-result-tool >> text:普通译文');
    expect(app.requests().map(({ body }) => JSON.parse(body!).model)).toEqual(
      automatic ? ['vendor/fast', 'generation'] : ['generation'],
    );
  }
});

test('工具模型未保存绑定凭据时不发送分类请求，无翻译会话时跳过分类', async () => {
  const saved: Record<string, string> = storage(ready, tool);
  delete saved['vadu.secret.tool'];
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: saved,
    network: { [firstRoute]: auto },
  });
  await app.type(input, 'branch');
  await app.submit(input);
  await app.waitFor(card + ' >> text:自主判断');
  expect(app.requests()).toHaveLength(1);

  const empty = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: storage(),
  });
  await empty.waitFor('text:尚未配置翻译服务');
  await empty.type(input, 'branch');
  await empty.submit(input);
  expect(empty.requests()).toHaveLength(0);
});

test('分类一次后并行查词，重新生成和换模型只提交当前卡片', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: sharedStorage(second),
    network: {
      [firstRoute]: ({ body }) =>
        JSON.parse(body!).model === utilityModel.model
          ? dictionary
          : { headers, body: plainTranslationBody(entry) },
      [secondRoute]: { headers, body: plainTranslationBody(entry) },
    },
  });

  await app.type(input, 'branch');
  expect(app.requests()).toHaveLength(0);
  await app.submit(input);
  await app.waitFor(card + ' >> text:树枝');
  await app.waitFor(other + ' >> text:树枝');
  await app.waitUntil(() => app.enabled(input));
  const bodies = () => app.requests().map((r) => JSON.parse(r.body!));
  expect(bodies()).toHaveLength(3);
  const [classifier, ...translations] = bodies();
  expect(classifier.model).toBe('vendor/fast');
  expect(classifier.response_format).toBeUndefined();
  expect(classifier.messages[1].content).toBe('branch');
  expect(classifier.messages[0].content).not.toContain('phonetic');
  for (const body of translations) {
    expect(body.response_format.json_schema.schema.required).toContain(
      'translation',
    );
    expect(body.messages[0].content).not.toContain('Translation string');
  }
  await app.press(card + ' >> label:重新生成');
  await app.waitUntil(() => app.requests().length === 5 && app.enabled(input));
  await app.press('id:translation-model-ready');
  await app.press('text:other-model');
  await app.waitUntil(() => app.requests().length === 7 && app.enabled(input));
  expect(
    bodies()
      .slice(3)
      .map((body) => body.model),
  ).toEqual(['vendor/fast', 'generation', 'vendor/fast', 'other-model']);
  expect(app.shows(other + ' >> text:树枝')).toBe(true);
});

test('分类不按语言和长度筛选，列表与多行直接普通翻译', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: sharedStorage(),
    network: {
      [firstRoute]: ({ body }) =>
        JSON.parse(body!).model === utilityModel.model ? translate : generation,
    },
  });
  let requests = 0;
  for (const [text, shouldClassify] of [
    ['你好', true],
    ['人工智能', true],
    ['break the ice', true],
    ['我喜欢你', true],
    ['ฉันรักคุณ', true],
    ['x'.repeat(80), true],
    ['- branch', false],
    ['hello\n你好', false],
  ] as const) {
    await app.clear(input);
    await app.paste(input, { text });
    await app.submit(input);
    requests += shouldClassify ? 2 : 1;
    await app.waitUntil(
      () => app.enabled(input) && app.requests().length === requests,
    );
    expect(app.shows(card + ' >> text:普通译文')).toBe(true);
    const body = JSON.parse(app.requests().at(-1)!.body!);
    expect(body.response_format).toBeUndefined();
    expect(body.messages[1].content.endsWith(text)).toBe(true);
    if (shouldClassify)
      expect(JSON.parse(app.requests().at(-2)!.body!).messages[1].content).toBe(
        text,
      );
  }
});

for (const api of llmResponses) {
  test(`${api.title} 工具模型合并分段输出并只返回分类`, async () => {
    const json = '{"action":"translate"}';
    const body = (api.deltas + api.end)
      .replaceAll('"第一段译文"', JSON.stringify(json))
      .replaceAll('"第一段"', JSON.stringify(json.slice(0, 6)))
      .replaceAll('"译文"', JSON.stringify(json.slice(6)));
    const app = await open('./fixtures/Translate.tsx', {
      ...viewport,
      storage: storage(ready, { ...tool, protocol: api.protocol }),
      network: {
        [api.completionRoute]: { headers, body },
        [firstRoute]: generation,
      },
    });
    await app.type(input, 'I love you');
    await app.submit(input);
    await app.waitFor(card + ' >> text:普通译文');
    await app.waitUntil(() => app.requests().length === 3);
    expect(app.requests()[0].headers).toMatchObject(api.auth);
    expect(JSON.parse(app.requests()[0].body!).model).toBe(utilityModel.model);
    expect(JSON.parse(app.requests()[1].body!).response_format).toBeUndefined();
  });
}

test('分类错误只回退一次，拒绝重复字段、额外正文和超限结果', async () => {
  const invalid = [
    '',
    '{"action":"auto"}',
    '{"action":"dictionary","action":"translate"}',
    '{"action":"translate","extra":1}',
    '```json\n{"action":"translate"}\n```',
    '{"action":"translate"}private',
    '{"action":',
    '[{"action":"dictionary"}]',
    ' '.repeat(1024) + '{"action":"translate"}',
  ];
  const responses = [
    ...invalid.map((content) => ({
      headers,
      body: plainTranslationBody(content),
    })),
    { status: 401, body: 'private' },
    { status: 429, body: 'private' },
    { headers, body: translate.body.split('data: [DONE]')[0] },
  ];
  let index = 0;
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: sharedStorage(),
    network: {
      [firstRoute]: ({ body }) =>
        JSON.parse(body!).model === utilityModel.model
          ? responses[index++]
          : auto,
    },
  });
  await app.type(input, 'branch');
  for (let i = 1; i <= responses.length; i++) {
    await app.submit(input);
    await app.waitUntil(
      () => app.requests().length === i * 2 && app.enabled(input),
    );
    expect(app.shows(card + ' >> text:自主判断')).toBe(true);
    expect(app.texts().join('')).not.toContain('private');
    expect(
      JSON.parse(app.requests().at(-1)!.body!).response_format.json_schema
        .schema.required,
    ).toEqual(['result']);
  }
});

test('分类等待期间停止一张卡片，剩余卡片继续，全部停止和清空不回退', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    clock: {},
    storage: sharedStorage(second),
    network: {
      [firstRoute]: ({ body }) =>
        JSON.parse(body!).model === utilityModel.model
          ? { ...translate, delay: 1500 }
          : generation,
      [secondRoute]: generation,
    },
  });
  await app.type(input, 'branch');
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 1);
  await app.waitFor(card + ' >> text:正在判断翻译模式…');
  expect(app.enabled(input)).toBe(false);
  expect(app.enabled('id:translation-language')).toBe(false);
  await app.press(card + ' >> label:停止翻译');
  await app.clock!.runFor(1600);
  await app.waitFor(other + ' >> text:普通译文');
  expect(app.shows(card + ' >> text:已取消翻译')).toBe(true);
  expect(app.requests()).toHaveLength(2);
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 3);
  await app.press(card + ' >> label:停止翻译');
  await app.press(other + ' >> label:停止翻译');
  await app.clock!.runFor(2500);
  expect(app.requests()).toHaveLength(3);
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 4);
  await app.press('label:清空原文');
  await app.clock!.runFor(2500);
  expect(app.requests()).toHaveLength(4);
  expect(app.value(input)).toBe('');
});

test('分类超过两秒恢复自主判断，拒绝迟到的词典结果', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    clock: {},
    storage: sharedStorage(),
    network: {
      [firstRoute]: ({ body }) =>
        JSON.parse(body!).model === utilityModel.model
          ? { ...dictionary, delay: 3000 }
          : auto,
    },
  });
  await app.type(input, 'branch');
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 1);
  await app.clock!.runFor(2100);
  await app.waitFor(card + ' >> text:自主判断');
  await app.clock!.runFor(2000);
  expect(app.requests()).toHaveLength(2);
  expect(app.shows('id:dictionary-entry-ready')).toBe(false);
});

test('等待分类时撤销授权会回退，已停用的卡片不再参与', async () => {
  const app = await open('./fixtures/TranslationTasks.tsx', {
    ...viewport,
    host: {},
    clock: {},
    storage: sharedStorage(second),
    network: {
      [firstRoute]: ({ body }) =>
        JSON.parse(body!).model === utilityModel.model
          ? { ...dictionary, delay: 1800 }
          : auto,
    },
  });
  await app.host.send('translate-text', 'branch');
  await app.waitUntil(() => app.requests().length === 1);
  await app.host.send('change-profile', {
    id: second.id,
    changes: { enabled: false },
  });
  await app.waitUntil(() => !app.shows(other));
  await app.host.send('disable-utility');
  await app.waitFor(card + ' >> text:自主判断');
  await app.clock!.runFor(3000);
  expect(app.requests()).toHaveLength(2);
  expect(
    JSON.parse(app.storage()['vadu.config']).settings.utilityModel,
  ).toBeNull();
});

test('隐藏浮窗保留等待中的分类，恢复后显示生成结果', async () => {
  const app = await open('./fixtures/Windows.tsx', {
    ...viewport,
    host: {},
    clock: {},
    storage: sharedStorage(),
    network: {
      [firstRoute]: ({ body }) =>
        JSON.parse(body!).model === utilityModel.model
          ? { ...translate, delay: 1200 }
          : generation,
    },
  });
  await app.host.send('open-translate');
  await app.type(input, 'branch');
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 1);
  await app.host.send('hide-translate');
  await app.clock!.runFor(1500);
  await app.waitUntil(() => app.requests().length === 2);
  await app.host.send('open-translate');
  await app.waitFor(card + ' >> text:普通译文');
  expect(app.requests()).toHaveLength(2);
});

test('保存、重排模型保留引用，停用、变更接收方和移除模型时同步清除', async () => {
  for (const changes of [
    { enabled: false },
    { protocol: 'responses' },
    { baseUrl: 'https://different.example.com/v1' },
    { model: ['different'] },
    null,
  ]) {
    const app = await open('./fixtures/TranslationTasks.tsx', {
      ...viewport,
      host: {},
      storage: storage(ready, tool),
    });
    const selected = () =>
      JSON.parse(app.storage()['vadu.config']).settings.utilityModel;
    await app.host.send('change-profile', {
      id: tool.id,
      changes: {
        name: '新名称',
        model: ['new-default', utilityModel.model],
      },
    });
    await app.waitUntil(
      () =>
        JSON.parse(app.storage()['vadu.config']).profiles[1].name === '新名称',
    );
    expect(selected()).toEqual(utilityModel);
    if (changes)
      await app.host.send('change-profile', { id: tool.id, changes });
    else await app.host.send('remove-profile', tool.id);
    await app.waitUntil(() => selected() === null);
    expect(app.storage()['vadu.config']).not.toContain('fake-provider-key');
  }
});

test('外部提交替换等待中的分类，关窗后不分发', async () => {
  const app = await open('./fixtures/TranslationTasks.tsx', {
    ...viewport,
    host: {},
    clock: {},
    storage: sharedStorage(),
    network: {
      [firstRoute]: ({ body }) =>
        JSON.parse(body!).model === utilityModel.model
          ? { ...translate, delay: 1200 }
          : generation,
    },
  });
  await app.host.send('translate-text', '旧原文');
  await app.waitUntil(() => app.requests().length === 1);
  await app.host.send('translate-text', '新原文');
  await app.waitUntil(() => app.requests().length === 2);
  await app.clock!.runFor(1500);
  await app.waitFor(card + ' >> text:普通译文');
  expect(app.requests()).toHaveLength(3);
  expect(JSON.parse(app.requests()[2].body!).messages[1].content).toContain(
    '新原文',
  );
  await app.host.send('translate-text', '第三次');
  await app.waitUntil(() => app.requests().length === 4);
  await app.window('translate').pressClose();
  await app.clock!.runFor(3000);
  expect(app.requests()).toHaveLength(4);
});
