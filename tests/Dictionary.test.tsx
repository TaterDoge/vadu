import { expect, open, test } from 'nsh/test';

import { dictionarySchema } from '../src/feature/dictionary/entry';
import { findExampleTerm } from '../src/feature/dictionary/lookup';
import { llmResponses } from './fixtures/llm-responses';
import { provider, providerStorageWithKeys } from './fixtures/provider-config';

const input = 'id:translation-source-input';
const route = 'POST https://example.com/v1/chat/completions';
const headers = { 'content-type': 'text/event-stream' };
const card = 'id:translation-result-ready';
const entry = {
  translation: '树枝',
  definition: '树干上分出的部分。',
  term: 'branch',
  phonetic: '/brɑːntʃ/',
  partOfSpeech: '名词',
  example: 'The branches are heavy with snow.',
  exampleTranslation: '树枝上积了厚厚的雪。',
  etymology: '源自古法语 branche，意为树枝。',
  synonyms: 'bough 常指粗大的树枝，branch 泛指树枝。',
  difficulty: 'B1',
};
const word = 'branches';
const json = JSON.stringify({ result: entry });
const split = json.indexOf('branch');
const viewport = {
  platform: 'macos',
  width: 480,
  height: 670,
  reducedMotion: true,
} as const;

function chat(...deltas: string[]) {
  const events = deltas.map(
    (content) =>
      `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`,
  );
  return { headers, body: events.join('') + 'data: [DONE]\n\n' };
}

function storageWithDictionary(settings: Record<string, unknown>) {
  const storage = providerStorageWithKeys(provider('ready', '测试服务商'));
  const config = JSON.parse(storage['vadu.config']);
  config.settings.general.defaultTargetLanguage = 'zh-Hans';
  config.settings.speechProvider = 'google';
  Object.assign(config.settings.dictionary, settings);
  return { ...storage, 'vadu.config': JSON.stringify(config) };
}

test('例句优先匹配完整词形，避免短词匹配到其他词内部', () => {
  expect(findExampleTerm('The one he saw.', 'he', 'he')).toEqual({
    start: 8,
    end: 10,
  });
  expect(findExampleTerm('The cat.', 'he', 'he')).toBeUndefined();
  expect(findExampleTerm('Branch and branches.', 'branches', 'branch')).toEqual(
    { start: 11, end: 19 },
  );
  expect(findExampleTerm('Branch out.', 'branches', 'branch')).toEqual({
    start: 0,
    end: 6,
  });
  expect(findExampleTerm('到了春天。', '春天', '春天')).toEqual({
    start: 2,
    end: 4,
  });
});

test('整段说明和列表只提交普通翻译，重新生成时按当前原文选择模式', async () => {
  const passage = `- For a standalone word, term, idiom or fixed expression
     (including greetings like hello and 你好), set "result" to a
 dictionary object.
   - For sentences, free phrases, passages, code or other content,
     set "result" to the full translation as a JSON string.`;
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: storageWithDictionary({}),
    network: {
      [route]: ({ body }) =>
        JSON.parse(body!).response_format ? chat(json) : chat('完整', '译文'),
    },
  });
  await app.paste(input, { text: '\nhello\n' });
  await app.submit(input);
  await app.waitFor('id:dictionary-entry-ready');
  await app.waitUntil(() => app.enabled(input));

  const samples = [
    passage,
    passage.replace(/\s+/g, ' '),
    'hello\n你好',
    '1. hello',
  ];
  for (const [index, text] of samples.entries()) {
    await app.clear(input);
    await app.paste(input, { text });
    if (index === 0) await app.press(card + ' >> label:重新生成');
    else await app.submit(input);
    await app.waitUntil(
      () => app.requests().length === index + 2 && app.enabled(input),
    );
    const body = JSON.parse(app.requests().at(-1)!.body!);
    expect(body.response_format).toBeUndefined();
    expect(body.messages[0].content).not.toContain('Dictionary object');
    expect(body.messages[1].content.endsWith(text)).toBe(true);
    expect(app.shows('id:dictionary-entry-ready')).toBe(false);
    expect(app.shows(card + ' >> text:完整译文')).toBe(true);
  }
});

