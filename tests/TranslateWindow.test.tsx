import { expect, open, type OpenOptions, test } from 'nsh/test';

import { googleSpeechUrls, youdaoSpeechUrl } from '../src/api/speech/urls';
import type { SpeechProvider } from '../src/feature/settings';
import {
  plainTranslationBody,
  translationBody,
} from './fixtures/llm-responses';
import {
  provider,
  providerStorage,
  providerStorageWithKeys,
} from './fixtures/provider-config';

const viewport = {
  width: 480,
  height: 320,
  platform: 'macos',
  locale: 'zh-Hans-CN',
} as const;

test('翻译窗口保留截图分区，原文编辑不触发翻译', async () => {
  const app = await open('./fixtures/Translate.tsx', viewport);
  const initialStorage = app.storage();

  expect(app.shows('label:翻译工作台')).toBe(true);
  expect(app.shows('id:translation-toolbar')).toBe(true);
  expect(app.shows('id:translation-source-panel')).toBe(true);
  const toolbar = app.layout('id:translation-toolbar')!;
  const sourcePanel = app.layout('id:translation-source-panel')!;
  expect(toolbar.height).toBe(28);
  expect(sourcePanel.y).toBe(toolbar.y + toolbar.height);
  expect(app.layout('label:固定窗口')).toMatchObject({
    x: sourcePanel.x,
    y: toolbar.y + 2,
    width: 24,
    height: 24,
  });
  expect(app.layout('label:打开设置')).toMatchObject({
    x: sourcePanel.x + sourcePanel.width - 24,
    y: toolbar.y + 2,
    width: 24,
    height: 24,
  });
  expect(app.shows('id:translation-results')).toBe(true);
  expect(app.shows('text:简体中文')).toBe(true);
  await app.waitFor('text:尚未配置翻译服务');
  expect(app.enabled('label:前往设置')).toBe(true);
  expect(app.enabled('label:目标语言')).toBe(true);
  expect(app.shows('label:源语言')).toBe(false);
  expect(app.shows('id:translation-language-arrow')).toBe(false);
  const copy = app.layout('label:复制原文')!;
  const detection = app.layout(
    'id:translation-source-panel >> id:translation-detection',
  )!;
  const target = app.layout(
    'id:translation-source-panel >> id:translation-language',
  )!;
  expect(detection.x).toBeGreaterThan(copy.x + copy.width);
  expect(target.x).toBeGreaterThan(detection.x + detection.width);
  expect(target.y).toBe(copy.y);
  expect(target.height).toBe(copy.height);
  expect(target.x + target.width).toBeLessThan(app.layout('label:清空原文')!.x);
  expect(app.enabled('label:固定窗口')).toBe(true);
  expect(app.enabled('label:打开设置')).toBe(true);
  expect(app.shows('label:翻译')).toBe(false);
  expect(app.shows('label:全部翻译')).toBe(false);
  expect(app.shows('label:取消翻译')).toBe(false);
  for (const label of ['朗读原文', '复制原文', '清空原文']) {
    expect(app.shows('label:' + label)).toBe(true);
    expect(app.enabled('label:' + label)).toBe(false);
  }

  await app.type('id:translation-source-input', 'a\n待翻译的文本');
  expect(app.value('id:translation-source-input')).toBe('a\n待翻译的文本');
  expect(app.shows('text:尚未配置翻译服务')).toBe(true);
  expect(app.requests()).toEqual([]);
  expect(app.storage()).toEqual(initialStorage);
});

function storageWithChineseSecondTarget() {
  const storage = providerStorageWithKeys(readyProfile);
  const document = JSON.parse(storage['vadu.config']);
  document.settings.general.secondTargetLanguage = 'zh-Hans';
  return { ...storage, 'vadu.config': JSON.stringify(document) };
}

test('手动提交按原文语种在第一和第二目标语言之间切换', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: storageWithChineseSecondTarget(),
    network: {
      [completionRoute]: {
        headers: sseHeaders,
        body: translationBody('译文'),
      },
    },
  });
  const input = 'id:translation-source-input';
  const target = 'id:translation-language';

  await app.paste(input, { text: 'Hello, I would like to order a coffee.' });
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 1 && app.enabled(input));
  expect(JSON.parse(app.requests()[0].body!).messages[0].content).toContain(
    'from English to Simplified Chinese',
  );
  expect(app.shows(`${target} >> text:简体中文`)).toBe(true);

  await app.clear(input);
  await app.paste(input, {
    text: 'Bonjour, je voudrais réserver une table pour deux personnes.',
  });
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 2);
  expect(JSON.parse(app.requests()[1].body!).messages[0].content).toContain(
    'from French to English',
  );
  expect(app.shows(`${target} >> text:英语`)).toBe(true);
});

test('手动指定的目标语言优先于自动切换', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: storageWithChineseSecondTarget(),
    network: {
      [completionRoute]: {
        headers: sseHeaders,
        body: translationBody('译文'),
      },
    },
  });
  const input = 'id:translation-source-input';
  const target = 'id:translation-language';
  await app.press(target);
  await app.press(`${target}-popover >> text:日语`);
  await app.paste(input, { text: 'Hello, I would like to order a coffee.' });
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 1);
  expect(JSON.parse(app.requests()[0].body!).messages[0].content).toContain(
    'from English to Japanese',
  );
  expect(app.shows(`${target} >> text:日语`)).toBe(true);
});

test('已有译文时切换目标语言会自动重新翻译', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: providerStorageWithKeys(readyProfile),
    network: {
      [completionRoute]: {
        headers: sseHeaders,
        body: translationBody('译文'),
      },
    },
  });
  const input = 'id:translation-source-input';
  const target = 'id:translation-language';

  await app.paste(input, { text: 'Hello, I would like to order a coffee.' });
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 1 && app.enabled(input));
  await app.press(target);
  await app.press(`${target}-popover >> text:日语`);
  await app.waitUntil(() => app.requests().length === 2);

  const { messages } = JSON.parse(app.requests()[1].body!);
  expect(messages[0].content).toContain('from English to Japanese');
});

test('原文工具栏只读显示识别进度和结果，清空会取消待识别的文本', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    clock: {},
  });
  const input = 'id:translation-source-input';
  const status = 'id:translation-detection';
  const loading = `${status} >> label:正在识别语言`;
  expect(app.shows(loading)).toBe(false);
  await app.paste(input, { text: 'Hello, world!' });
  expect(app.shows(`${status} >> text:正在识别`)).toBe(true);
  expect(app.shows(loading)).toBe(true);
  await app.waitFor(`${status} >> text:识别为英语`);
  expect(app.shows(loading)).toBe(false);
  await app.hover(status);
  await app.wait(300);
  expect(app.shows('label:搜索语言')).toBe(false);
  await app.clear(input);
  await app.paste(input, { text: '12345 !!!' });
  await app.waitFor(`${status} >> text:未识别语言`);
  expect(app.shows(loading)).toBe(false);
  await app.type(input, '你好');
  expect(app.shows(loading)).toBe(true);
  await app.press('label:清空原文');
  await app.wait(300);
  expect(app.shows(`${status} >> text:自动检测`)).toBe(true);
  expect(app.shows(loading)).toBe(false);
});

test('延迟识别后会在提交时判断最新原文语种', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    clock: {},
    storage: storageWithChineseSecondTarget(),
    network: {
      [completionRoute]: {
        headers: sseHeaders,
        body: translationBody('译文'),
      },
    },
  });
  const input = 'id:translation-source-input';

  await app.type(input, '你好');
  await app.waitFor('text:识别为简体中文');
  await app.clear(input);
  await app.paste(input, {
    text: 'Bonjour, je voudrais réserver une table pour deux personnes.',
  });
  expect(app.shows('text:正在识别')).toBe(true);
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 1 && app.enabled(input));
  expect(app.shows('text:识别为法语')).toBe(true);
  expect(JSON.parse(app.requests()[0].body!).messages[0].content).toContain(
    'from French to English',
  );

  await app.clear(input);
  await app.paste(input, { text: 'Привет, как дела?' });
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 2);
  expect(JSON.parse(app.requests()[1].body!).messages[0].content).toContain(
    "Translate the user's text to English.",
  );
});

