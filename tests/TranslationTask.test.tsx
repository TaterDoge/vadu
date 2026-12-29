import { expect, open, test } from 'nsh/test';

import { Translation } from '../src/api/translation-task';
import type { TranslationPrompt } from '../src/feature/settings/prompts/config';
import { llmResponses, plainTranslationBody } from './fixtures/llm-responses';
import { provider, providerStorageWithKeys } from './fixtures/provider-config';

function withPrompts(
  storage: Record<string, string>,
  ...custom: TranslationPrompt[]
) {
  const document = JSON.parse(storage['vadu.config']);
  document.settings.dictionary.automatic = false;
  document.settings.translationPrompts = { activeId: 'standard', custom };
  return { ...storage, 'vadu.config': JSON.stringify(document) };
}

function openTasks(...custom: TranslationPrompt[]) {
  return open('./fixtures/TranslationTasks.tsx', {
    platform: 'macos',
    storage: withPrompts(
      providerStorageWithKeys(provider('ready', '测试服务商')),
      ...custom,
    ),
    clock: {},
    host: {},
    network: {
      'POST https://example.com/v1/chat/completions': {
        headers: { 'content-type': 'text/event-stream' },
        delay: 2000,
        body: 'data: {"choices":[{"delta":{"content":"译文"}}]}\n\ndata: [DONE]\n\n',
      },
    },
  });
}

function events(app: Awaited<ReturnType<typeof openTasks>>): string[] {
  const text = app.texts().find((line) => line.startsWith('任务事件 '));
  return JSON.parse(text!.slice('任务事件 '.length));
}

test('拒绝未注册的源语言', () => {
  const failure = Translation.start(
    {
      requestId: 'bad-source',
      profileId: 'ready',
      model: 'demo-model',
      text: '示例',
      source: 'xx-not-a-language',
      target: 'en',
    },
    () => {},
  );
  expect(failure).toMatchObject({ code: 'UNSUPPORTED_LANGUAGE' });
});

test('重复 ID 拒绝受理，取消只结束对应请求一次，其他请求继续', async () => {
  const app = await openTasks();
  await app.host.send('start', 'first');
  await app.host.send('start', 'first');
  await app.host.send('start', 'second');
  await app.waitUntil(() => app.requests().length === 2);
  await app.host.send('cancel', 'first');
  await app.host.send('cancel', 'first');
  await app.wait(2100);
  expect(events(app)).toEqual([
    'first:INVALID_CONFIG',
    'first:cancelled',
    'second:delta',
    'second:done',
  ]);
});

test('程序提交唤起浮窗，使用默认模板翻译并可再次提交', async () => {
  const app = await openTasks();
  const input = 'id:translation-source-input';
  const window = app.window('translate');
  await app.host.send('translate-text', ' \n ');
  expect(window.state()).toBeNull();
  expect(app.requests()).toEqual([]);

  const first = ' 第一行\n第二行 ';
  await app.host.send('translate-text', first);
  await app.waitUntil(() => app.requests().length === 1);
  expect(window.state()).toMatchObject({ visible: true, focused: true });
  expect(app.value(input)).toBe(first);

  const next = '下一段原文';
  await app.host.send('translate-text', next);
  await app.waitFor('id:translation-result-ready >> text:译文');
  expect(app.value(input)).toBe(next);
  const [system] = JSON.parse(app.requests()[0].body!).messages;
  expect(system.role).toBe('system');
  expect(system.content).toContain(
    'You are a professional English native translator who needs to fluently translate text into English.',
  );
  expect(system.content).toContain('## Translation Rules');
  expect(system.content).toContain('Omit the text used to frame it.');
  expect(
    app.requests().map(({ body }) => JSON.parse(body!).messages[1].content),
  ).toEqual([
    'Translate to English:\n\n\n' + first,
    'Translate to English:\n\n\n' + next,
  ]);
});