test('同一中文原文由各模型独立决定显示词条或流式译文', async () => {
  const second = provider('other', '第二家', {
    baseUrl: 'https://other.example.com/v1',
  });
  const greeting = {
    ...entry,
    term: '你好',
    translation: 'hello',
    definition: 'A greeting.',
    phonetic: 'nǐ hǎo',
    example: '你好，很高兴见到你。',
    exampleTranslation: 'Hello, nice to meet you.',
    etymology: '',
    synonyms: '',
    partOfSpeech: 'interjection',
  };
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    height: 950,
    storage: providerStorageWithKeys(provider('ready', '第一家'), second),
    network: {
      [route]: chat(JSON.stringify({ result: greeting })),
      [`POST ${second.baseUrl}/chat/completions`]: chat(
        '{"res',
        'ult":"Hel',
        'lo!"}',
      ),
    },
  });
  await app.type(input, '你好');
  await app.submit(input);
  await app.waitFor(card + ' >> text:hello');
  await app.waitFor('id:translation-result-other >> text:Hello!');
  await app.waitUntil(() => app.enabled(input));
  expect(app.shows('id:dictionary-entry-ready')).toBe(true);
  expect(app.shows('id:dictionary-entry-other')).toBe(false);
  expect(app.shows(card + ' >> label:复制译文')).toBe(true);
  expect(app.shows('id:translation-result-other >> label:复制译文')).toBe(true);
  expect(app.requests()).toHaveLength(2);
  for (const request of app.requests()) {
    const body = JSON.parse(request.body!);
    expect(body.messages[1].content).toBe('你好');
    expect(body.response_format.json_schema.schema.required).toEqual([
      'result',
    ]);
    expect(body.messages[0].content).toContain('any language');
  }
});

test('单词自动查词，按当前模板构造请求，词条、例句和译文分别朗读与复制', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: storageWithDictionary({ activeId: 'dictionary-programming' }),
    network: { [route]: chat(json.slice(0, split), json.slice(split)) },
  });
  await app.type(input, word);
  expect(app.requests()).toHaveLength(0);
  await app.submit(input);
  await app.waitFor(`${card} >> text:${entry.exampleTranslation}`);
  await app.waitUntil(() => app.enabled(input));
  expect(app.requests()).toHaveLength(1);
  const body = JSON.parse(app.requests()[0].body!);
  const schema = body.response_format.json_schema.schema;
  expect(schema.required).toEqual(['result']);
  const [translation, dictionary] = schema.properties.result.anyOf;
  expect(translation.type).toBe('string');
  expect(dictionary.required.sort()).toEqual(
    [...dictionarySchema.required].sort(),
  );
  expect(body.response_format.json_schema.strict).toBe(true);
  expect(body.messages[0].content).toContain('软件开发');
  expect(body.messages[0].content).toContain('- etymology:');
  expect(body.messages[0].content).toContain('- synonyms:');
  expect(body.messages[0].content).toContain('Translation string');
  expect(body.messages[1].content).toBe(word);
  expect(app.texts().some((text) => text.includes('编程英语'))).toBe(false);
  for (const text of [
    '测试服务商',
    'demo-model',
    '词形 branches',
    entry.term,
    '约 B1',
    entry.translation,
    entry.definition,
    '近义词：' + entry.synonyms,
  ]) {
    expect(app.shows(`${card} >> text:${text}`)).toBe(true);
  }
  expect(app.texts().join('')).toContain('词源：' + entry.etymology);
  expect(app.shows(card + ' >> text:example')).toBe(false);
  expect(app.texts().join('')).toContain(entry.example);
  expect(app.texts().join('')).not.toContain('"definition"');
  await app.press(`${card} >> label:复制译文`);
  await app.waitUntil(() => app.clipboard() === entry.translation);
  for (const [name, value, language] of [
    ['词条', entry.term, 'en'],
    ['例句', entry.example, 'en'],
    ['译文', entry.translation, 'zh-CN'],
  ]) {
    await app.press(`${card} >> label:朗读${name}`);
    await app.waitFor(`${card} >> label:停止朗读${name}`);
    const call = app
      .audio()
      .filter((item) => item.command === 'open')
      .at(-1)!;
    const params = new URL(call.src).searchParams;
    expect(params.get('q')).toBe(value);
    expect(params.get('tl')).toBe(language);
  }
  await app.press('label:测试服务商翻译内容');
  expect(app.audio().at(-1)?.command).toBe('close');
});