test('独立翻译窗长文本自动换行，随内容增高而保持宽度', async () => {
  const paragraph = `Styled UI for Native Shell (NSH), built on nsh/base and delivered with zero third-party runtime dependencies. Use it either as a TSX nshm (nsh add) or as copy-into-app files via the CLI — the model shadcn/ui brings to React, adapted for native phone, desktop, web, and terminal surfaces.

Docs, live previews, and API reference: https://shadcn-nsh.aning.dev/

Data-driven appearance. Components read colors, radii, surfaces, control slots, and motion from the theme layer — never hardcoded literals — so switching a theme transforms the entire UI.
Native behavior where it matters. Interaction, keyboard navigation, and accessibility live in nsh/base; each component adds styled shells that adapt automatically across pointer, touch, and terminal tiers.
Design architecture. See the Architecture guide (and docs/ARCHITECTURE.md) for how nsh/base, the 3-layer theme system, and component shells fit together.`;
  const app = await open('./fixtures/TranslationTasks.tsx', {
    platform: 'macos',
    host: {},
    storage: providerStorageWithKeys(readyProfile),
    network: {
      [completionRoute]: {
        headers: sseHeaders,
        body: plainTranslationBody(paragraph),
      },
    },
  });
  const input = 'id:translation-source-input';
  const clear = 'label:清空原文';
  const results = 'id:translation-results';
  const window = app.window('translate');
  const height = () => window.state()?.contentBounds.size.height ?? 0;
  await app.host.send('open-translate');
  await app.waitFor(result + ' >> label:本轮服务翻译内容');
  const initialHeight = height();
  expect(window.state()?.contentBounds.size.width).toBe(480);
  expect(app.layout(input)?.height).toBe(80);
  expect(app.layout(result)?.clipped).toBe(false);

  await app.paste(input, { text: paragraph });
  await app.waitUntil(() => height() > initialHeight);
  const sourceHeight = height();
  expect(app.layout(input)?.height).toBe(224);
  expect(app.value(input)).toBe(paragraph);
  expect(app.layout('id:translation-language')?.clipped).toBe(false);
  expect(app.layout('id:translation-detection')?.clipped).toBe(false);
  expect(app.layout(result)?.clipped).toBe(false);

  await app.submit(input);
  const text = result + ' >> id:translation-result-text-ready';
  await app.waitFor(
    result +
      ' >> text:Docs, live previews, and API reference: https://shadcn-nsh.aning.dev/',
  );
  await app.waitUntil(() => height() > sourceHeight);
  const list = app.layout(results)!;
  const bounds = app.layout(text)!;
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(list.x + list.width);
  expect(bounds.height).toBeGreaterThan(20 * paragraph.split('\n').length);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(list.y + list.height);
  expect(app.layout('id:translation-source-panel')?.clipped).toBe(false);
  const frame = window.state()!.contentBounds;
  expect(frame.size.width).toBe(480);
  expect(frame.origin.y + frame.size.height).toBeLessThanOrEqual(1080);

  await app.press(clear);
  expect(app.layout(input)?.height).toBe(80);
});

test('拉高翻译浮窗不会留下拦截点击的透明区域，仍可调整宽度', async () => {
  const app = await open('./fixtures/Windows.tsx', {
    platform: 'macos',
    host: {},
  });
  const workspace = 'id:translation-workspace';
  const window = app.window('translate');
  await app.host.send('open-translate');
  await app.waitFor(workspace);
  const before = window.state()!.contentBounds;
  expect(before.size.height).toBe(app.layout(workspace)!.height);

  await app.host.send('resize-translate', { height: before.size.height + 150 });
  expect(window.state()?.contentBounds).toEqual(before);

  await app.host.send('resize-translate', {
    width: 560,
    height: before.size.height + 150,
  });
  expect(window.state()?.contentBounds.size.width).toBe(560);
  expect(window.state()?.contentBounds.size.height).toBe(
    app.layout(workspace)!.height,
  );
});

test('每个已启用的服务商显示一张卡片，不可用的卡片说明原因且不发送请求', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    height: 580,
    storage: providerStorageWithKeys(
      provider('ready', '本轮服务'),
      provider('disabled', '停用配置', { enabled: false }),
      provider('no-model', '还没选模型', { model: [] }),
    ),
    network: {
      [completionRoute]: {
        headers: sseHeaders,
        body: translationBody('可用服务译文'),
      },
    },
  });
  expect(app.shows('id:translation-result-ready >> text:demo-model')).toBe(
    true,
  );
  expect(app.shows('id:translation-result-disabled')).toBe(false);
  expect(app.shows('text:尚未配置翻译服务')).toBe(false);
  const readyDisclosure =
    'id:translation-result-ready >> label:本轮服务翻译内容';
  expect(app.accessibility(readyDisclosure)?.expanded).toBe(false);
  await app.press(readyDisclosure);
  const noModelDisclosure =
    'id:translation-result-no-model >> label:还没选模型翻译内容';
  expect(app.accessibility(noModelDisclosure)?.expanded).toBe(false);
  await app.press(noModelDisclosure);
  expect(
    app.shows(
      'id:translation-result-no-model >> text:请在设置中为此服务商保存模型。',
    ),
  ).toBe(true);
  for (const label of ['朗读译文', '复制译文']) {
    expect(app.shows('id:translation-result-ready >> label:' + label)).toBe(
      false,
    );
  }
  const input = 'id:translation-source-input';
  await app.type(input, ' ');
  await app.submit(input);
  expect(app.requests()).toEqual([]);
  await app.type(input, '待翻译');
  await app.submit(input);
  await app.waitFor('id:translation-result-ready >> text:可用服务译文');
  expect(app.requests()).toHaveLength(1);

  const card = app.layout(result)!;
  const copy = app.layout(result + ' >> label:复制译文')!;
  const bottomGap = card.y + card.height - (copy.y + copy.height);
  expect(bottomGap).toBeGreaterThan(0);
});

test('结果卡可单独停止服务商翻译，其他请求继续并可重新翻译', async () => {
  const other = provider('other', '第二个服务', {
    baseUrl: 'https://second.example.com/v1',
  });
  const otherResult = 'id:translation-result-other';
  const input = 'id:translation-source-input';
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    clock: {},
    storage: providerStorageWithKeys(readyProfile, other),
    network: {
      [completionRoute]: () => ({
        headers: sseHeaders,
        body: translationBody('本轮服务译文'),
        delay: 1200,
      }),
      [`POST ${other.baseUrl}/chat/completions`]: () => ({
        headers: sseHeaders,
        body: translationBody('第二服务译文'),
        delay: 1200,
      }),
    },
  });

  await app.type(input, '示例');
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 2);
  const stopReady = `${result} >> label:停止翻译`;
  const stopOther = `${otherResult} >> label:停止翻译`;
  expect(app.shows(stopReady)).toBe(true);
  expect(app.shows(stopOther)).toBe(true);

  await app.press(stopReady);
  await app.waitFor(`${result} >> text:已取消翻译`);
  expect(app.shows(stopReady)).toBe(false);
  expect(app.shows(stopOther)).toBe(true);
  expect(app.enabled(input)).toBe(false);

  await app.waitFor(`${otherResult} >> text:第二服务译文`);
  await app.waitUntil(() => app.enabled(input));
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 4);
  await app.waitFor(`${result} >> text:本轮服务译文`);
  expect(app.shows(`${result} >> text:已取消翻译`)).toBe(false);
});

test('结果卡标题上下留白一致，模型选择框与折叠箭头之间留出间距', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: providerStorageWithKeys(
      provider('ready', '本轮服务', { model: ['model-a', 'model-b'] }),
    ),
  });
  const card = app.layout(result)!;
  const header = app.layout(`${result} >> label:本轮服务翻译内容`)!;
  const model = app.layout('id:translation-model-ready')!;
  expect({
    top: model.y - header.y,
    bottom: header.y + header.height - model.y - model.height,
  }).toEqual({ top: 4, bottom: 4 });
  // 至少留出折叠箭头的 12 点宽度、8 点间隔和右侧 8 点内边距。
  expect(card.x + card.width - model.x - model.width).toBeGreaterThanOrEqual(
    28,
  );
});