test('同一会话切换提示词后只使用选中的模板，变量只替换一次', async () => {
  const app = await openTasks(
    {
      id: 'formal',
      name: '正式',
      systemPrompt: 'Formal {{sourceLanguage}} → {{targetLanguage}}.',
      prompt: 'Original:\n{{input}}',
    },
    {
      id: 'casual',
      name: '日常',
      systemPrompt: 'Conversational.',
      prompt: '{{input}}',
    },
  );
  const original = 'Source with {{targetLanguage}} and $&';
  const systemMessages: string[] = [];
  for (const [index, id] of (
    ['formal', 'casual', 'standard', 'natural'] as const
  ).entries()) {
    await app.host.send('select-prompt', id);
    await app.waitUntil(
      () =>
        JSON.parse(app.storage()['vadu.config']).settings.translationPrompts
          .activeId === id,
    );
    await app.host.send('start', {
      id: 'prompt-' + index,
      text: original,
      source: 'en',
    });
    await app.waitUntil(() => app.requests().length === index + 1);
    const [system, user] = JSON.parse(app.requests()[index].body!).messages;
    expect(system.role).toBe('system');
    expect(user).toMatchObject({
      role: 'user',
      content: {
        formal: 'Original:\n' + original,
        casual: original,
        standard: 'Translate to Japanese:\n\n\n' + original,
        natural: 'Translate to Japanese:\n\n\n' + original,
      }[id],
    });
    expect(system.content).toContain(
      "Translate the user's text from English to Japanese.",
    );
    expect(system.content).toContain(
      'Preserve the spatial layout of the input',
    );
    expect(system.content).not.toContain(original);
    systemMessages.push(system.content);
  }
  expect(systemMessages[0]).toContain(
    'Translate only the source passage in the user message.',
  );
  expect(systemMessages[0]).toContain('Formal English → Japanese.');
  expect(systemMessages[1]).not.toContain('Omit the text used to frame it.');
  expect(systemMessages[1]).toContain('Conversational.');
  expect(systemMessages[1]).not.toContain('Formal English');
  expect(systemMessages[2]).toContain(
    'professional Japanese native translator',
  );
  expect(systemMessages[2]).not.toContain('Formal English');
  expect(systemMessages[2]).not.toContain('Conversational.');
  expect(systemMessages[3]).toContain(
    'Use idiomatic wording and natural sentence structure in Japanese.',
  );
});

test('关闭进行中翻译的浮窗立即取消任务，重开后旧响应不进入新窗口', async () => {
  const app = await openTasks();
  await app.host.send('open-translate');
  await app.type('id:translation-source-input', '示例');
  await app.submit('id:translation-source-input');
  await app.waitUntil(() => app.requests().length === 1);
  await app.window('translate').pressClose();
  await app.waitUntil(() => events(app).length === 1, { timeout: 500 });
  expect(events(app)[0].endsWith(':cancelled')).toBe(true);
  await app.host.send('open-translate');
  await app.wait(2100);
  expect(app.value('id:translation-source-input')).toBe('');
  const disclosure = 'id:translation-result-ready >> label:测试服务商翻译内容';
  expect(app.accessibility(disclosure)?.expanded).toBe(false);
  expect(app.shows('id:translation-result-ready >> text:译文')).toBe(false);
  await app.window('translate').pressClose();
  expect(events(app)).toHaveLength(1);
});

test('翻译进行中不显示工具栏终止按钮', async () => {
  const app = await openTasks();
  const input = 'id:translation-source-input';
  await app.host.send('open-translate');
  await app.type(input, '示例');
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 1);

  expect(app.window('translate').state()?.visible).toBe(true);
  expect(app.value(input)).toBe('示例');
  expect(app.enabled(input)).toBe(false);
  expect(app.shows('label:取消翻译')).toBe(false);
});

test('翻译中清空原文会取消请求并收起结果', async () => {
  const app = await openTasks();
  const input = 'id:translation-source-input';
  await app.host.send('open-translate');
  await app.type(input, '示例');
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 1);

  await app.press('label:清空原文');
  expect(events(app).map((event) => event.split(':')[1])).toEqual([
    'cancelled',
  ]);
  expect(app.value(input)).toBe('');
  const disclosure = 'id:translation-result-ready >> label:测试服务商翻译内容';
  expect(app.accessibility(disclosure)?.expanded).toBe(false);
});