test('词源与近义词独立显示，重新生成无内容时收起提示框', async () => {
  const notes = 'id:dictionary-notes-ready';
  const entries = [
    { ...entry, synonyms: '  ' },
    { ...entry, etymology: '', example: '', exampleTranslation: '' },
    { ...entry, etymology: '  ', synonyms: '' },
  ];
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: storageWithDictionary({}),
    network: {
      [route]: () => chat(JSON.stringify({ result: entries.shift() })),
    },
  });
  await app.type(input, word);
  await app.submit(input);
  await app.waitFor(notes);
  await app.waitUntil(() =>
    app.texts(notes).some((text) => text.includes('词源：' + entry.etymology)),
  );
  expect(app.texts().some((text) => text.includes('近义词：'))).toBe(false);
  await app.press('label:重新生成');
  await app.waitFor(notes + ' >> text:近义词：' + entry.synonyms);
  expect(app.texts().some((text) => text.includes('词源：'))).toBe(false);
  await app.press('label:重新生成');
  await app.waitUntil(() => app.requests().length === 3 && app.enabled(input));
  expect(app.shows(notes)).toBe(false);
  expect(app.shows(card + ' >> text:树枝')).toBe(true);
});

test('今日从日语切回英语后，词条与例句仍用中文，译文按本次目标语言朗读', async () => {
  const today = {
    ...entry,
    term: '今日',
    phonetic: 'jīnrì',
    translation: 'today',
    definition: 'The current day.',
    example: '今日很忙。',
    exampleTranslation: 'I am busy today.',
    etymology: '',
    synonyms: '',
  };
  const results = [
    {
      ...today,
      translation: 'きょう',
      definition: '今の日。',
      exampleTranslation: '今日は忙しいです。',
    },
    { ...today, example: '今日は忙しいです。' },
    today,
    {
      ...today,
      term: 'きょう',
      phonetic: 'きょう',
      example: 'きょうは忙しいです。',
    },
  ];
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: storageWithDictionary({}),
    network: {
      [route]: () => chat(JSON.stringify({ result: results.shift() })),
    },
  });
  await app.type(input, '今日');
  await app.waitFor('text:识别为简体中文');
  const target = 'id:translation-language';
  await app.press(target);
  await app.press(target + '-popover >> text:日语');
  await app.submit(input);
  await app.waitFor(card + ' >> text:きょう');
  await app.waitUntil(() => app.enabled(input));
  await app.press(target);
  await app.press(target + '-popover >> text:英语');
  await app.waitFor(card + ' >> text:today');
  await app.waitUntil(() => app.enabled(input));
  expect(app.requests()).toHaveLength(2);
  const prompts = app
    .requests()
    .map(({ body }) => JSON.parse(body!).messages[0].content);
  expect(prompts[0]).toContain('from Simplified Chinese to Japanese');
  expect(prompts[1]).toContain('from Simplified Chinese to English');
  expect(prompts[1]).not.toContain('Japanese');

  async function checkSpeech(label: string, language: string) {
    await app.press(card + ' >> label:朗读' + label);
    await app.waitFor(card + ' >> label:停止朗读' + label);
    const call = app
      .audio()
      .filter((item) => item.command === 'open')
      .at(-1)!;
    expect(new URL(call.src).searchParams.get('tl')).toBe(language);
  }
  await checkSpeech('词条', 'zh-CN');
  await checkSpeech('译文', 'en');
  expect(app.shows(card + ' >> label:朗读例句')).toBe(false);
  expect(app.texts().join('')).not.toContain('今日は忙しいです。');
  expect(prompts[1]).toContain('The source language is Simplified Chinese.');
  await app.submit(input);
  await app.waitFor(card + ' >> text:I am busy today.');
  await checkSpeech('例句', 'zh-CN');

  await app.clear(input);
  await app.type(input, 'きょう');
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 4 && app.enabled(input));
  expect(app.texts().join('')).toContain('きょうは忙しいです。');
  expect(
    JSON.parse(app.requests().at(-1)!.body!).messages[0].content,
  ).toContain('The source language is Japanese.');
  await checkSpeech('词条', 'ja');
  await checkSpeech('例句', 'ja');
});

