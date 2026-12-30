import { expect, open, type OpenOptions, test } from 'nsh/test';

import {
  plainTranslationBody,
  translationBody,
} from './fixtures/llm-responses';
import { provider, providerStorageWithKeys } from './fixtures/provider-config';
import { defaultShortcuts, settingsDocument } from './fixtures/settings-config';

async function openWindows(options: OpenOptions = {}) {
  return open('./fixtures/Windows.tsx', {
    width: 1200,
    height: 800,
    platform: 'macos',
    host: {},
    storage: { 'vadu.config': JSON.stringify(settingsDocument()) },
    ...options,
  });
}

test('翻译窗口 Command + 逗号恢复设置窗口并保留分类', async () => {
  const app = await openWindows();
  const main = app.window('main');
  await app.press('id:settings-appearance');
  await main.pressClose();
  await app.host.send('open-translate');
  await app.keyboard.press('cmd+,');
  expect(main.state()).toMatchObject({ visible: true, focused: true });
  expect(app.count('label:外观')).toBe(2);
  await app.waitUntil(() => app.window('translate').state()?.visible === false);

  await app.host.send('minimize-settings');
  await app.waitUntil(() => main.state()?.minimized === true);
  await app.host.send('open-translate');
  await app.keyboard.press('cmd+,');
  expect(main.state()).toMatchObject({
    visible: true,
    focused: true,
    minimized: false,
  });
  expect(app.count('label:外观')).toBe(2);
});

test('单击翻译窗设置按钮恢复设置窗口并保留分类', async () => {
  const app = await openWindows();
  const main = app.window('main');
  await app.press('id:settings-appearance');
  await main.pressClose();
  await app.host.send('open-translate');
  await app.press('id:translation-toolbar >> label:打开设置');
  expect(main.state()).toMatchObject({ visible: true, focused: true });
  expect(app.count('label:外观')).toBe(2);
  await app.waitUntil(() => app.window('translate').state()?.visible === false);
});

test('翻译服务空状态可打开设置并保留原文草稿', async () => {
  const app = await openWindows();
  await app.host.send('open-translate');
  const input = 'id:translation-source-input';
  const settings = 'label:前往设置';
  await app.waitFor(settings);
  expect(app.layout(settings)?.clipped).toBe(false);

  await app.type(input, '草稿');
  await app.press(settings);
  expect(app.window('main').state()).toMatchObject({
    visible: true,
    focused: true,
  });
  await app.waitUntil(() => app.window('translate').state()?.visible === false);

  await app.host.send('open-translate');
  expect(app.value(input)).toBe('草稿');
});

test('翻译窗口首次唤起即把键盘输入交给原文输入', async () => {
  const app = await openWindows();
  await app.host.send('open-translate');
  await app.keyboard.press('a');
  expect(app.value('id:translation-source-input')).toBe('a');
});

test('浮窗 Command + C 优先复制选区，否则复制第一个翻译源的译文', async () => {
  const first = provider('first', '第一服务');
  const second = provider('second', '第二服务', {
    baseUrl: 'https://second.example.com/v1',
  });
  const app = await openWindows({
    storage: providerStorageWithKeys(first, second),
    clock: {},
    clipboard: '已有内容',
    network: {
      [`POST ${first.baseUrl}/chat/completions`]: {
        headers: { 'content-type': 'text/event-stream' },
        body: translationBody('第一译文'),
      },
      [`POST ${second.baseUrl}/chat/completions`]: {
        headers: { 'content-type': 'text/event-stream' },
        body: translationBody('第二译文'),
      },
    },
  });
  await app.host.send('open-translate');
  const input = 'id:translation-source-input';
  await app.type(input, '测试原文');
  await app.keyboard.press('cmd+c');
  expect(app.clipboard()).toBe('已有内容');
  expect(app.shows('text:复制成功')).toBe(false);
  await app.submit(input);
  await app.waitFor('text:第一译文');
  await app.waitFor('text:第二译文');
  await app.keyboard.press('cmd+c');
  expect(app.clipboard()).toBe('第一译文');
  await app.waitFor('text:复制成功');
  await app.press(input);
  await app.keyboard.press('cmd+a');
  await app.keyboard.press('cmd+c');
  expect(app.clipboard()).toBe('测试原文');
  expect(app.count('text:复制成功')).toBe(1);
  await app.wait(2500);
  expect(app.shows('text:复制成功')).toBe(false);
});