for (const api of llmResponses) {
  test(`${api.title} 分段交付译文，协议失败保留已收到的文本`, async () => {
    let failed = false;
    const instruction = 'Use a technical writing style.';
    const app = await open('./fixtures/TranslationTasks.tsx', {
      platform: 'macos',
      storage: withPrompts(
        providerStorageWithKeys(
          provider('ready', '测试服务商', { protocol: api.protocol }),
        ),
        {
          id: 'technical',
          name: '技术',
          systemPrompt: instruction,
          prompt: '{{input}}',
        },
      ),
      host: {},
      network: {
        [api.completionRoute]: () => ({
          headers: { 'content-type': 'text/event-stream' },
          body: api.deltas + (failed ? api.error : api.end),
        }),
      },
    });
    const input = 'id:translation-source-input';
    const card = 'id:translation-result-ready';
    await app.host.send('select-prompt', 'technical');
    await app.waitUntil(
      () =>
        JSON.parse(app.storage()['vadu.config']).settings.translationPrompts
          .activeId === 'technical',
    );
    await app.host.send('translate-text', '示例原文');
    await app.waitUntil(() => events(app).at(-1)?.endsWith(':done') === true);
    expect(events(app).map((event) => event.split(':')[1])).toEqual([
      'delta',
      'delta',
      'done',
    ]);
    expect(app.shows(`${card} >> text:第一段译文`)).toBe(true);
    const request = app.requests()[0];
    expect(request.headers).toMatchObject(api.auth);
    const body = JSON.parse(request.body!);
    expect(body).toMatchObject({ model: 'demo-model', stream: true });
    if (api.protocol === 'responses') {
      expect(body.store).toBe(false);
      expect(JSON.stringify(body.input)).toContain('示例原文');
      expect(body.instructions).toContain(instruction);
    } else {
      expect(body.max_tokens).toBeGreaterThan(0);
      expect(JSON.stringify(body.messages)).toContain('示例原文');
      expect(JSON.stringify(body.system)).toContain('Translate');
      expect(JSON.stringify(body.system)).toContain(instruction);
    }

    failed = true;
    await app.submit(input);
    await app.waitFor(`${card} >> text:服务商返回的响应格式无效或不完整。`);
    expect(events(app).map((event) => event.split(':')[1])).toEqual([
      'delta',
      'delta',
      'done',
      'delta',
      'delta',
      'error',
    ]);
    expect(app.shows(`${card} >> text:第一段译文`)).toBe(true);
    expect(app.shows('text:upstream-private')).toBe(false);

    failed = false;
    await app.host.send('start', {
      id: 'cancel-buffered',
      cancelOnDelta: true,
    });
    await app.waitUntil(
      () => events(app).at(-1) === 'cancel-buffered:cancelled',
    );
    expect(
      events(app).filter((event) => event.startsWith('cancel-buffered:')),
    ).toEqual(['cancel-buffered:delta', 'cancel-buffered:cancelled']);
  });

  test(`${api.title} 关闭浮窗取消等待中的翻译`, async () => {
    const app = await open('./fixtures/TranslationTasks.tsx', {
      platform: 'macos',
      storage: providerStorageWithKeys(
        provider('ready', '测试服务商', { protocol: api.protocol }),
      ),
      host: {},
      clock: {},
      network: {
        [api.completionRoute]: {
          delay: 2000,
          headers: { 'content-type': 'text/event-stream' },
          body: api.deltas + api.end,
        },
      },
    });
    await app.host.send('translate-text', '示例原文');
    await app.waitUntil(() => app.requests().length === 1);
    await app.window('translate').pressClose();
    await app.waitUntil(() => events(app).length === 1, { timeout: 500 });
    await app.wait(2100);
    expect(events(app).map((event) => event.split(':')[1])).toEqual([
      'cancelled',
    ]);
  });
}

for (const protocol of [
  'chat-completions',
  'responses',
  'anthropic-messages',
] as const) {
  test(`${protocol} 经代理发送当前模型的思考参数并保留手动选项`, async () => {
    const api = llmResponses.find((item) => item.protocol === protocol);
    const model =
      protocol === 'chat-completions'
        ? 'o3'
        : protocol === 'responses'
          ? 'gpt-5.1'
          : 'claude-sonnet-4-6';
    const app = await open('./fixtures/TranslationTasks.tsx', {
      platform: 'macos',
      host: {},
      storage: providerStorageWithKeys(
        provider('ready', '代理', {
          model: ['demo-model', model],
          protocol,
          modelThinking: {
            [model]: protocol === 'chat-completions' ? 'auto' : 'none',
          },
          providerOptions:
            protocol === 'chat-completions' ? '{"seed":42}' : '{"top_p":0.8}',
        }),
      ),
      network: {
        [api?.completionRoute ??
        'POST https://example.com/v1/chat/completions']: {
          headers: { 'content-type': 'text/event-stream' },
          body: api ? api.deltas + api.end : plainTranslationBody('OK'),
        },
      },
    });
    await app.host.send('start', { id: 'fast', model });
    await app.waitUntil(() => app.requests().length === 1);
    const body = JSON.parse(app.requests()[0].body!);
    if (protocol === 'chat-completions') {
      expect(body.seed).toBe(42);
      expect(body.temperature).toBeUndefined();
      expect(body.reasoning_effort).toBe('low');
    } else if (protocol === 'responses') {
      expect(body.top_p).toBe(0.8);
      expect(body.reasoning.effort).toBe('none');
    } else {
      expect(body.top_p).toBe(0.8);
      expect(body.temperature).toBeUndefined();
      expect(body.thinking.type).toBe('disabled');
    }
  });
}