test('自动查词按完整例句识别短词的朗读语种', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: storageWithDictionary({}),
    network: {
      [route]: chat(
        JSON.stringify({
          result: {
            ...entry,
            term: 'run',
            example: 'I run along the river every morning.',
          },
        }),
      ),
    },
  });
  await app.type(input, 'run');
  await app.submit(input);
  await app.waitUntil(() =>
    app.texts().join('').includes('I run along the river every morning.'),
  );
  await app.waitUntil(() => app.enabled(input));
  await app.press(card + ' >> label:朗读词条');
  await app.waitFor(card + ' >> label:停止朗读词条');
  const call = app
    .audio()
    .filter((item) => item.command === 'open')
    .at(-1)!;
  expect(new URL(call.src).searchParams.get('tl')).toBe('en');
});

test('自动查词使用自定义词典和自动识别的语种，原文改为短语后重新生成普通译文', async () => {
  const custom = {
    id: 'mine',
    name: '自定义词典',
    systemPrompt: 'Explain {{sourceLanguage}} in {{targetLanguage}}.',
    prompt: 'Look up: {{input}}',
  };
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: storageWithDictionary({
      activeId: custom.id,
      custom: [custom],
    }),
    network: {
      [route]: ({ body }) =>
        JSON.parse(body!).messages[1].content === word
          ? chat('```json\n' + json + '\n```')
          : chat('{"result":"普通译文"}'),
    },
  });
  await app.type(input, word);
  await app.submit(input);
  await app.waitFor(`${card} >> text:${entry.definition}`);
  const body = JSON.parse(app.requests()[0].body!);
  expect(body.response_format.type).toBe('json_schema');
  expect(body.messages[0].content).toContain(
    'Explain auto-detected language in Simplified Chinese.',
  );
  expect(body.messages[0].content).toContain('Look up: {{input}}');
  expect(body.messages[0].content).not.toContain(word);
  expect(body.messages[1].content).toBe(word);
  await app.clear(input);
  await app.type(input, 'take off');
  await app.press('label:重新生成');
  await app.waitFor(`${card} >> text:普通译文`);
  expect(app.shows('id:dictionary-entry-ready')).toBe(false);
  expect(app.requests()).toHaveLength(2);
});