for (const multiple of [false, true]) {
  test(`结果卡${multiple ? '多' : '单'}模型长名称不挤占右侧停止和折叠按钮`, async () => {
    const longModel = 'raccoon/sn-sensenova-6-8-flash-lite'.repeat(3);
    const other = provider('other', 'magpie (副本)', {
      baseUrl: 'https://second.example.com/v1',
      model: multiple ? [longModel, 'short'] : [longModel],
    });
    const response = () => ({
      headers: sseHeaders,
      body: translationBody('译文'),
      delay: 3000,
    });
    const app = await open('./fixtures/Translate.tsx', {
      ...viewport,
      height: 520,
      clock: {},
      storage: providerStorageWithKeys(
        provider('ready', '短名称', { model: ['mini', 'other'] }),
        other,
      ),
      network: {
        [completionRoute]: response,
        [`POST ${other.baseUrl}/chat/completions`]: response,
      },
    });
    const input = 'id:translation-source-input';
    const otherResult = 'id:translation-result-other';
    const stopOther = `${otherResult} >> label:停止翻译`;
    const disclosure = `${otherResult} >> label:magpie (副本)翻译内容`;
    await app.type(input, 'hello');
    await app.submit(input);
    await app.waitFor(stopOther);
    const card = app.layout(otherResult)!;
    const first = app.layout(`${result} >> label:停止翻译`)!;
    const second = app.layout(stopOther)!;
    const shortSelect = app.layout('id:translation-model-ready')!;
    expect(first.x).toBe(second.x);
    expect(first.width).toBe(second.width);
    // 折叠箭头和两侧留白至少占 28 点，停止按钮应紧靠这个区域。
    const rightInset = card.x + card.width - second.x - second.width;
    expect(rightInset).toBeGreaterThanOrEqual(28);
    expect(rightInset).toBeLessThanOrEqual(36);
    expect(first.x - shortSelect.x - shortSelect.width).toBeGreaterThan(8);
    if (multiple) {
      const longSelect = app.layout('id:translation-model-other')!;
      expect(longSelect.width).toBeGreaterThan(shortSelect.width);
      expect(longSelect.x + longSelect.width).toBeLessThanOrEqual(second.x - 8);
    }
    await app.press(disclosure);
    expect(app.accessibility(disclosure)?.expanded).toBe(false);
    await app.press(disclosure);
    await app.press(stopOther);
    await app.waitFor(`${otherResult} >> text:已取消翻译`);
  });
}

test('手动折叠时浮窗随结果卡逐帧缩小，中途可反向展开', async () => {
  const text = '第一行\n第二行\n第三行\n第四行';
  const app = await open('./fixtures/TranslationTasks.tsx', {
    platform: 'macos',
    host: {},
    clock: {},
    reducedMotion: false,
    storage: providerStorageWithKeys(readyProfile),
    network: {
      [completionRoute]: {
        headers: sseHeaders,
        body: translationBody(text),
      },
    },
  });
  const window = app.window('translate');
  const height = () => window.state()!.contentBounds.size.height;
  const cardHeight = () => app.layout(result)!.height;
  const trigger = `${result} >> label:本轮服务翻译内容`;
  const input = 'id:translation-source-input';
  await app.host.send('open-translate');
  await app.waitFor(trigger);
  await app.type(input, '示例');
  const closed = height();
  await app.submit(input);
  await app.waitFor(`${result} >> text:${text}`);
  await app.waitUntil(() => app.enabled(input));
  const expanded = height();
  const rest = expanded - cardHeight();
  // 原生窗口高度向上取整，布局按像素对齐，两者最多相差 1 点。
  const expectInSync = () =>
    expect(Math.abs(height() - cardHeight() - rest)).toBeLessThanOrEqual(1);
  expect(expanded).toBeGreaterThan(closed);

  // 暂停测试时钟，避免 press 自动等到动画结束，漏掉窗口先跳到终点的回归。
  const clock = app.clock!;
  clock.pause();
  await app.press(trigger);
  expect(app.accessibility(trigger)?.expanded).toBe(false);
  await clock.runFor(50);
  const first = height();
  expect(first).toBeLessThan(expanded);
  expectInSync();
  await clock.runFor(50);
  const second = height();
  expect(second).toBeLessThan(first);
  expect(second).toBeGreaterThan(closed);
  expectInSync();

  await app.press(trigger);
  expect(app.accessibility(trigger)?.expanded).toBe(true);
  await clock.runFor(50);
  expect(height()).toBeGreaterThan(second);
  expect(height()).toBeLessThan(expanded);
  await clock.runFor(300);
  expect(height()).toBe(expanded);
  expect(app.shows(`${result} >> text:${text}`)).toBe(true);
  await app.press(trigger);
  await clock.runFor(300);
  expect(height()).toBe(closed);
  expect(app.shows(`${result} >> label:复制译文`)).toBe(false);
  expect(app.requests()).toHaveLength(1);
});

test('并行翻译、折叠及复制互不串卡，重新展开可查看译文', async () => {
  const other = provider('other', '第二个服务', {
    baseUrl: 'https://second.example.com/v1',
    model: ['model-c'],
  });
  const otherRoute = `POST ${other.baseUrl}/chat/completions`;
  const otherResult = 'id:translation-result-other';
  const disclosure = 'label:本轮服务翻译内容';
  const firstText = '第一张译文';
  const secondText = ' 第二张译文\n下一行 ';
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    height: 520,
    reducedMotion: true,
    storage: providerStorageWithKeys(
      provider('ready', '本轮服务', { model: ['model-a', 'model-b'] }),
      other,
    ),
    clock: {},
    network: {
      [completionRoute]: {
        delay: 1200,
        headers: sseHeaders,
        body: translationBody(firstText),
      },
      [otherRoute]: { headers: sseHeaders, body: translationBody(secondText) },
    },
  });
  await app.type('id:translation-source-input', '示例');
  await app.press('id:translation-model-ready');
  await app.press('text:model-b');
  expect(app.accessibility(disclosure)?.expanded).toBe(false);
  expect(app.requests()).toEqual([]);
  await app.submit('id:translation-source-input');
  await app.waitFor(otherResult + ' >> id:translation-result-text-other');
  expect(app.accessibility(disclosure)?.expanded).toBe(true);
  expect(app.shows(result + ' >> label:停止翻译')).toBe(true);
  expect(app.enabled(result + ' >> label:复制译文')).toBe(false);
  const expandedHeight = app.layout(result)?.height ?? 0;
  await app.press(disclosure);
  expect(app.accessibility(disclosure)?.expanded).toBe(false);
  expect(app.layout(result)?.height).toBeLessThan(expandedHeight);
  expect(app.shows('id:translation-model-ready')).toBe(true);
  expect(app.shows(result + ' >> label:复制译文')).toBe(false);
  await app.press(otherResult + ' >> label:复制译文');
  await app.waitUntil(() => app.clipboard() === secondText);
  await app.waitUntil(() => app.enabled('id:translation-source-input'));
  expect(app.shows(result + ' >> text:' + firstText)).toBe(false);
  await app.press(disclosure);
  await app.waitFor(result + ' >> text:' + firstText);
  await app.press(result + ' >> label:复制译文');
  await app.waitUntil(() => app.clipboard() === firstText);
  expect(
    app
      .requests()
      .map(({ url, body }) => [url, JSON.parse(body!).model])
      .sort(),
  ).toEqual([
    [readyProfile.baseUrl + '/chat/completions', 'model-b'],
    [other.baseUrl + '/chat/completions', 'model-c'],
  ]);
});

test('首段译文返回前停止翻译，切换模型后自动重新翻译', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    clock: {},
    storage: providerStorageWithKeys({
      ...readyProfile,
      model: ['model-a', 'model-b'],
    }),
    network: {
      [completionRoute]: ({ body }) => {
        const first = JSON.parse(body!).model === 'model-a';
        return {
          headers: sseHeaders,
          delay: first ? 1200 : 0,
          body: translationBody(first ? '原模型译文' : '新模型译文'),
        };
      },
    },
  });
  const input = 'id:translation-source-input';
  await app.type(input, '示例');
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 1);
  await app.press(`${result} >> label:停止翻译`);
  await app.waitFor(`${result} >> text:已取消翻译`);
  await app.press('id:translation-model-ready');
  await app.press('text:model-b');
  await app.waitFor(`${result} >> text:新模型译文`);
  expect(app.requests()).toHaveLength(2);
});

test('结果卡片切换模型后只为该卡重新翻译当前原文', async () => {
  const other = provider('other', '第二个服务', {
    baseUrl: 'https://second.example.com/v1',
  });
  const otherTranslation = 'id:translation-result-other >> text:第二张译文';
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    height: 520,
    reducedMotion: true,
    storage: providerStorageWithKeys(
      { ...readyProfile, model: ['model-a', 'model-b'] },
      other,
    ),
    network: {
      [completionRoute]: ({ body }) => ({
        headers: sseHeaders,
        body: translationBody(
          JSON.parse(body!).model === 'model-b' ? '新模型译文' : '原模型译文',
        ),
      }),
      [`POST ${other.baseUrl}/chat/completions`]: {
        headers: sseHeaders,
        body: translationBody('第二张译文'),
      },
    },
  });
  const input = 'id:translation-source-input';
  await app.press('id:translation-language');
  await app.press('id:translation-language-popover >> text:日语');
  await app.type(input, '初次提交');
  await app.submit(input);
  await app.waitFor(`${result} >> text:原模型译文`);
  await app.waitFor(otherTranslation);
  await app.waitUntil(() => app.enabled(input));

  const text = '新的待翻译原文';
  await app.clear(input);
  await app.paste(input, { text });
  await app.press('id:translation-model-ready');
  await app.press('text:model-b');

  await app.waitFor(`${result} >> text:新模型译文`);
  expect(app.shows(otherTranslation)).toBe(true);
  const requests = app.requests();
  expect(requests).toHaveLength(3);
  const request = requests[2];
  expect(request.url).toBe(`${readyProfile.baseUrl}/chat/completions`);
  const { model, messages } = JSON.parse(request.body!);
  expect(model).toBe('model-b');
  expect(messages[0].content).toContain('from Simplified Chinese to Japanese');
  expect(messages[1].content).toContain(text);
});