test('浮窗可用 Tab 到达并激活主要控件', async () => {
  const app = await openWindows({
    clock: {},
    storage: providerStorageWithKeys(provider('ready', '键盘测试服务')),
    network: {
      'POST https://example.com/v1/chat/completions': {
        headers: { 'content-type': 'text/event-stream' },
        body: plainTranslationBody('键盘译文'),
      },
    },
  });
  const key = (keys: string) => app.keyboard.press(keys);
  const input = 'id:translation-source-input';
  await app.host.send('open-translate');

  await key('shift+tab');
  await key('shift+tab');
  await key('space');
  expect(app.shows('label:取消固定窗口')).toBe(true);
  await key('space');
  expect(app.shows('label:固定窗口')).toBe(true);

  await key('tab'); // 打开设置
  await key('tab'); // 原文
  await key('a');
  expect(app.value(input)).toBe('a');
  expect(app.enabled('label:朗读原文')).toBe(false);
  await key('tab'); // 识别待完成，跳过朗读原文，到复制原文
  await key('tab'); // 目标语言
  await key('tab'); // 清空原文
  await key('space');
  expect(app.value(input)).toBe('');
  await app.type(input, 'The quick brown fox');
  await key('shift+enter');
  await app.type(input, 'jumps over the lazy dog.');
  expect(app.value(input)).toBe(
    'The quick brown fox\njumps over the lazy dog.',
  );
  expect(app.requests()).toEqual([]);
  await app.waitFor('text:识别为英语');
  await key('enter');
  await app.waitFor('id:translation-result-ready >> text:键盘译文');
  await app.waitUntil(() => app.enabled(input));
  await key('tab'); // 朗读原文
  await key('tab'); // 复制原文
  await key('tab'); // 目标语言
  await key('tab'); // 清空原文
  await key('tab'); // 展开或折叠译文
  const disclosure = 'label:键盘测试服务翻译内容';
  await key('space');
  expect(app.accessibility(disclosure)?.expanded).toBe(false);
  await key('enter');
  expect(app.accessibility(disclosure)?.expanded).toBe(true);
  await key('tab'); // 朗读译文
  await key('tab'); // 复制译文
  await key('space');
  await app.waitUntil(() => app.clipboard() === '键盘译文');

  await key('shift+tab'); // 朗读译文
  await key('shift+tab'); // 展开或折叠译文
  await key('shift+tab'); // 清空原文
  await key('shift+tab'); // 目标语言
  await key('enter');
  await app.waitFor('id:translation-language-popover >> label:搜索语言');
  await key('escape');
  expect(app.accessibility('id:translation-language')?.expanded).toBe(false);
  await key('shift+tab'); // 复制原文
  await key('space');
  await app.waitUntil(() => app.clipboard() === app.value(input));
  await app.waitUntil(() => !app.shows('label:搜索语言'));
});