test('查词被明确拒绝后只去掉结构化参数，并按服务商和模型缓存', async () => {
  const other = provider('other', '第二家', {
    baseUrl: 'https://other.example.com/v1',
  });
  const storage = providerStorageWithKeys(
    provider('ready', '第一家', { model: ['demo-model', 'new-model'] }),
    other,
  );
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    height: 960,
    storage,
    network: {
      [route]: ({ body }) => {
        const request = JSON.parse(body!);
        if (request.model === 'demo-model' && request.response_format) {
          return {
            status: 400,
            body: {
              error: {
                message:
                  "Invalid parameter: 'response_format' of type 'json_schema' is not supported with this model.",
              },
            },
          };
        }
        return chat(json);
      },
      [`POST ${other.baseUrl}/chat/completions`]: chat(json),
    },
  });
  const requests = () =>
    app
      .requests()
      .filter((r) => r.url.startsWith('https://example.com/'))
      .map((r) => JSON.parse(r.body!));
  await app.type(input, word);
  await app.submit(input);
  await app.waitFor(card + ' >> text:树枝');
  await app.waitUntil(() => app.enabled(input));
  expect(requests()).toHaveLength(2);
  const [first, retry] = requests();
  expect(first.response_format.type).toBe('json_schema');
  expect(first).toEqual({ ...retry, response_format: first.response_format });
  expect(retry.response_format).toBeUndefined();
  expect(retry.messages[0].content).toContain(
    'Return only a single JSON object',
  );
  await app.submit(input);
  await app.waitUntil(() => app.requests().length >= 5 && app.enabled(input));
  expect(requests()).toHaveLength(3);
  expect(requests()[2].response_format).toBeUndefined();
  const others = app.requests().filter((r) => r.url.startsWith(other.baseUrl));
  expect(others.map((r) => JSON.parse(r.body!).response_format.type)).toEqual([
    'json_schema',
    'json_schema',
  ]);
  await app.press('id:translation-model-ready');
  await app.press('text:new-model');
  await app.waitUntil(() => requests().length === 4 && app.enabled(input));
  expect(requests()[3].response_format.type).toBe('json_schema');
  expect(app.storage()).toEqual(storage);
});

test('其他错误和普通翻译不重试，降级请求失败时只交付一次错误', async () => {
  const rejected = {
    status: 400,
    body: {
      error: {
        param: 'response_format',
        code: 'unsupported_parameter',
        message: 'private upstream',
      },
    },
  };
  const failures = [
    {
      status: 400,
      body: {
        error: {
          param: 'temperature',
          code: 'unsupported_parameter',
          message: 'Unsupported parameter: temperature',
        },
      },
    },
    {
      status: 400,
      body: {
        error: {
          param: 'response_format',
          code: 'invalid_json_schema',
          message: 'Invalid schema for response_format: required field missing',
        },
      },
    },
    { status: 422, body: 'Bad request' },
    { status: 400, body: '不支持参数：output_config.effort' },
    { status: 400, body: 'Unsupported parameter: output_config.effort' },
    {
      status: 400,
      body: {
        error: {
          code: 'unsupported_parameter',
          param: 'response_format.json_schema.strict',
        },
      },
    },
    { status: 400, body: 'Unsupported JSON Schema keyword: pattern' },
    {
      status: 400,
      body: 'Unknown parameter: response_format.json_schema.strict',
    },
    {
      status: 422,
      body: {
        detail: [
          { loc: ['body', 'response_format'], type: 'extra_forbidden' },
          { loc: ['body', 'temperature'], type: 'float_type' },
        ],
      },
    },
    {
      status: 400,
      body: 'response_format is not supported' + ' '.repeat(8200),
    },
    { status: 401, body: 'response_format is not supported' },
    { status: 429, body: 'response_format is not supported' },
    { status: 500, body: 'response_format is not supported' },
  ];
  let response: { status: number; body: unknown } = rejected;
  const app = await open('./fixtures/TranslationTasks.tsx', {
    ...viewport,
    host: {},
    storage: storageWithDictionary({}),
    network: { [route]: () => response },
  });
  const events = () =>
    JSON.parse(
      app
        .texts()
        .find((s) => s.startsWith('任务事件 '))!
        .slice(5),
    ) as string[];
  await app.host.send('start', { id: 'plain', text: 'two words' });
  await app.waitUntil(() => events().length === 1);
  expect(app.requests()).toHaveLength(1);
  for (const [i, failure] of failures.entries()) {
    response = failure;
    await app.host.send('translate-text', word);
    await app.waitUntil(() => events().length === i + 2);
    expect(app.requests()).toHaveLength(i + 2);
    expect(JSON.parse(app.requests().at(-1)!.body!).response_format.type).toBe(
      'json_schema',
    );
  }
  response = rejected;
  await app.host.send('translate-text', word);
  await app.waitUntil(() => events().length === failures.length + 2);
  expect(app.requests()).toHaveLength(failures.length + 3);
  expect(
    JSON.parse(app.requests().at(-1)!.body!).response_format,
  ).toBeUndefined();
  await app.host.send('translate-text', word);
  await app.waitUntil(() => events().length === failures.length + 3);
  expect(app.requests()).toHaveLength(failures.length + 5);
  expect(JSON.parse(app.requests().at(-2)!.body!).response_format.type).toBe(
    'json_schema',
  );
  expect(events().every((e) => e.endsWith(':error'))).toBe(true);
  expect(app.texts().join('')).not.toContain('private upstream');
});