const readyProfile = provider('ready', '本轮服务', {
  headers: '{"X-Profile":"ready"}',
  providerOptions: '{"max_tokens":40}',
});
const translationKey = 'fake-translation-key';
const completionRoute = `POST ${readyProfile.baseUrl}/chat/completions`;
const sseHeaders = { 'content-type': 'text/event-stream; charset=utf-8' };
const result = 'id:translation-result-ready';

test('译文超过屏幕高度时窗口不再撑高并在窗内滚动，底部越出屏幕时上移', async () => {
  const longText = Array.from(
    { length: 120 },
    (_, index) => `第 ${index + 1} 行译文，用于撑满屏幕高度。`,
  ).join('\n\n');
  const app = await open('./fixtures/TranslationTasks.tsx', {
    platform: 'macos',
    host: {},
    storage: providerStorageWithKeys(readyProfile),
    network: {
      [completionRoute]: {
        headers: sseHeaders,
        body: translationBody(longText),
      },
    },
  });
  const window = app.window('translate');
  const frame = () => window.state()?.contentBounds;
  const input = 'id:translation-source-input';
  const source = 'id:translation-source-panel';
  const list = 'id:translation-results';
  const backToTop = 'label:回到顶部';
  await app.host.send('open-translate');
  await app.waitFor(result + ' >> label:本轮服务翻译内容');
  // 使用内容实际高度，而不是 320 点的初始估值。
  await app.waitUntil(
    () => frame()?.origin.y === (1080 - frame()!.size.height) / 2,
  );
  expect(app.shows(backToTop)).toBe(false);
  const top = app.layout(source)?.y;

  await app.paste(input, { text: '长译文' });
  await app.submit(input);
  await app.waitFor(`${result} >> text:第 120 行译文，用于撑满屏幕高度。`);
  await app.waitUntil(
    () => frame()?.size.height === 1080 && frame()?.origin.y === 0,
  );
  // 流式期间贴底跟随：顶栏保留在顶部，原文已滚出视口，译文末尾可见。
  expect(app.layout('id:translation-toolbar')?.y).toBe(0);
  expect(app.layout(source)?.clipped).toBe(true);
  const lastLine = `${result} >> text:第 120 行译文，用于撑满屏幕高度。`;
  expect(app.layout(lastLine)?.clipped).toBe(false);

  await app.waitUntil(() => app.enabled(input));
  const button = app.layout(backToTop)!;
  const regenerate = app.layout('label:重新生成')!;
  expect(button.clipped).toBe(false);
  expect(button.y + button.height).toBeLessThanOrEqual(regenerate.y);
  await app.scroll(list, -200);
  expect(app.layout(backToTop)).toEqual(button);
  await app.press(backToTop);
  await app.waitUntil(() => app.layout(source)?.y === top);
  expect(app.layout(source)?.clipped).toBe(false);
  expect(app.shows(backToTop)).toBe(false);
  expect(app.value(input)).toBe('长译文');
  expect(app.shows(lastLine)).toBe(true);
  await app.keyboard.press('a');
  expect(app.value(input)).toBe('长译文a');
});

test('上翻后保留阅读位置，重新提交恢复译文末尾跟随', async () => {
  const delayed = provider('delayed', '较慢的服务', {
    baseUrl: 'https://delayed.example.com/v1',
  });
  const input = 'id:translation-source-input';
  const source = 'id:translation-source-panel';
  const list = 'id:translation-results';
  const end = 'id:translation-result-delayed >> text:第二张卡片译文';
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: providerStorageWithKeys(readyProfile, delayed),
    clock: {},
    network: {
      [completionRoute]: {
        headers: sseHeaders,
        body: translationBody('足以撑开内容的一行译文。\n\n'.repeat(24)),
      },
      [`POST ${delayed.baseUrl}/chat/completions`]: {
        headers: sseHeaders,
        body: translationBody('第二张卡片译文'),
        delay: 2000,
      },
    },
  });

  await app.type(input, '原文');
  await app.submit(input);
  await app.waitUntil(() => app.layout(source)?.clipped === true);
  expect(app.enabled(input)).toBe(false);
  await app.scroll(list, -2000);
  const readingPosition = app.layout(source);
  expect(readingPosition?.clipped).toBe(false);
  await app.waitUntil(() => app.enabled(input));
  expect(app.layout(source)).toEqual(readingPosition);
  expect(app.layout(end)?.clipped).toBe(true);

  await app.submit(input);
  await app.waitUntil(() => app.layout(end)?.clipped === false);
  expect(app.layout(source)?.clipped).toBe(true);
});

async function openReadyTranslation(network: OpenOptions['network']) {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: {
      ...providerStorage(readyProfile),
      'vadu.secret.ready': JSON.stringify({
        base_url: readyProfile.baseUrl,
        key: translationKey,
      }),
    },
    network,
    clock: {},
  });
  await app.type('id:translation-source-input', 'Fake source');
  return app;
}

test('译文分段流式渲染 Markdown，完成后结束流式状态且复制原始文本', async () => {
  const markdown = '# 译题\n\n**重点**\n\n- 第一项\n\n```txt\n代码\n```';
  const payload = JSON.stringify({ result: markdown });
  const splitAt = payload.indexOf('重点');
  const delta = (content: string) =>
    `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;
  const app = await openReadyTranslation({
    [completionRoute]: {
      delay: 1200,
      headers: sseHeaders,
      body:
        delta(payload.slice(0, splitAt)) +
        delta(payload.slice(splitAt)) +
        'data: [DONE]\n\n',
    },
  });
  await app.setViewport(480, 580);
  await app.submit('id:translation-source-input');
  const pending = `${result} >> label:停止翻译`;
  await app.waitFor(pending);
  expect(app.shows(`${result} >> id:translation-result-caret-ready`)).toBe(
    false,
  );

  await app.waitFor(`${result} >> text:重点`);
  await app.waitUntil(() => app.enabled('id:translation-source-input'));
  for (const text of ['译题', '第一项', '代码']) {
    expect(app.shows(`${result} >> text:${text}`)).toBe(true);
  }
  for (const syntax of ['# 译题', '**重点**', '```txt']) {
    expect(app.shows(`${result} >> text:${syntax}`)).toBe(false);
  }
  expect(app.shows(pending)).toBe(false);
  await app.press(`${result} >> label:复制译文`);
  await app.waitUntil(() => app.clipboard() === markdown);
});

test('译文保留模型输出的单个换行，不把源行折成一行', async () => {
  const app = await openReadyTranslation({
    [completionRoute]: {
      headers: sseHeaders,
      body: translationBody('第一行\n第二行'),
    },
  });
  await app.submit('id:translation-source-input');
  await app.waitUntil(() => app.enabled('id:translation-source-input'));
  const text = app.layout(`${result} >> id:translation-result-text-ready`)!;
  // 单行约 20pt；保留换行后应为两行。
  expect(text.height).toBeGreaterThan(20);
});

test('翻译解析 SSE 分段，流提前结束时保留部分结果并显示安全错误', async () => {
  const first =
    ': heartbeat\r\n\r\ndata: {"choices":[\r\ndata: {"delta":{"content":"{\\"result\\":\\"原"}}]}\r\n\r\n';
  const second =
    'data: {"choices":[{"delta":{"content":"文\\"}"},"finish_reason":"stop"}]}\n\n';
  let incomplete = false;
  const app = await openReadyTranslation({
    [completionRoute]: () => ({
      headers: sseHeaders,
      body: incomplete ? first : first + second + 'data: [DONE]\n\n',
    }),
  });
  await app.submit('id:translation-source-input');
  await app.waitFor(`${result} >> text:原文`);
  await app.waitUntil(() => app.enabled('id:translation-source-input'));
  expect(app.requests()).toHaveLength(1);
  expect(app.requests()[0].headers).toMatchObject({
    accept: 'text/event-stream',
    authorization: `Bearer ${translationKey}`,
    'x-profile': 'ready',
  });
  const body = JSON.parse(app.requests()[0].body!);
  expect(body).toMatchObject({
    model: 'demo-model',
    max_tokens: 40,
    stream: true,
  });
  expect(body.messages[0].content).toContain('English');
  expect(body.messages[1]).toEqual({
    role: 'user',
    content: 'Fake source',
  });

  incomplete = true;
  await app.submit('id:translation-source-input');
  await app.waitFor(`${result} >> text:服务商返回的响应格式无效或不完整。`);
  expect(app.shows(`${result} >> text:原`)).toBe(true);
  expect(app.shows(`${result} >> label:停止翻译`)).toBe(false);
  expect(app.enabled('id:translation-source-input')).toBe(true);
});