test('浮窗保留手动目标语言，修改默认语种才重置并用于下一次翻译', async () => {
  const app = await openWindows({
    storage: providerStorageWithKeys(provider('ready', '测试服务商')),
    network: {
      'POST https://example.com/v1/chat/completions': {
        headers: { 'content-type': 'text/event-stream' },
        body: translationBody('测试译文'),
      },
    },
  });
  const target = 'id:translation-language';
  const input = 'id:translation-source-input';
  await app.host.send('open-translate');
  await app.press('label:固定窗口');
  await app.press(target);
  await app.press(`${target}-popover >> text:日语`);
  await app.waitFor(`${target} >> text:日语`);

  await app.host.send('open-settings');
  await app.press('id:second-target-language');
  await app.press('id:second-target-language-popover >> text:韩语');
  await app.waitFor('id:second-target-language >> text:韩语');
  expect(app.shows(`${target} >> text:日语`)).toBe(true);
  await app.press('id:default-target-language');
  await app.press('id:default-target-language-popover >> text:简体中文');
  await app.waitFor(`${target} >> text:简体中文`);
  await app.host.send('open-translate');
  await app.paste(input, { text: 'Hello, I would like to order a coffee.' });
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 1);
  expect(JSON.parse(app.requests()[0].body!).messages[0].content).toContain(
    'from English to Simplified Chinese',
  );
});

test('切换朗读服务停止当前音频并更新浮窗原文和译文', async () => {
  const app = await openWindows({
    storage: providerStorageWithKeys(provider('ready', '测试服务商')),
    network: {
      'POST https://example.com/v1/chat/completions': {
        headers: { 'content-type': 'text/event-stream' },
        body: translationBody('测试译文'),
      },
    },
  });
  const input = 'id:translation-source-input';
  const source = 'label:朗读原文';
  const result = 'id:translation-result-ready >> label:朗读译文';
  const select = 'id:speech-provider';

  await app.host.send('open-translate');
  await app.press('label:固定窗口');
  await app.type(input, '测试原文');
  await app.submit(input);
  await app.waitUntil(() => app.enabled(result));
  expect(app.enabled(source)).toBe(true);

  for (const option of ['google', 'baidu', '系统']) {
    await app.host.send('open-settings');
    await app.press('id:settings-providers');
    await app.press('label:朗读');
    await app.waitUntil(() => app.enabled(select));
    await app.press(select);
    await app.press('text:' + option);
    expect(app.window('translate').state()?.visible).toBe(true);
    await app.host.send('open-translate');
    expect(app.enabled(source)).toBe(true);
    expect(app.enabled(result)).toBe(true);
    if (option === 'google') {
      await app.press(result);
      await app.waitUntil(() =>
        app.audio().some((call) => call.command === 'resume'),
      );
    }
  }
  expect(app.audio().map((call) => call.command)).toEqual([
    'open',
    'resume',
    'close',
  ]);
});

test('Windows Ctrl + W 隐藏聚焦的设置或翻译窗口，保留分类和草稿', async () => {
  const app = await openWindows({ platform: 'windows' });
  const main = app.window('main');
  await app.press('id:settings-appearance');
  await app.keyboard.press('ctrl+w');
  expect(main.state()?.visible).toBe(false);
  await app.host.send('open-settings');
  expect(app.count('label:外观')).toBe(2);

  await app.host.send('open-translate');
  await app.type('id:translation-source-input', '草稿');
  await app.keyboard.press('ctrl+w');
  expect(app.window('translate').state()?.visible).toBe(false);
  expect(main.state()?.visible).toBe(true);
  await app.host.send('open-translate');
  expect(app.value('id:translation-source-input')).toBe('草稿');
});

test('Windows 录入 Ctrl + W 后优先使用自定义快捷键', async () => {
  const app = await openWindows({ platform: 'windows' });
  await app.press('id:settings-shortcuts');
  await app.press('id:shortcut-toggle-translate-input');
  await app.keyboard.press('ctrl+w');
  expect(app.shows('id:shortcut-toggle-translate-input >> text:W')).toBe(true);
  await app.keyboard.press('ctrl+w');
  expect(app.window('main').state()?.visible).toBe(true);
});

test('翻译窗口 Command + W 隐藏窗口，重新唤起后保留原文与输入焦点', async () => {
  const app = await openWindows();
  await app.host.send('open-translate');
  await app.type('id:translation-source-input', 'a');
  await app.keyboard.press('cmd+w');
  expect(app.window('translate').state()).toMatchObject({ visible: false });
  await app.host.send('open-translate');
  await app.keyboard.press('b');
  expect(app.value('id:translation-source-input')).toBe('ab');
});