test('重试期间可取消查词，取消后不再交付词条', async () => {
  const app = await open('./fixtures/TranslationTasks.tsx', {
    ...viewport,
    host: {},
    storage: storageWithDictionary({}),
    network: {
      [route]: ({ body }) =>
        JSON.parse(body!).response_format
          ? { status: 400, body: "Unknown parameter: 'response_format'." }
          : { headers, body: '', open: true },
    },
  });
  await app.host.send('translate-text', word);
  await app.waitUntil(() => app.requests().length === 2);
  await app.press(card + ' >> label:停止翻译');
  await app.waitUntil(() =>
    app.texts().some((text) => text.includes(':cancelled')),
  );
  expect(app.shows(card + ' >> text:已取消翻译')).toBe(true);
  expect(app.requests()).toHaveLength(2);
});

test('分段词典中断保留已完成的释义，错误不显示上游正文', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: storageWithDictionary({}),
    network: {
      [route]: chat(
        '{"result":{"definition":"树枝",',
        '"term":"private-unfinished',
      ),
    },
  });
  await app.type(input, word);
  await app.submit(input);
  await app.waitFor('text:模型返回的内容不完整或格式有误，请重新生成。');
  expect(app.shows(`${card} >> text:树枝`)).toBe(true);
  expect(app.enabled(card + ' >> label:复制译文')).toBe(false);
  expect(app.texts().join('')).not.toContain('private-unfinished');
  expect(app.requests()).toHaveLength(1);
});

test('并行查词可单独停止和重新生成，清空时取消当前请求', async () => {
  const second = provider('other', '第二家', {
    baseUrl: 'https://other.example.com/v1',
  });
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    height: 950,
    clock: {},
    storage: providerStorageWithKeys(provider('ready', '第一家'), second),
    network: {
      [route]: { ...chat(json), delay: 1200 },
      [`POST ${second.baseUrl}/chat/completions`]: chat(json),
    },
  });
  await app.type(input, word);
  await app.submit(input);
  await app.waitFor('id:translation-result-other >> text:树枝');
  await app.press(card + ' >> label:停止翻译');
  await app.waitFor(card + ' >> text:已取消翻译');
  await app.press(card + ' >> label:重新生成');
  await app.waitUntil(() => app.requests().length === 3);
  await app.clock!.runFor(1300);
  await app.waitFor(card + ' >> text:树枝');
  expect(app.shows('id:translation-result-other >> text:树枝')).toBe(true);
  await app.press(card + ' >> label:重新生成');
  await app.waitUntil(() => app.requests().length === 4);
  await app.press('label:清空原文');
  await app.clock!.runFor(1500);
  expect(app.shows('text:树枝')).toBe(false);
  expect(app.value(input)).toBe('');
});

test('无效 JSON 终止查词，服务商正文不进入卡片，手动重试可恢复', async () => {
  let count = 0;
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: storageWithDictionary({}),
    network: {
      [route]: () => chat(count++ === 0 ? 'private upstream response' : json),
    },
  });
  await app.type(input, word);
  await app.submit(input);
  await app.waitFor('text:模型返回的内容不完整或格式有误，请重新生成。');
  expect(app.texts().join('')).not.toContain('private upstream response');
  await app.press('label:重新生成');
  await app.waitFor(card + ' >> text:树枝');
  expect(app.requests()).toHaveLength(2);
});