test('翻译缺少 API Key 时不请求，后续请求使用设置中最新保存的密钥', async () => {
  const rejectedKey = 'fake-rejected-key';
  const app = await open('./fixtures/Windows.tsx', {
    width: 1200,
    height: 940,
    platform: 'macos',
    storage: providerStorage(readyProfile),
    host: {},
    network: {
      [completionRoute]: ({ headers }) =>
        headers.authorization === `Bearer ${translationKey}`
          ? { headers: sseHeaders, body: translationBody('本轮译文') }
          : { status: 401, body: 'fake upstream details' },
    },
  });
  const input = 'id:translation-source-input';
  const keyInput = 'id:provider-api-key';

  await app.host.send('open-translate');
  await app.type(input, 'Fake source');
  await app.submit(input);
  await app.waitFor(`${result} >> text:请在设置中为此服务商填写 API Key。`);
  expect(app.requests()).toEqual([]);

  await app.host.send('open-settings');
  await app.press('id:settings-providers');
  await app.type(keyInput, translationKey);
  expect(app.storage()['vadu.secret.ready']).toBeUndefined();
  await app.keyboard.press('shift+tab');
  await app.waitFor('text:已保存 API Key');
  await app.host.send('open-translate');
  await app.submit(input);
  await app.waitFor(`${result} >> text:本轮译文`);

  await app.host.send('open-settings');
  await app.clear(keyInput);
  await app.type(keyInput, rejectedKey);
  await app.keyboard.press('shift+tab');
  await app.host.send('open-translate');
  await app.submit(input);
  await app.waitFor(
    `${result} >> text:服务商拒绝访问，请检查 API Key 和权限。`,
  );
  expect(app.requests().map(({ headers }) => headers.authorization)).toEqual([
    `Bearer ${translationKey}`,
    `Bearer ${rejectedKey}`,
  ]);
  expect(app.shows(`${result} >> text:本轮译文`)).toBe(false);
  expect(app.texts().join(' ')).not.toContain('fake upstream details');
});

test('浮窗失焦隐藏时继续翻译，再次唤起显示同一请求的进度和结果', async () => {
  const app = await open('./fixtures/Windows.tsx', {
    width: 1200,
    height: 800,
    platform: 'macos',
    host: {},
    clock: {},
    storage: providerStorageWithKeys(readyProfile),
    network: {
      [completionRoute]: {
        headers: sseHeaders,
        body: translationBody('后台完成的译文'),
        delay: 3000,
      },
    },
  });
  const input = 'id:translation-source-input';
  const pending = `${result} >> label:停止翻译`;
  const settings = 'id:translation-toolbar >> label:打开设置';
  const window = app.window('translate');

  await app.host.send('open-translate');
  await app.type(input, 'Fake source');
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 1);

  await app.press(settings);
  expect(app.window('main').state()?.focused).toBe(true);
  await app.waitUntil(() => window.state()?.visible === false);
  await app.host.send('open-translate');
  expect(app.shows(pending)).toBe(true);
  expect(app.value(input)).toBe('Fake source');

  await app.press(settings);
  await app.wait(3100);
  expect(window.state()?.visible).toBe(false);
  await app.host.send('open-translate');
  await app.waitFor(`${result} >> text:后台完成的译文`);
  expect(app.shows(pending)).toBe(false);
  expect(app.requests()).toHaveLength(1);
});

test('隐藏浮窗后继续接收流式译文增量', async () => {
  const app = await open('./fixtures/Windows.tsx', {
    width: 1200,
    height: 800,
    platform: 'macos',
    host: {},
    storage: providerStorageWithKeys(readyProfile),
  });
  const input = 'id:translation-source-input';
  const settings = 'id:translation-toolbar >> label:打开设置';
  const window = app.window('translate');
  await app.host.send('control-translation-events');
  await app.host.send('open-translate');
  await app.type(input, 'Fake source');
  await app.submit(input);
  await app.waitFor(`${result} >> label:停止翻译`);

  await app.host.send('translation-delta', '后台首段');
  // 尾部的每个字由自己的视图淡入，取到的文本因此再按字分段。
  await app.waitUntil(() => app.texts().join('').includes('后台首段'));
  await app.press(settings);
  await app.waitUntil(() => window.state()?.visible === false);
  await app.host.send('translation-delta', '后台续段');
  await app.host.send('open-translate');
  // 增量在尾部节点里显示，取到的文本因此分段。
  await app.waitUntil(() => app.texts().join('').includes('后台续段'));
  expect(app.shows(`${result} >> label:停止翻译`)).toBe(true);

  await app.press(settings);
  await app.host.send('translation-done', '完整后台译文');
  await app.host.send('open-translate');
  await app.waitFor(`${result} >> text:完整后台译文`);
  expect(app.shows(`${result} >> label:停止翻译`)).toBe(false);
});

test('清空原文同时清除译文并收起结果卡片', async () => {
  const app = await openReadyTranslation({
    [completionRoute]: {
      headers: sseHeaders,
      body: translationBody('待清除译文'),
    },
  });
  const input = 'id:translation-source-input';
  const disclosure = `${result} >> label:本轮服务翻译内容`;
  await app.submit(input);
  await app.waitFor(`${result} >> text:待清除译文`);
  await app.waitUntil(() => app.enabled(input));
  expect(app.accessibility(disclosure)?.expanded).toBe(true);

  // 原文为空但仍有译文时，清空按钮保持可用。
  await app.clear(input);
  expect(app.value(input)).toBe('');
  expect(app.enabled('label:清空原文')).toBe(true);
  expect(app.viewStyle('label:清空原文')?.opacity).toBe(
    app.viewStyle('label:复制原文')?.opacity,
  );
  await app.press('label:清空原文');
  expect(app.shows(`${result} >> text:待清除译文`)).toBe(false);
  expect(app.accessibility(disclosure)?.expanded).toBe(false);
  expect(app.enabled('label:清空原文')).toBe(false);

  // 没有译文但手动展开的卡片，清空时也应收起。
  await app.type(input, '无译文');
  await app.press(disclosure);
  expect(app.accessibility(disclosure)?.expanded).toBe(true);
  await app.press('label:清空原文');
  expect(app.accessibility(disclosure)?.expanded).toBe(false);
});

test('有原文时可朗读、完整复制并清空，空白时工具置灰禁用', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    clipboard: '原剪贴板内容',
  });
  const input = 'id:translation-source-input';
  const copy = 'label:复制原文';
  const clear = 'label:清空原文';
  const read = 'label:朗读原文';
  const tools = [read, copy, clear];

  await app.type(input, ' ');
  for (const tool of tools) {
    expect(app.viewStyle(tool)?.opacity).toBeLessThan(1);
    expect(app.enabled(tool)).toBe(false);
  }
  const original = ' 第一行\n第二行 ';
  await app.type(input, '第一行\n第二行 ');
  await app.waitFor('text:识别为简体中文');
  for (const tool of tools) {
    expect(app.viewStyle(tool)?.opacity).toBe(1);
    expect(app.enabled(tool)).toBe(true);
  }
  await app.press(copy);
  await app.waitUntil(() => app.clipboard() === original);
  await app.waitFor('label:已复制原文');
  expect(app.value(input)).toBe(original);

  await app.press(clear);
  expect(app.value(input)).toBe('');
  expect(app.clipboard()).toBe(original);
  for (const tool of tools) {
    expect(app.viewStyle(tool)?.opacity).toBeLessThan(1);
    expect(app.enabled(tool)).toBe(false);
  }
  await app.keyboard.press('a');
  expect(app.value(input)).toBe('a');
});