test('设置窗口 Command + W 关闭，重新打开保留分类', async () => {
  const app = await openWindows();
  const main = app.window('main');
  await app.press('id:settings-appearance');
  await app.keyboard.press('cmd+w');
  expect(main.state()).toMatchObject({ visible: false });
  await app.host.send('open-settings');
  expect(main.state()).toMatchObject({ visible: true, focused: true });
  expect(app.count('label:外观')).toBe(2);
});

test('设置窗口录入快捷键时 Command + W 不关闭窗口', async () => {
  const app = await openWindows();
  const main = app.window('main');
  await app.press('id:settings-shortcuts');
  await app.press('id:shortcut-toggle-translate-input');
  await app.keyboard.press('cmd+w');
  expect(main.state()).toMatchObject({ visible: true, focused: true });
  expect(app.shows('id:shortcut-toggle-translate-input >> text:W')).toBe(true);
});

test('翻译浮窗快速连按两次 Esc 才隐藏，重新唤起保留草稿', async () => {
  const app = await openWindows({ clock: {} });
  const translate = app.window('translate');
  const input = 'id:translation-source-input';
  await app.host.send('open-translate');
  await app.type(input, '草稿');

  await app.keyboard.press('escape');
  expect(translate.state()?.visible).toBe(true);
  await app.clock!.runFor(400);
  await app.keyboard.press('escape');
  expect(translate.state()?.visible).toBe(true);
  await app.keyboard.press('escape');
  expect(translate.state()?.visible).toBe(false);

  await app.host.send('open-translate');
  expect(app.value(input)).toBe('草稿');
  await app.keyboard.press('escape');
  expect(translate.state()?.visible).toBe(true);
});

test('翻译浮窗失焦时不响应 Esc，重新聚焦后重新计数', async () => {
  const app = await openWindows({ clock: {} });
  const translate = app.window('translate');
  await app.host.send('open-translate');
  await app.press('label:固定窗口');
  await app.keyboard.press('escape');
  await app.host.send('open-settings');
  expect(translate.state()).toMatchObject({ visible: true, focused: false });

  await app.keyboard.press('escape');
  await app.keyboard.press('escape');
  expect(translate.state()?.visible).toBe(true);

  await app.host.send('open-translate');
  await app.keyboard.press('escape');
  expect(translate.state()?.visible).toBe(true);
  await app.keyboard.press('escape');
  expect(translate.state()?.visible).toBe(false);
});

test('双击 Esc 隐藏窗口不取消翻译，重新唤起后显示结果', async () => {
  const app = await openWindows({
    storage: providerStorageWithKeys(provider('ready', '本轮服务')),
    clock: {},
    network: {
      'POST https://example.com/v1/chat/completions': {
        delay: 3000,
        headers: { 'content-type': 'text/event-stream' },
        body: translationBody('迟到译文'),
      },
    },
  });
  const input = 'id:translation-source-input';
  const result = 'id:translation-result-ready';
  await app.host.send('open-translate');
  await app.type(input, 'Fake source');
  await app.submit(input);
  await app.waitUntil(() => app.requests().length === 1);
  await app.keyboard.press('escape');
  await app.keyboard.press('escape');
  await app.waitUntil(() => app.window('translate').state()?.visible === false);

  await app.wait(500);
  await app.host.send('open-translate');
  expect(app.enabled(input)).toBe(false);
  await app.waitFor(`${result} >> text:迟到译文`);
  expect(app.shows(`${result} >> text:已取消翻译`)).toBe(false);
  expect(app.enabled(input)).toBe(true);
  expect(app.requests()).toHaveLength(1);
});