test('同一单词重新生成和切换模型时读取最新的自动查词设置', async () => {
  const app = await open('./fixtures/Windows.tsx', {
    ...viewport,
    width: 1200,
    height: 800,
    host: {},
    storage: providerStorageWithKeys(
      provider('ready', '测试服务商', { model: ['demo-model', 'new-model'] }),
    ),
    network: {
      [route]: ({ body }) =>
        JSON.parse(body!).response_format ? chat(json) : chat('普通译文'),
    },
  });
  await app.press('id:settings-prompts');
  await app.press('id:prompts-mode-dictionary');
  const automatic = 'id:dictionary-automatic';
  await app.waitFor(automatic);
  expect(app.accessibility(automatic)?.checked).toBe('true');
  await app.host.send('open-translate');
  expect(app.shows('label:翻译模式')).toBe(false);
  await app.type(input, word);
  await app.submit(input);
  await app.waitFor(card + ' >> text:树枝');
  expect(app.shows('label:改用普通翻译')).toBe(false);

  await app.host.send('open-settings');
  await app.press(automatic);
  await app.waitUntil(() => app.accessibility(automatic)?.checked === 'false');
  await app.host.send('open-translate');
  expect(app.requests()).toHaveLength(1);
  await app.press(card + ' >> label:重新生成');
  await app.waitUntil(() => app.requests().length === 2 && app.enabled(input));
  expect(JSON.parse(app.requests()[1].body!).response_format).toBeUndefined();
  await app.waitFor(card + ' >> text:普通译文');
  expect(app.shows('label:用词典查找')).toBe(false);

  await app.host.send('open-settings');
  await app.press(automatic);
  await app.waitUntil(() => app.accessibility(automatic)?.checked === 'true');
  await app.host.send('open-translate');
  await app.press('id:translation-model-ready');
  await app.press('text:new-model');
  await app.waitFor(card + ' >> text:树枝');
  expect(app.requests()).toHaveLength(3);
  expect(JSON.parse(app.requests()[2].body!).model).toBe('new-model');
});

for (const api of llmResponses) {
  const stream = (api.deltas + api.end)
    .replaceAll('"第一段译文"', JSON.stringify(json))
    .replaceAll('"第一段"', JSON.stringify(json.slice(0, split)))
    .replaceAll('"译文"', JSON.stringify(json.slice(split)));
  test(`${api.title} 明确拒绝结构化输出时重试并解析词条`, async () => {
    const responses = api.protocol === 'responses';
    const rejection = responses
      ? {
          status: 400,
          body: { error: { message: "Unsupported parameter: 'text.format'" } },
        }
      : {
          status: 422,
          body: {
            detail: [
              { loc: ['body', 'output_config'], type: 'extra_forbidden' },
            ],
          },
        };
    let attempts = 0;
    const app = await open('./fixtures/Translate.tsx', {
      ...viewport,
      storage: providerStorageWithKeys(
        provider('ready', '服务商', { protocol: api.protocol }),
      ),
      network: {
        [api.completionRoute]: () =>
          attempts++ === 0 ? rejection : { headers, body: stream },
      },
    });
    await app.type(input, word);
    await app.submit(input);
    await app.waitFor(card + ' >> text:树枝');
    await app.waitUntil(() => app.enabled(input));
    expect(app.requests()).toHaveLength(2);
    const [first, retry] = app.requests().map((r) => JSON.parse(r.body!));
    const field = responses ? 'text' : 'output_config';
    expect(first[field].format.type).toBe('json_schema');
    expect(retry[field]?.format).toBeUndefined();
  });

  test(`${api.title} 外部提交单词发送结构化约束，增量事件与终态按请求分发`, async () => {
    const app = await open('./fixtures/TranslationTasks.tsx', {
      ...viewport,
      host: {},
      storage: providerStorageWithKeys(
        provider('ready', '服务商', { protocol: api.protocol }),
      ),
      network: { [api.completionRoute]: { headers, body: stream } },
    });
    await app.host.send('translate-text', word);
    await app.waitFor(`${card} >> text:${entry.exampleTranslation}`);
    await app.waitUntil(() => app.enabled(input));
    const body = JSON.parse(app.requests()[0].body!);
    const format =
      api.protocol === 'responses'
        ? body.text.format
        : body.output_config.format;
    expect(format.type).toBe('json_schema');
    expect(format.schema.required).toEqual(['result']);
    expect(format.schema.properties.result.anyOf[1].required.sort()).toEqual(
      [...dictionarySchema.required].sort(),
    );
    const events: string[] = JSON.parse(
      app
        .texts()
        .find((line) => line.startsWith('任务事件 '))!
        .slice(5),
    );
    expect(events.map((event) => event.split(':')[1])).toEqual([
      'dictionary',
      'dictionary',
      'done',
    ]);
  });
}

