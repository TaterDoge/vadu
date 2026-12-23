import { expect, open, type OpenOptions, test } from 'nsh/test';

import {
  plainTranslationBody,
  translationBody,
} from './fixtures/llm-responses';
import { provider, providerStorageWithKeys } from './fixtures/provider-config';

const sourceInput = 'id:translation-source-input';
const result = 'id:translation-result-ready';
const firstText = 'Hello, I would like to order a coffee.\nC++ & #1 = 100% ☕';
const nextText = 'Hello, I would like to reserve a table for two people.';

function openVadu(options: OpenOptions = {}) {
  const storage = providerStorageWithKeys(provider('ready', '测试服务商'));
  const config = JSON.parse(storage['vadu.config']);
  config.settings.general.secondTargetLanguage = 'zh-Hans';
  storage['vadu.config'] = JSON.stringify(config);
  return open('../App.tsx', {
    platform: 'macos',
    storage,
    clock: {},
    network: {
      'POST https://example.com/v1/chat/completions': (request) => {
        const { messages } = JSON.parse(request.body!);
        const first = messages[1].content.endsWith(firstText);
        return {
          delay: first ? 3000 : 0,
          headers: { 'content-type': 'text/event-stream' },
          body: first
            ? plainTranslationBody('旧译文')
            : translationBody('新译文'),
        };
      },
    },
    ...options,
  });
}

function link(text: string) {
  return `vadu://translate?text=${encodeURIComponent(text)}`;
}

test('冷启动接收原文与目标语言，运行中复用浮窗并替换翻译', async () => {
  const app = await openVadu({ urlScheme: `${link(firstText)}&target=ja` });
  const storage = app.storage();
  const window = app.window('translate');

  await app.waitFor(sourceInput);
  expect(app.window('main').state()).toBeNull();
  expect(window.state()).toMatchObject({ visible: true, focused: true });
  expect(app.value(sourceInput)).toBe(firstText);
  await app.waitUntil(() => app.requests().length === 1);
  const firstMessages = JSON.parse(app.requests()[0].body!).messages;
  expect(firstMessages[0].content).toContain('from English to Japanese');
  expect(firstMessages[1].content).toContain(firstText);
  expect(app.shows(`${result} >> label:停止翻译`)).toBe(true);
  await app.press('label:固定窗口');

  await app.openWithUrl(`${link(nextText)}&command=ignored&profile=ignored`);
  await app.waitFor(`${result} >> text:新译文`);
  expect(app.count(sourceInput)).toBe(1);
  expect(app.value(sourceInput)).toBe(nextText);
  expect(app.shows('label:取消固定窗口')).toBe(true);
  expect(app.requests()).toHaveLength(2);
  const nextMessages = JSON.parse(app.requests()[1].body!).messages;
  expect(nextMessages[0].content).toContain(
    'from English to Simplified Chinese',
  );
  expect(nextMessages[1].content).toContain(nextText);
  await app.wait(3000);
  expect(app.shows(`${result} >> text:旧译文`)).toBe(false);
  expect(app.storage()).toEqual(storage);
});

test('链接附带的重新打开事件保留翻译浮窗，macOS 单独重新打开也不显示设置', async () => {
  const app = await openVadu();
  const main = app.window('main');
  const window = app.window('translate');

  // macOS 和 Linux 先投递链接，Windows 先投递 reopen。
  await app.openWithUrl(link(nextText));
  await app.reopen();
  await app.wait(150);
  expect(main.state()).toBeNull();
  expect(window.state()).toMatchObject({ visible: true, focused: true });

  await app.reopen();
  await app.openWithUrl(link(nextText));
  await app.wait(150);
  expect(main.state()).toBeNull();
  expect(window.state()).toMatchObject({ visible: true, focused: true });

  await app.reopen();
  await app.wait(150);
  expect(main.state()).toBeNull();
});

test('无效链接忽略，未登记的目标语种沿用通用设置', async () => {
  const app = await openVadu({ urlScheme: 'vadu://settings?text=hello' });
  const window = app.window('translate');

  for (const url of [
    'vadu://translation?text=hello',
    'vadu://translate/settings?text=hello',
    'vadu://user@translate?text=hello',
    'vadu://translate',
    'vadu://translate?text=%20%0A',
    'vadu://[translate?text=hello',
    `vadu://translate?text=${'x'.repeat(16 * 1024)}`,
  ]) {
    await app.openWithUrl(url);
    expect(window.state()).toBeNull();
    expect(app.window('main').state()).toBeNull();
  }
  expect(app.requests()).toEqual([]);

  await app.openWithUrl(`${link(nextText)}&target=unregistered`);
  await app.waitFor(`${result} >> text:新译文`);
  expect(app.requests()).toHaveLength(1);
  const { messages } = JSON.parse(app.requests()[0].body!);
  expect(messages[0].content).toContain('from English to Simplified Chinese');
  expect(app.value(sourceInput)).toBe(nextText);

  await app.press('id:translation-source-language');
  await app.press('id:translation-source-language-popover >> text:日语');
  await app.press('id:translation-language');
  await app.press('id:translation-language-popover >> text:日语');
  await app.waitUntil(() => app.requests().length === 2);
  await app.openWithUrl(link(nextText));
  await app.waitUntil(() => app.requests().length === 3);
  const nextMessages = JSON.parse(app.requests()[2].body!).messages;
  expect(nextMessages[0].content).toContain(
    'from English to Simplified Chinese',
  );
});