test('Google 手动控制在最终请求中排除所有自动思考字段', async () => {
  const model = 'google/gemini-3.5-flash';
  const providerOptions =
    '{"extra_body":{"google":{"thinking_config":{"thinking_level":"low"}}}}';
  const app = await open('./fixtures/TranslationTasks.tsx', {
    platform: 'macos',
    host: {},
    storage: providerStorageWithKeys(
      provider('ready', '代理', { model: [model], providerOptions }),
    ),
    network: {
      'POST https://example.com/v1/chat/completions': ({ body }) =>
        'reasoning_effort' in JSON.parse(body!)
          ? { status: 400, body: 'Unsupported parameter: reasoning_effort' }
          : {
              headers: { 'content-type': 'text/event-stream' },
              body: plainTranslationBody('OK'),
            },
    },
  });
  for (const preset of ['combined', 'high', 'auto']) {
    await app.host.send('change-profile', {
      id: 'ready',
      changes: { modelThinking: { [model]: preset } },
    });
    await app.host.send('start', { id: preset, model });
    await app.waitUntil(() => events(app).includes(preset + ':done'));
    const body = JSON.parse(app.requests().at(-1)!.body!);
    expect(body.extra_body).toEqual(JSON.parse(providerOptions).extra_body);
    for (const field of [
      'reasoning_effort',
      'reasoning',
      'enable_thinking',
      'thinking',
      'chat_template_kwargs',
    ])
      expect(body[field]).toBeUndefined();
  }
  expect(app.requests()).toHaveLength(3);
});

for (const protocol of [
  'chat-completions',
  'responses',
  'anthropic-messages',
] as const) {
  test(
    protocol + ' 组合参数被拒绝时不自动重试，单独停用后下一次请求恢复',
    async () => {
      const api = llmResponses.find((a) => a.protocol === protocol);
      const app = await open('./fixtures/TranslationTasks.tsx', {
        platform: 'macos',
        host: {},
        storage: providerStorageWithKeys(
          provider('ready', '严格接口', { protocol }),
        ),
        network: {
          [api?.completionRoute ??
          'POST https://example.com/v1/chat/completions']: ({ body }) =>
            'enable_thinking' in JSON.parse(body!)
              ? {
                  status: 400,
                  body: {
                    error: {
                      code: 'unknown_parameter',
                      param: 'enable_thinking',
                    },
                  },
                }
              : {
                  headers: { 'content-type': 'text/event-stream' },
                  body: api ? api.deltas + api.end : plainTranslationBody('OK'),
                },
        },
      });
      await app.host.send('start', 'first');
      await app.waitUntil(() => events(app).includes('first:error'));
      expect(app.requests()).toHaveLength(1);
      expect(JSON.parse(app.requests()[0].body!)).toMatchObject({
        enable_thinking: false,
        thinking: { type: 'disabled' },
        reasoning_effort: 'none',
        reasoning: { effort: 'none' },
        chat_template_kwargs: { enable_thinking: false },
      });
      await app.host.send('change-profile', {
        id: 'ready',
        changes: { modelThinking: { 'demo-model': 'default' } },
      });
      await app.host.send('start', 'second');
      await app.waitUntil(() => events(app).includes('second:done'));
      expect(app.requests()).toHaveLength(2);
      const second = JSON.parse(app.requests()[1].body!);
      for (const field of [
        'reasoning_effort',
        'reasoning',
        'enable_thinking',
        'thinking',
        'chat_template_kwargs',
      ])
        expect(second[field]).toBeUndefined();
    },
  );
}

test('原生层合并组合参数，保留路由 ID、嵌套选项和 64 位整数', async () => {
  const model = 'custom/aliased-model';
  const app = await open('./fixtures/TranslationTasks.tsx', {
    platform: 'macos',
    host: {},
    storage: providerStorageWithKeys(
      provider('ready', '代理', {
        model: [model],
        providerOptions:
          '{"seed":9007199254740993,"reasoning":{"summary":"auto"},"chat_template_kwargs":{"size":18446744073709551615,"language":"zh"}}',
      }),
    ),
    network: {
      'POST https://example.com/v1/chat/completions': {
        headers: { 'content-type': 'text/event-stream' },
        body: plainTranslationBody('OK'),
      },
    },
  });
  await app.host.send('start', { id: 'custom', model });
  await app.waitUntil(() => app.requests().length === 1);
  const raw = app.requests()[0].body!;
  expect(raw).toContain('9007199254740993');
  expect(raw).toContain('18446744073709551615');
  expect(JSON.parse(raw)).toMatchObject({
    model,
    enable_thinking: false,
    thinking: { type: 'disabled' },
    reasoning: { effort: 'none', summary: 'auto' },
    chat_template_kwargs: { enable_thinking: false, language: 'zh' },
    reasoning_effort: 'none',
  });
});