test('点击工具栏、译文和识别状态后原文输入框保持焦点', async () => {
  const translated = '译文';
  const app = await open('./fixtures/TranslationTasks.tsx', {
    ...viewport,
    host: {},
    storage: speechStorage('google'),
    network: {
      [completionRoute]: {
        headers: sseHeaders,
        body: translationBody(translated),
      },
    },
  });
  const input = 'id:translation-source-input';
  await app.host.send('open-translate');
  await app.waitFor(result);
  await app.type(input, '原文');
  await app.waitFor('text:识别为简体中文');
  await app.press('label:复制原文');
  await app.waitFor('label:已复制原文');
  await app.keyboard.press('a');
  expect(app.value(input)).toBe('原文a');
  await app.waitFor('text:识别为简体中文');

  await app.press('label:朗读原文');
  await app.waitFor('label:停止朗读原文');
  await app.keyboard.press('b');
  expect(app.value(input)).toBe('原文ab');
  await app.waitFor('text:识别为简体中文');

  await app.submit(input);
  const copy = `${result} >> label:复制译文`;
  const read = `${result} >> label:朗读译文`;
  await app.waitUntil(
    () => app.enabled(input) && app.enabled(copy) && app.enabled(read),
  );
  await app.press(copy);
  await app.waitUntil(() => app.clipboard() === translated);
  await app.keyboard.press('c');
  expect(app.value(input)).toBe('原文abc');

  await app.press(read);
  await app.waitFor(`${result} >> label:停止朗读译文`);
  await app.keyboard.press('d');
  expect(app.value(input)).toBe('原文abcd');

  const body = 'id:translation-result-text-ready';
  await app.drag(body, { x: 1, y: 0 });
  await app.keyboard.press('e');
  expect(app.value(input)).toBe('原文abcde');
  await app.drag(body, { x: 1, y: 0 });
  await app.keyboard.press('f');
  expect(app.value(input)).toBe('原文abcdef');

  await app.drag('id:translation-detection', { x: 1, y: 0 });
  await app.keyboard.press('g');
  expect(app.value(input)).toBe('原文abcdefg');

  const header = `${result} >> label:本轮服务翻译内容`;
  await app.press(header);
  await app.keyboard.press('h');
  expect(app.value(input)).toBe('原文abcdefgh');
  await app.press(header);
});

test('系统拒绝复制时展示失败，重试成功后清除错误', async () => {
  let attempts = 0;
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    modules: {
      nsh: {
        'Clipboard.writeText': () => (++attempts === 1 ? 'failed' : 'written'),
      },
    },
  });
  await app.type('id:translation-source-input', '待复制原文');
  await app.press('label:复制原文');
  expect(app.shows('text:复制原文失败')).toBe(true);
  expect(app.shows('label:已复制原文')).toBe(false);
  expect(app.shows('text:复制成功')).toBe(false);
  await app.press('label:复制原文');
  await app.waitFor('label:已复制原文');
  expect(app.shows('text:复制原文失败')).toBe(false);
  await app.waitFor('text:复制成功');
});

test('Google 朗读分段保留代理对和查询参数中的特殊字符', () => {
  const first = '字'.repeat(179);
  const second = '😀&?=';
  const urls = [...googleSpeechUrls(first + second, 'zh-Hant')];
  expect(urls.map((url) => new URL(url).searchParams.get('q'))).toEqual([
    first,
    second,
  ]);
  expect(urls.map((url) => new URL(url).searchParams.get('tl'))).toEqual([
    'zh-TW',
    'zh-TW',
  ]);
});

function speechStorage(speechProvider: SpeechProvider) {
  const storage = providerStorageWithKeys(readyProfile);
  const config = JSON.parse(storage['vadu.config']);
  config.settings.speechProvider = speechProvider;
  config.settings.general.defaultTargetLanguage = 'zh-Hans';
  return { ...storage, 'vadu.config': JSON.stringify(config) };
}

for (const sample of [
  {
    provider: 'google',
    origin: 'https://translate.google.com',
    text: 'q',
    language: 'tl',
    ja: 'ja',
    zh: 'zh-CN',
    size: 180,
  },
  {
    provider: 'baidu',
    origin: 'https://fanyi.baidu.com',
    text: 'text',
    language: 'lan',
    ja: 'jp',
    zh: 'zh',
    size: 400,
  },
] as const) {
  test(`${sample.provider} 朗读原文和译文，按各自语种分段播放`, async () => {
    const first = '我'.repeat(sample.size - 4) + '说。';
    const second = '第二句。';
    const storage = speechStorage(sample.provider);
    const app = await open('./fixtures/Translate.tsx', {
      ...viewport,
      height: 620,
      storage,
      network: {
        [completionRoute]: {
          headers: sseHeaders,
          body: translationBody(first + second),
        },
      },
    });
    const opened = () =>
      app
        .audio()
        .filter((call) => call.command === 'open')
        .map((call) => {
          const { origin, searchParams } = new URL(call.src);
          expect(origin).toBe(sample.origin);
          return [
            searchParams.get(sample.text),
            searchParams.get(sample.language),
          ];
        });
    const input = 'id:translation-source-input';
    const source = '発音する';
    await app.type(input, source);
    await app.waitFor('text:识别为日语');
    expect(opened()).toEqual([]);
    await app.press('label:朗读原文');
    await app.waitFor('label:停止朗读原文');
    expect(opened()).toEqual([[source, sample.ja]]);
    await app.press('label:停止朗读原文');
    expect(app.audio().at(-1)?.command).toBe('close');

    const read = result + ' >> label:朗读译文';
    await app.submit(input);
    await app.waitUntil(() => app.enabled(input) && app.enabled(read));
    await app.press('id:translation-language');
    await app.press('id:translation-language-popover >> text:英语');
    await app.press(read);
    await app.waitFor(result + ' >> label:停止朗读译文');
    expect(opened()).toEqual([
      [source, sample.ja],
      [first, 'en'],
    ]);
    await app.endAudio();
    expect(opened()).toEqual([
      [source, sample.ja],
      [first, 'en'],
      [second, 'en'],
    ]);
    await app.endAudio();
    expect(app.enabled(read)).toBe(true);
    expect(app.audio().at(-1)?.command).toBe('close');
    expect(app.storage()).toEqual(storage);
  });
}

test('目标语言列表可搜索，朗读原文只依赖识别到的语种', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: speechStorage('google'),
  });
  const input = 'id:translation-source-input';
  const target = 'id:translation-language';
  const search = 'label:搜索语言';

  await app.press(target);
  await app.type(search, '阿塞拜疆');
  await app.keyboard.press('enter');
  expect(app.shows(`${target} >> text:阿塞拜疆语`)).toBe(true);
  await app.waitUntil(() => !app.shows(`${target}-popover`));
  expect(app.shows(search)).toBe(false);

  await app.press(target);
  await app.keyboard.press('enter');
  expect(app.shows(`${target} >> text:阿塞拜疆语`)).toBe(true);

  await app.type(input, '12345 !!!');
  await app.waitFor('text:未识别语言');
  expect(app.enabled('label:朗读原文')).toBe(false);
  await app.clear(input);
  await app.type(input, 'Hello, world!');
  await app.waitFor('text:识别为英语');
  expect(app.enabled('label:朗读原文')).toBe(true);
});

test('翻译窗口隐藏后再次唤起回到屏幕居中，可见时重复唤起不移动', async () => {
  const app = await open('./fixtures/Windows.tsx', {
    platform: 'macos',
    host: {},
  });
  const window = app.window('translate');
  await app.host.send('open-translate');
  await app.waitFor('id:translation-workspace');
  await app.waitUntil(() => {
    const frame = window.state()?.bounds;
    return (
      !!frame &&
      frame.size.height < 320 &&
      frame.origin.y === (1080 - frame.size.height) / 2
    );
  });
  await app.host.send('move-translate', { x: 20, y: 20 });
  await app.waitUntil(() => window.state()?.bounds.origin.x === 20);

  await app.host.send('open-translate');
  expect(window.state()?.bounds.origin).toEqual({ x: 20, y: 20 });

  const size = window.state()!.bounds.size;
  await app.host.send('hide-translate');
  await app.host.send('open-translate');
  await app.waitUntil(() => window.state()?.bounds.origin.x === 720);
  expect(window.state()?.bounds.origin).toEqual({
    x: (1920 - size.width) / 2,
    y: (1080 - size.height) / 2,
  });
});

test('悬停目标语言不抢原文焦点，移入列表可选择，移出后自动收起', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    height: 480,
    clock: {},
  });
  const input = 'id:translation-source-input';
  const trigger = 'id:translation-language';
  const popup = `${trigger}-popover`;
  const english = `${popup} >> text:英语`;
  await app.hover(trigger);
  await app.wait(60);
  await app.hover(input);
  await app.wait(300);
  expect(app.shows(popup)).toBe(false);

  await app.hover(trigger);
  await app.waitFor(english);
  await app.keyboard.press('x');
  expect(app.value(input)).toBe('x');
  expect(app.value('label:搜索语言')).toBe('');
  await app.hover(input);
  await app.waitUntil(() => !app.shows(popup));

  await app.hover(trigger);
  await app.waitFor(english);
  await app.hover(english);
  await app.wait(500);
  await app.press(english);
  await app.waitUntil(() => !app.shows(popup));
  expect(app.shows(`${trigger} >> text:英语`)).toBe(true);
  expect(app.requests()).toEqual([]);
});