test('Messages 拒绝思考等级或共享父字段时不降级，明确拒绝格式才重试', async () => {
  const api = llmResponses[1];
  const failures = [
    { error: { message: '不支持参数：output_config.effort' } },
    { error: { param: 'output_config.effort', code: 'unsupported_parameter' } },
    { detail: [{ loc: ['body', 'output_config'], type: 'extra_forbidden' }] },
    { error: { message: 'Unsupported parameter: output_config' } },
    { error: { message: '不支持参数：output_config.format' } },
  ];
  let index = 0;
  const app = await open('./fixtures/TranslationTasks.tsx', {
    ...viewport,
    host: {},
    storage: providerStorageWithKeys(
      provider('ready', '代理', {
        protocol: api.protocol,
        modelThinking: { 'demo-model': 'high' },
      }),
    ),
    network: {
      [api.completionRoute]: () => ({ status: 400, body: failures[index] }),
    },
  });
  for (index = 0; index < failures.length; index++) {
    await app.host.send('translate-text', word);
    await app.waitUntil(() =>
      app
        .texts()
        .some(
          (t) =>
            t.startsWith('任务事件 ') &&
            JSON.parse(t.slice(5)).length === index + 1,
        ),
    );
    expect(app.requests()).toHaveLength(index === 4 ? 6 : index + 1);
    expect(JSON.parse(app.requests()[index].body!).output_config).toMatchObject(
      {
        effort: 'high',
        format: { type: 'json_schema' },
      },
    );
    if (index === 0)
      expect(app.texts().join('')).toContain('接口拒绝了思考参数');
  }
  expect(JSON.parse(app.requests().at(-1)!.body!).output_config).toEqual({
    effort: 'high',
  });
});

test('目录一致不支持结构化输出时首次查词直接使用提示词', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: providerStorageWithKeys(
      provider('ready', '代理', {
        model: ['@cf/qwen/qwen2.5-coder-32b-instruct'],
      }),
    ),
    network: { [route]: chat(json) },
  });
  await app.type(input, word);
  await app.submit(input);
  await app.waitFor('id:dictionary-entry-ready');
  expect(app.requests()).toHaveLength(1);
  expect(JSON.parse(app.requests()[0].body!).response_format).toBeUndefined();
});

test('关闭思考优化时不注入自动预设', async () => {
  const storage = storageWithDictionary({});
  const config = JSON.parse(storage['vadu.config']);
  Object.assign(config.profiles[0], {
    model: ['custom-model'],
    providerOptions: '{"top_p":0.9}',
  });
  config.settings.general.thinkingStrategy = 'default';
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: { ...storage, 'vadu.config': JSON.stringify(config) },
    network: { [route]: chat(json) },
  });
  await app.paste(input, { text: word });
  await app.submit(input);
  await app.waitFor('id:dictionary-entry-ready');
  expect(app.requests().length).toBe(1);
  const body = JSON.parse(app.requests()[0].body!);
  expect(body.response_format.type).toBe('json_schema');
  expect(body.enable_thinking).toBeUndefined();
  expect(body.top_p).toBe(0.9);
});