test('设置窗口录入不触发翻译窗口动作，浮窗隐藏或关闭后解绑', async () => {
  const app = await openWindows();
  const main = app.window('main');
  await app.host.send('open-translate');
  await app.host.send('open-settings');
  await app.press('id:settings-shortcuts');
  const saved = app.storage();
  await app.press('id:shortcut-toggle-translate-input');
  await app.keyboard.press('cmd+,');
  expect(app.shows('text:此快捷键已用于其他动作，请选择其他组合。')).toBe(true);
  expect(app.storage()).toEqual(saved);
  await app.keyboard.press('escape');

  await main.pressClose();
  await app.host.send('hide-translate');
  await app.keyboard.press('cmd+,');
  expect(main.state()).toMatchObject({ visible: false });

  await app.host.send('open-translate');
  await app.window('translate').pressClose();
  await app.keyboard.press('cmd+,');
  expect(main.state()).toMatchObject({ visible: false });

  await app.host.send('open-translate');
  await app.keyboard.press('cmd+,');
  expect(main.state()).toMatchObject({ visible: true, focused: true });
});

test('已保存的打开设置 Command + W 优先于隐藏，键位和开关只读', async () => {
  const storage = {
    'vadu.config': JSON.stringify(
      settingsDocument([
        { ...defaultShortcuts[0], keystroke: 'alt+k' },
        { ...defaultShortcuts[1], keystroke: 'cmd+w' },
        ...defaultShortcuts.slice(2),
      ]),
    ),
  };
  const app = await openWindows({ storage });
  await app.press('id:settings-shortcuts');
  expect(app.shows('id:shortcut-open-settings-input >> text:W')).toBe(true);
  for (const id of ['open-settings', 'pin-translate']) {
    for (const control of ['input', 'enabled']) {
      await expect(
        app.press(`id:shortcut-${id}-${control}`),
      ).rejects.toMatchObject({ code: 'ERR_NSH_TEST_DISABLED' });
    }
  }
  expect(app.storage()).toEqual(storage);

  await app.host.send('open-translate');
  await app.keyboard.press('cmd+,');
  expect(app.window('main').state()).toMatchObject({ focused: false });
  await app.keyboard.press('cmd+w');
  expect(app.window('main').state()).toMatchObject({
    visible: true,
    focused: true,
  });

  const reopened = await openWindows({ storage });
  expect(reopened.count('id:settings-shortcuts-page')).toBe(0);
  await reopened.window('main').pressClose();
  await reopened.host.send('open-translate');
  await reopened.keyboard.press('cmd+,');
  expect(reopened.window('main').state()).toMatchObject({ visible: false });
  await reopened.keyboard.press('cmd+w');
  expect(reopened.window('main').state()).toMatchObject({
    visible: true,
    focused: true,
  });
});

test('已关闭的局内项保持只读，不拦截窗口隐藏或置顶', async () => {
  const app = await openWindows({
    storage: {
      'vadu.config': JSON.stringify(
        settingsDocument([
          defaultShortcuts[0],
          { ...defaultShortcuts[1], keystroke: 'cmd+w', enabled: false },
          { ...defaultShortcuts[2], enabled: false },
          ...defaultShortcuts.slice(3),
        ]),
      ),
    },
  });
  await app.press('id:settings-shortcuts');
  expect(app.accessibility('id:shortcut-open-settings-enabled')?.checked).toBe(
    'false',
  );
  expect(app.enabled('id:shortcut-open-settings-enabled')).toBe(false);
  await app.window('main').pressClose();
  await app.host.send('open-translate');
  await app.keyboard.press('cmd+p');
  expect(app.shows('label:固定窗口')).toBe(true);
  await app.keyboard.press('cmd+w');
  expect(app.window('translate').state()).toMatchObject({ visible: false });
  expect(app.window('main').state()).toMatchObject({ visible: false });
});

test('配置损坏时保留原文并停用快捷键', async () => {
  const app = await openWindows({ storage: { 'vadu.config': '{' } });
  await app.window('main').pressClose();
  await app.host.send('open-translate');
  await app.keyboard.press('cmd+,');
  expect(app.window('main').state()).toMatchObject({ visible: false });
  expect(app.storage()['vadu.config']).toBe('{');
});