test('悬停展开后点击目标语言或搜索框，移出列表仍能搜索', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    clock: {},
  });
  const trigger = 'id:translation-language';
  const search = 'label:搜索语言';
  for (const action of [trigger, search]) {
    await app.hover(trigger);
    await app.waitFor(search);
    if (action === trigger) await app.press(trigger);
    else {
      await app.hover(search);
      await app.drag(search, { x: 1, y: 0 });
      await app.type(search, 'a');
    }
    await app.hover('id:translation-source-input');
    await app.wait(500);
    await app.keyboard.press('x');
    expect(app.value(search)).toBe(action === trigger ? 'x' : 'ax');
    expect(app.value('id:translation-source-input')).toBe('');
    await app.keyboard.press('escape');
    await app.waitUntil(() => !app.shows(`${trigger}-popover`));
  }
});

test('目标语言列表退场期间保持面板高度，回车可立即提交原文', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    clock: {},
    storage: providerStorageWithKeys(readyProfile),
    network: {
      [completionRoute]: { headers: sseHeaders, body: translationBody('译文') },
    },
  });
  const trigger = 'id:translation-language';
  const popup = `${trigger}-popover`;
  await app.type('id:translation-source-input', 'Hello, world!');
  await app.press(trigger);
  await app.waitFor('label:搜索语言');
  const height = app.layout(popup)!.height;

  await app.keyboard.press('escape');
  expect(app.accessibility(trigger)?.expanded).toBe(false);
  expect(app.layout(popup)?.height).toBe(height);
  await app.keyboard.press('enter');
  await app.waitUntil(() => app.requests().length === 1);
  await app.waitUntil(() => !app.shows(popup));
});

test('目标语言列表退场时重新打开会清空搜索词并恢复搜索焦点', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    clock: {},
  });
  const trigger = 'id:translation-language';
  const search = 'label:搜索语言';
  await app.press(trigger);
  await app.type(search, '日语');
  await app.keyboard.press('escape');
  await app.press(trigger);
  await app.keyboard.press('x');
  expect(app.value(search)).toBe('x');
  expect(app.value('id:translation-source-input')).toBe('');
});

test('目标语言列表打开和收起均不改变浮窗大小或位置', async () => {
  const app = await open('./fixtures/Windows.tsx', {
    platform: 'macos',
    locale: 'zh-Hans-CN',
    host: {},
  });
  await app.host.send('open-translate');
  const trigger = 'id:translation-language';
  const popup = `${trigger}-popover`;
  const search = 'label:搜索语言';
  const window = app.window('translate');
  await app.waitFor(trigger);
  const bounds = window.state()!.bounds;

  await app.press(trigger);
  await app.waitFor(search);
  expect(window.state()?.bounds).toEqual(bounds);
  const button = app.layout(trigger)!;
  const panel = app.layout(popup)!;
  expect(panel.x).toBe(button.x);
  expect(panel.width).toBeGreaterThan(button.width);
  // 原生弹层可延伸到窗口外，按屏幕可用空间在按钮上下择一展开。
  expect(
    panel.y + panel.height < button.y || panel.y > button.y + button.height,
  ).toBe(true);
  expect(app.layout(search)?.clipped).toBe(false);
  await app.keyboard.press('x');
  expect(app.value(search)).toBe('x');
  await app.waitFor('text:没有匹配的语言');
  expect(window.state()?.bounds).toEqual(bounds);
  await app.clear(search);
  await app.keyboard.press('escape');
  await app.waitUntil(() => !app.shows(popup));
  expect(window.state()?.bounds).toEqual(bounds);
  expect(app.accessibility(trigger)).toMatchObject({
    label: '目标语言',
    expanded: false,
  });

  await app.press(trigger);
  expect(app.shows(popup)).toBe(true);
  expect(window.state()?.bounds).toEqual(bounds);
  await app.press('label:固定窗口');
  await app.waitUntil(() => !app.shows(search));
  expect(window.state()?.bounds).toEqual(bounds);
});

// 弹层在原生 panel 里打开：nsh 修复前 headless 通过、macOS 原生需要点一下才能输入。
test('点击目标语言即可输入搜索词', async () => {
  const app = await open('./fixtures/Windows.tsx', {
    platform: 'macos',
    host: {},
  });
  const search = 'label:搜索语言';
  await app.host.send('open-translate');
  await app.waitUntil(() => app.window('translate').state()?.focused === true);
  const trigger = 'id:translation-language';
  await app.press(trigger);
  await app.waitFor(search);
  await app.keyboard.press('x');
  expect(app.value(search)).toBe('x');
  await app.keyboard.press('escape');
  await app.waitUntil(() => !app.shows(search));
});

test('目标语言列表打开后点击原文收起列表，浮窗保持聚焦并继续输入', async () => {
  const app = await open('./fixtures/Windows.tsx', {
    platform: 'macos',
    host: {},
  });
  const window = app.window('translate');
  const input = 'id:translation-source-input';
  const search = 'label:搜索语言';
  await app.host.send('open-translate');
  await app.waitUntil(() => window.state()?.focused === true);
  const trigger = 'id:translation-language';
  await app.press(trigger);
  await app.waitFor(search);
  await app.keyboard.press('a');
  expect(app.value(search)).toBe('a');
  // 列表向上展开时会遮住原文中央，点击左侧仍露出的编辑区。
  await app.press(input, { position: { x: 16, y: 16 } });
  await app.waitUntil(() => !app.shows(search));
  await app.wait(250);
  expect(window.state()).toMatchObject({ visible: true, focused: true });
  const before = app.value(input);
  await app.keyboard.press('x');
  expect(app.value(input)).toBe(before + 'x');
});

test('搜索目标语言期间浮窗保持显示', async () => {
  const app = await open('./fixtures/Windows.tsx', {
    platform: 'macos',
    locale: 'zh-Hans-CN',
    host: {},
  });
  const window = app.window('translate');
  const search = 'label:搜索语言';

  await app.host.send('open-translate');
  await app.waitUntil(() => app.window('translate').state()?.focused === true);
  const trigger = 'id:translation-language';
  const popup = `${trigger}-popover`;
  await app.press(trigger);
  await app.waitFor(search);
  await app.type(search, '阿塞拜疆');
  await app.wait(250);
  expect(window.state()?.visible).toBe(true);
  expect(app.shows(popup)).toBe(true);
  expect(app.value(search)).toBe('阿塞拜疆');
  expect(app.shows(`${popup} >> text:阿塞拜疆语`)).toBe(true);
  await app.keyboard.press('escape');
  await app.waitUntil(() => !app.shows(popup));
});

test('窗口空间不足时语言列表缩短，仍可滚动', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    height: 236,
  });
  const trigger = 'id:translation-language';
  const popup = `${trigger}-popover`;
  await app.press(trigger);
  const panel = app.layout(popup)!;
  expect(panel.y + panel.height).toBeLessThan(app.layout(trigger)!.y);
  expect(app.layout('label:搜索语言')?.clipped).toBe(false);
  const list = 'label:目标语言列表';
  const target = `${popup} >> text:英语`;
  const item = app.layout(target)!;
  expect(item.clipped).toBe(true);
  await app.scroll(list, item.y - app.layout(list)!.y);
  expect(app.layout(target)?.clipped).toBe(false);

  await app.setViewport(560, 600);
  const button = app.layout(trigger)!;
  const resized = app.layout(popup)!;
  expect(resized.y).toBeGreaterThan(button.y + button.height);
  expect(resized.width).toBe(panel.width);
  expect(resized.height).toBeGreaterThan(panel.height);
  expect(resized.height).toBeLessThanOrEqual(280);
});

