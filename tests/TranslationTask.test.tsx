import { expect, open, test } from 'nsh/test';

import { Translation } from '../src/api/translation-task';
import { llmResponses } from './fixtures/llm-responses';
import { provider, providerStorageWithKeys } from './fixtures/provider-config';

function openTasks() {
  return open('./fixtures/TranslationTasks.tsx', {
    platform: 'macos',
    storage: providerStorageWithKeys(provider('ready', '测试服务商')),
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

test('程序提交唤起浮窗，直接翻译原文并可再次提交', async () => {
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
  expect(
    app.requests().map(({ body }) => JSON.parse(body!).messages[1].content),
  ).toEqual([first, next]);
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

for (const api of llmResponses) {
  test(`${api.title} 分段交付译文，协议失败保留已收到的文本`, async () => {
    let failed = false;
    const app = await open('./fixtures/TranslationTasks.tsx', {
      platform: 'macos',
      storage: providerStorageWithKeys(
        provider('ready', '测试服务商', { protocol: api.protocol }),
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
    } else {
      expect(body.max_tokens).toBeGreaterThan(0);
      expect(JSON.stringify(body.messages)).toContain('示例原文');
      expect(JSON.stringify(body.system)).toContain('Translate');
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