test('有道朗读单词和长句，按 600 字符分段', async () => {
  const storage = speechStorage('youdao');
  const app = await open('./fixtures/Translate.tsx', { ...viewport, storage });
  const input = 'id:translation-source-input';
  const read = 'label:朗读原文';
  const opened = () =>
    app
      .audio()
      .filter((call) => call.command === 'open')
      .map((call) => new URL(call.src).searchParams.get('word'));

  await app.type(input, 'Hello, world!');
  await app.waitFor('text:识别为英语');
  await app.press(read);
  await app.waitUntil(() => opened().length === 1);
  const url = new URL(app.audio().find((call) => call.command === 'open')!.src);
  expect(url.origin + url.pathname).toBe(
    'https://dict.youdao.com/pronounce/base',
  );
  expect(url.searchParams.get('le')).toBe('en');
  expect(url.searchParams.get('keyid')).toBe('voiceDictWeb');
  expect(url.searchParams.get('type')).toBe(null);
  expect(url.searchParams.get('sign')).toMatch(/^[0-9a-f]{32}$/);
  await app.endAudio();

  await app.clear(input);
  await app.type(input, 'a'.repeat(601));
  await app.waitUntil(() => app.enabled(read));
  await app.press(read);
  await app.waitUntil(() => opened().length === 2);
  expect(opened()).toEqual(['Hello, world!', 'a'.repeat(600)]);
  await app.endAudio();
  await app.waitUntil(() => opened().length === 3);
  expect(opened().at(-1)).toBe('a');
  await app.endAudio();
  expect(app.shows('text:朗读原文失败')).toBe(false);
  expect(app.storage()).toEqual(storage);
});

test('有道朗读签名与网页接口一致', () => {
  const text =
    'A tmux-style terminal database client with Vim keybindings for PostgreSQL, MySQL, SqlServer, Redis, and more.';
  const url = new URL(youdaoSpeechUrl(text, 'zh-Hans', 1796041984862));
  expect(url.searchParams.get('sign')).toBe('40418c7e499c5ab6065981d00b4b25cd');
  expect(url.searchParams.get('pointParam')).toBe(
    'appVersion,client,imei,keyfrom,keyid,le,mid,model,mysticTime,network,product,rate,screen,vendor,word,yduuid,key',
  );
});

const bingPage = 'https://www.bing.com/translator';
const bingAudio = 'POST https://www.bing.com/tfettts?*';
const bingSession = {
  headers: { 'content-type': 'text/html; charset=utf-8' },
  body: '<div data-iid="translator.1"></div> {IG:"ABCDEF"} var params_AbusePreventionHelper = [123,"test-token",3600000];',
};

test('Bing 朗读按语种生成 SSML 并读取各段 MP3', async () => {
  const first = 'あ'.repeat(996) + '&<>。';
  const second = '次の文。';
  const app = await open('./fixtures/BingSpeech.tsx', {
    ...viewport,
    host: { params: { text: first + second } },
    network: {
      [bingPage]: bingSession,
      [bingAudio]: { headers: { 'content-type': 'audio/mpeg' }, body: 'ID3' },
    },
  });
  await app.waitFor('text:3,3');
  const requests = app.requests();
  expect(requests.map((request) => request.method)).toEqual([
    'GET',
    'POST',
    'POST',
  ]);
  const submitted = requests.slice(1).map(({ url, body }) => {
    const target = new URL(url);
    expect(target.origin + target.pathname).toBe(
      'https://www.bing.com/tfettts',
    );
    expect(target.searchParams.get('IG')).toBe('ABCDEF');
    expect(target.searchParams.get('IID')).toBe('translator.1');
    const form = new URLSearchParams(String(body));
    expect(form.get('token')).toBe('test-token');
    expect(form.get('key')).toBe('123');
    expect(form.get('ssml')).toContain('name="ja-JP-NanamiNeural"');
    return form.get('ssml');
  });
  expect(submitted[0]).toContain('あ'.repeat(996) + '&amp;&lt;&gt;。');
  expect(submitted[1]).toContain(second);
});

test('Bing 朗读使用注册表里的音色名', async () => {
  const app = await open('./fixtures/BingSpeech.tsx', {
    ...viewport,
    host: { params: { text: 'สวัสดี', language: 'th' } },
    network: {
      [bingPage]: bingSession,
      [bingAudio]: { headers: { 'content-type': 'audio/mpeg' }, body: 'ID3' },
    },
  });
  await app.waitFor('text:3');
  const form = new URLSearchParams(String(app.requests().at(-1)?.body));
  const ssml = form.get('ssml') ?? '';
  expect(ssml).toContain('xml:lang="th-TH"');
  expect(ssml).toContain('name="th-TH-NiwatNeural"');
});

test('停止 Bing 朗读会中止会话请求，迟到响应不会发起合成', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    // 由测试推进模拟网络延迟，避免构建机调度改变停止与响应的先后顺序。
    clock: {},
    storage: speechStorage('bing'),
    network: { [bingPage]: { ...bingSession, delay: 200 } },
  });
  await app.type('id:translation-source-input', 'Hello, world!');
  await app.waitFor('text:识别为英语');
  await app.press('label:朗读原文');
  await app.waitUntil(() =>
    app.requests().some((request) => request.url === bingPage),
  );
  await app.press('label:停止朗读原文');
  await app.wait(240);
  expect(app.requests().map((request) => request.url)).toEqual([bingPage]);
  expect(app.audio()).toEqual([]);
  expect(app.enabled('label:朗读原文')).toBe(true);
  expect(app.shows('text:朗读原文失败')).toBe(false);
});

test('系统朗读失败时在原文工具栏提示，编辑原文后可重试', async () => {
  // Headless 宿主不启动本机语音进程。
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: speechStorage('system'),
  });
  const input = 'id:translation-source-input';
  const read = 'label:朗读原文';
  const failure = 'text:朗读原文失败';

  await app.type(input, '示例');
  await app.press(read);
  await app.waitFor(failure);
  expect(app.shows('label:停止朗读原文')).toBe(false);
  expect(app.requests()).toEqual([]);

  await app.type(input, '文本');
  expect(app.shows(failure)).toBe(false);
  expect(app.enabled(read)).toBe(true);
});

test('原文工具在深浅主题中都有可见的悬停背景', async () => {
  const app = await open('./fixtures/Translate.tsx', viewport);
  const input = 'id:translation-source-input';
  const panel = 'id:translation-source-panel';
  await app.type(input, '原文');

  for (const colorScheme of ['light', 'dark'] as const) {
    await app.setColorScheme(colorScheme);
    const panelBackground = app.viewStyle(panel)?.backgroundColor;
    for (const tool of ['label:复制原文', 'label:清空原文']) {
      const idleBackground = app.viewStyle(tool)?.backgroundColor;
      await app.hover(tool);
      const hoverBackground = app.viewStyle(tool)?.backgroundColor;
      expect(hoverBackground).toBeTruthy();
      expect(hoverBackground).not.toBe(panelBackground);
      expect(hoverBackground).not.toBe(idleBackground);
      await app.hover(input);
      expect(app.viewStyle(tool)?.backgroundColor).toBe(idleBackground);
    }
  }
});

test('翻译窗口使用语义配色，跟随系统切换深浅主题', async () => {
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    colorScheme: 'light',
    storage: providerStorage(readyProfile),
  });

  expect(app.spanStyle('text:英语').color).toBe('#171717ff');
  const disclosure = 'id:translation-result-ready >> label:本轮服务翻译内容';
  expect(app.accessibility(disclosure)?.expanded).toBe(false);
  await app.press(disclosure);
  await app.waitFor('text:暂无翻译结果');
  expect(app.spanStyle('text:暂无翻译结果').color).toBe('#737373ff');
  expect(app.viewStyle(result)?.backgroundColor).toBe('#f5f5f5ff');
  await app.setColorScheme('dark');
  expect(app.spanStyle('text:英语').color).toBe('#e5e5e5ff');
  expect(app.spanStyle('text:暂无翻译结果').color).toBe('#a1a1a1ff');
  expect(app.viewStyle(result)?.backgroundColor).toBe('#262626ff');
});

test('缩放后整窗随内容滚动，仍可操作输入并看到最后一张卡片', async () => {
  const list = 'id:translation-results';
  const lastCard = 'id:translation-result-last';
  const app = await open('./fixtures/Translate.tsx', {
    ...viewport,
    storage: providerStorage(
      readyProfile,
      provider('middle', '中间'),
      provider('last', '最后'),
    ),
  });
  await app.type('id:translation-source-input', '草稿');
  for (const label of ['本轮服务', '中间', '最后']) {
    await app.press(`label:${label}翻译内容`);
  }

  for (const [width, height] of [
    [320, 320],
    [640, 480],
    [480, 320],
  ]) {
    await app.setViewport(width, height);
    const before = app.layout('id:translation-source-panel')!;
    await app.scroll(list, 1000);
    expect(app.layout(lastCard + ' >> text:暂无翻译结果')?.clipped).toBe(false);
    // 原文面板随整窗滚动上移，不再固定。
    expect(app.layout('id:translation-source-panel')!.y).toBeLessThan(before.y);
    expect(app.value('id:translation-source-input')).toBe('草稿');
  }
});
