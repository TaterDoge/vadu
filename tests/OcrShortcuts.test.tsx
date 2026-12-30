import { expect, open, type OpenOptions, test } from 'nsh/test';

import {
  plainTranslationBody,
  translationBody,
} from './fixtures/llm-responses';
import { provider, providerStorageWithKeys } from './fixtures/provider-config';

const sseHeaders = { 'content-type': 'text/event-stream' };

type App = Awaited<ReturnType<typeof open>>;

function events(app: App): string[] {
  const text = app.texts().find((line) => line.startsWith('任务事件 '));
  if (!text) throw new Error('未找到 OCR 任务事件');
  return JSON.parse(text.slice('任务事件 '.length));
}

async function waitForEvent(app: App, event: string) {
  await app.waitUntil(() => events(app).includes(event));
}

function clipboardStub(
  writes: string[],
  outcome: 'written' | 'requested' | 'failed' | 'throw',
) {
  return {
    nsh: {
      'Clipboard.writeText': (text: string) => {
        writes.push(text);
        if (outcome === 'throw') throw new Error('clipboard refused');
        return outcome;
      },
    },
  };
}

function ocrStorage() {
  return providerStorageWithKeys(
    provider('ready', '本轮服务', { model: ['model-a'] }),
  );
}

async function openOcr(options: OpenOptions = {}) {
  const { modules, ...rest } = options;
  return open('./fixtures/OcrShortcuts.tsx', {
    width: 1200,
    height: 800,
    platform: 'macos',
    ...rest,
    modules: {
      ...screenRecordingStub,
      ...modules,
    },
  });
}

function ocrStorageWithTargets(
  defaultTargetLanguage: string,
  secondTargetLanguage: string,
) {
  const storage = ocrStorage();
  const document = JSON.parse(storage['vadu.config']);
  document.settings.general.defaultTargetLanguage = defaultTargetLanguage;
  document.settings.general.secondTargetLanguage = secondTargetLanguage;
  return { ...storage, 'vadu.config': JSON.stringify(document) };
}

function ocrStorageWithSecondTarget(secondTargetLanguage: string) {
  return ocrStorageWithTargets('en', secondTargetLanguage);
}

function ocrShortcutStorage() {
  const storage = providerStorageWithKeys(
    provider('ready', '本轮服务', { model: ['model-a'] }),
  );
  const document = JSON.parse(storage['vadu.config']);
  document.settings.shortcuts = document.settings.shortcuts.map(
    (binding: { id: string; keystroke: string | null; enabled: boolean }) =>
      binding.id === 'ocr-translate'
        ? { ...binding, keystroke: 'alt+shift+t' }
        : binding.id === 'ocr-copy'
          ? { ...binding, keystroke: 'alt+shift+c' }
          : binding,
  );
  return { ...storage, 'vadu.config': JSON.stringify(document) };
}

const screenRecordingStub = {
  'vadu-ocr': { 'ScreenCapture.screenRecordingGranted': () => true },
};

const pointerStub = {
  'vadu-pointer': {
    'Pointer.position': null,
    'Pointer.accessibilityGranted': true,
    'Pointer.requestAccessibility': true,
  },
};

test('缺少屏幕录制权限时弹窗引导，不进入截图流程', async () => {
  const app = await openOcr({
    storage: ocrStorage(),
    modules: {
      'vadu-ocr': { 'ScreenCapture.screenRecordingGranted': () => false },
    },
  });
  app.onDialog(() => '打开系统设置');
  await app.press('id:ocr-translate');
  await app.waitUntil(() => app.openedUrls().length === 1);
  expect(app.dialogs()).toEqual([
    {
      title: '需要屏幕录制权限',
      message:
        '请前往「系统设置 → 隐私与安全性 → 录屏与系统录音」页面，为 vadu 启用权限。',
      buttons: ['取消', '打开系统设置'],
      cancelable: false,
      sheet: false,
    },
  ]);
  expect(app.openedUrls()).toEqual([
    'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture',
  ]);
  expect(events(app)).toEqual([]);
  expect(app.window('translate').state()).toBeNull();
});

test('屏幕录制权限检测抛错时继续框选，不误弹授权提示', async () => {
  const app = await openOcr({
    storage: ocrStorage(),
    modules: {
      'vadu-ocr': {
        'ScreenCapture.screenRecordingGranted': () => {
          throw new Error('private detection failure');
        },
      },
    },
  });
  await app.press('id:ocr-translate');
  await waitForEvent(app, 'capture');
  expect(app.dialogs()).toEqual([]);
  expect(app.texts().join(' ')).not.toContain('private');
});

test('OCR 原文是默认目标语言时使用第二目标语言', async () => {
  const app = await openOcr({
    storage: ocrStorageWithSecondTarget('de'),
    network: {
      'POST https://example.com/v1/chat/completions': {
        headers: sseHeaders,
        body: translationBody('译文'),
      },
    },
  });
  await app.host.send('set-text', 'This is an English OCR sentence.');
  await app.press('id:ocr-translate');
  await app.waitUntil(() => app.requests().length > 0);
  expect(app.shows('text:德语')).toBe(true);
  expect(JSON.parse(app.requests()[0].body!).messages[0].content).toContain(
    'from English to German',
  );
});

test('OCR 原文是第二目标语言时使用默认目标语言', async () => {
  const app = await openOcr({
    storage: ocrStorageWithTargets('zh-Hans', 'en'),
    network: {
      'POST https://example.com/v1/chat/completions': {
        headers: sseHeaders,
        body: translationBody('译文'),
      },
    },
  });
  await app.host.send('set-text', 'This is an English OCR sentence.');
  await app.press('id:ocr-translate');
  await app.waitUntil(() => app.requests().length > 0);
  expect(app.shows('text:简体中文')).toBe(true);
  expect(JSON.parse(app.requests()[0].body!).messages[0].content).toContain(
    'from English to Simplified Chinese',
  );
});

for (const [name, text, source] of [
  ['韩文', '안녕하세요 반갑습니다', 'Korean'],
  ['日文', 'こんにちは世界', 'Japanese'],
  ['法文', 'Bonjour le monde', 'French'],
] as const) {
  test(`OCR 原文是${name}时使用默认目标语言`, async () => {
    const app = await openOcr({
      storage: ocrStorageWithTargets('zh-Hans', 'en'),
      network: {
        'POST https://example.com/v1/chat/completions': {
          headers: sseHeaders,
          body: translationBody('译文'),
        },
      },
    });
    await app.host.send('set-text', text);
    await app.press('id:ocr-translate');
    await app.waitUntil(() => app.requests().length > 0);
    expect(app.shows('text:简体中文')).toBe(true);
    expect(JSON.parse(app.requests()[0].body!).messages[0].content).toContain(
      `from ${source} to Simplified Chinese`,
    );
  });
}

test('真实全局 OCR 翻译快捷键进入 Spatial OCR 和翻译流程', async () => {
  const app = await open('./fixtures/Shortcuts.tsx', {
    width: 1200,
    height: 900,
    platform: 'macos',
    storage: ocrShortcutStorage(),
    network: {
      'POST https://example.com/v1/chat/completions': {
        headers: sseHeaders,
        body: translationBody('译文'),
      },
    },
    modules: { ...pointerStub, ...screenRecordingStub },
  });
  await app.host.send('press-shortcut', 'alt+shift+t');
  await app.waitUntil(() => app.window('translate').state()?.visible === true);
  await app.waitUntil(() => app.requests().length > 0);
  expect(app.texts().join(' ')).toContain(
    'OCR 事件 ["capture","prepare","recognize:spatial"]',
  );
  expect(
    JSON.stringify(JSON.parse(app.requests()[0].body!).messages),
  ).toContain('Hello OCR');
});

test('真实全局 OCR 复制快捷键不打开翻译窗', async () => {
  const writes: string[] = [];
  const app = await open('./fixtures/Shortcuts.tsx', {
    width: 1200,
    height: 900,
    platform: 'macos',
    storage: ocrShortcutStorage(),
    modules: {
      ...pointerStub,
      ...screenRecordingStub,
      nsh: {
        'Clipboard.writeText': (text: string) => {
          writes.push(text);
          return 'written';
        },
      },
    },
  });
  await app.host.send('press-shortcut', 'alt+shift+c');
  await app.waitUntil(() => writes.length === 1);
  expect(writes).toEqual(['Hello OCR']);
  expect(app.window('translate').state()).toBeNull();
  expect(app.texts().join(' ')).toContain(
    'OCR 事件 ["capture","prepare","recognize:spatial"]',
  );
});

test('慢截图期间先显示翻译窗和识别状态', async () => {
  const app = await openOcr({ storage: ocrStorage() });
  await app.host.send('set-hold-capture', true);
  await app.press('id:ocr-translate');
  await waitForEvent(app, 'capture');
  expect(app.window('translate').state()?.visible).toBe(true);
  await app.waitFor('text:正在识别…');
  expect(events(app)).not.toContain('recognize:spatial');
  await app.host.send('release-capture');
  await waitForEvent(app, 'recognize:spatial');
});

test('模型准备期间翻译窗保持可见并显示识别状态', async () => {
  const app = await openOcr({ storage: ocrStorage() });
  await app.host.send('set-hold-prepare', true);
  await app.press('id:ocr-translate');
  await waitForEvent(app, 'prepare');
  expect(app.window('translate').state()?.visible).toBe(true);
  await app.waitFor('text:正在识别…');
  await waitForEvent(app, 'capture-ready');
  expect(events(app)).not.toContain('recognize:spatial');
  await app.host.send('release-prepare');
  await waitForEvent(app, 'recognize:spatial');
});

test('截图完成就显示翻译窗和进度，识别完成才提交翻译', async () => {
  const app = await openOcr({
    storage: ocrStorage(),
    network: {
      'POST https://example.com/v1/chat/completions': {
        headers: sseHeaders,
        body: translationBody('译文'),
      },
    },
  });
  await app.host.send('set-hold', true);
  await app.press('id:ocr-translate');
  await waitForEvent(app, 'recognize:spatial');
  expect(app.window('translate').state()?.visible).toBe(true);
  await app.waitFor('text:正在识别…');
  expect(app.requests()).toHaveLength(0);
  await app.host.send('release');
  await app.waitUntil(() => app.requests().length === 1);
  expect(app.value('id:translation-source-input')).toBe('Hello OCR');
  expect(app.shows('text:正在识别…')).toBe(false);
});

test('截图进行中隐藏翻译窗会丢弃迟到的截图', async () => {
  const app = await openOcr({ storage: ocrStorage() });
  await app.host.send('set-hold-capture', true);
  await app.press('id:ocr-translate');
  await waitForEvent(app, 'capture');
  await app.waitFor('text:正在识别…');
  await app.host.send('hide-translate');
  await app.host.send('release-capture');
  await app.wait(50);
  expect(app.window('translate').state()?.visible).toBe(false);
  expect(app.shows('text:正在识别…')).toBe(false);
  expect(events(app)).not.toContain('recognize:spatial');
  expect(app.requests()).toHaveLength(0);
  await waitForEvent(app, 'release:1');
});

test('推理时隐藏翻译窗会取消 OCR，不提交迟到的结果', async () => {
  const app = await openOcr({ storage: ocrStorage() });
  await app.host.send('set-hold', true);
  await app.press('id:ocr-translate');
  await waitForEvent(app, 'recognize:spatial');
  await app.waitFor('text:正在识别…');
  await app.host.send('hide-translate');
  await waitForEvent(app, 'cancel-native');
  await app.host.send('release');
  await app.wait(50);
  expect(app.window('translate').state()?.visible).toBe(false);
  expect(app.shows('text:正在识别…')).toBe(false);
  expect(app.requests()).toHaveLength(0);
});

test('识别失败时撤掉进度，不提交翻译', async () => {
  const app = await openOcr({ storage: ocrStorage() });
  await app.host.send('set-hold', true);
  await app.host.send('set-text', '   ');
  await app.press('id:ocr-translate');
  await app.waitFor('text:正在识别…');
  await app.host.send('release');
  await waitForEvent(app, 'notify:ERR_VADU_OCR_EMPTY');
  expect(app.window('translate').state()?.visible).toBe(true);
  expect(app.shows('text:正在识别…')).toBe(false);
  expect(app.requests()).toHaveLength(0);
});

test('推理时编辑原文会取消 OCR 并保留手动输入', async () => {
  const app = await openOcr({ storage: ocrStorage() });
  await app.host.send('set-hold', true);
  await app.press('id:ocr-translate');
  await app.waitFor('text:正在识别…');
  await app.type('id:translation-source-input', 'My draft');
  await waitForEvent(app, 'cancel-native');
  await app.host.send('release');
  await app.wait(50);
  expect(app.shows('text:正在识别…')).toBe(false);
  expect(app.value('id:translation-source-input')).toBe('My draft');
  expect(app.requests()).toHaveLength(0);
});

test('模型准备与框选并行；Spatial 布局要求可与自定义指令同时发送', async () => {
  const storage = ocrStorage();
  const document = JSON.parse(storage['vadu.config']);
  const instruction = 'Use a formal tone.';
  document.settings.translationPrompts = {
    activeId: 'ocr',
    custom: [
      {
        id: 'ocr',
        name: '截图',
        systemPrompt: instruction,
        prompt: '{{input}}',
      },
    ],
  };
  const app = await openOcr({
    storage: { ...storage, 'vadu.config': JSON.stringify(document) },
    network: {
      'POST https://example.com/v1/chat/completions': {
        headers: sseHeaders,
        body: translationBody('译文'),
      },
    },
  });
  await app.press('id:ocr-translate');
  await app.waitUntil(() => app.window('translate').state()?.visible === true);
  await app.waitUntil(() => app.requests().length > 0);
  expect(events(app).slice(0, 4)).toEqual([
    'capture',
    'capture-ready',
    'prepare',
    'recognize:spatial',
  ]);
  expect(app.value('id:translation-source-input')).toBe('Hello OCR');
  const body = JSON.parse(app.requests()[0].body!);
  expect(body.model).toBe('model-a');
  expect(JSON.stringify(body.messages)).toContain('Hello OCR');
  expect(body.messages[0].content).toContain(
    'Preserve the spatial layout of the input',
  );
  expect(body.messages[0].content).toContain(instruction);
  expect(body.messages[1].content).toBe('Hello OCR');
});

for (const outcome of ['written', 'requested'] as const) {
  test(`复制 Spatial 识别结果（${outcome}）且不打开窗口`, async () => {
    const writes: string[] = [];
    const app = await openOcr({
      modules: clipboardStub(writes, outcome),
    });
    await app.press('id:ocr-copy');
    await app.waitUntil(() => writes.length === 1);
    expect(writes).toEqual(['Hello OCR']);
    expect(events(app).slice(0, 4)).toEqual([
      'capture',
      'capture-ready',
      'prepare',
      'recognize:spatial',
    ]);
    expect(app.window('translate').state()).toBeNull();
  });
}

for (const [name, text, expected] of [
  ['单行', '你好\n', '你好'],
  ['多行', '  第一行\r\n\r\n第二行  \r\n\r\n', '  第一行\r\n\r\n第二行  '],
] as const) {
  test(`OCR 复制${name}文字时只去掉末尾换行`, async () => {
    const writes: string[] = [];
    const app = await openOcr({ modules: clipboardStub(writes, 'written') });
    await app.host.send('set-text', text);
    await app.press('id:ocr-copy');
    await app.waitUntil(() => writes.length === 1);
    expect(writes).toEqual([expected]);
  });

  test(`OCR 识别并翻译${name}文字时原文和请求只去掉末尾换行`, async () => {
    const app = await openOcr({
      storage: ocrStorage(),
      network: {
        'POST https://example.com/v1/chat/completions': {
          headers: sseHeaders,
          body:
            name === '多行'
              ? plainTranslationBody('译文')
              : translationBody('译文'),
        },
      },
    });
    await app.host.send('set-text', text);
    await app.press('id:ocr-translate');
    await app.waitUntil(() => app.requests().length > 0);
    expect(app.value('id:translation-source-input')).toBe(expected);
    const body = JSON.parse(app.requests()[0].body!);
    expect(body.messages[1].content.endsWith(expected)).toBe(true);
    expect(!!body.response_format).toBe(name === '单行');
  });
}

test('OCR 结束后释放冻结帧', async () => {
  const writes: string[] = [];
  const app = await openOcr({ modules: clipboardStub(writes, 'written') });
  await app.press('id:ocr-copy');
  await app.waitUntil(() => writes.length === 1);
  await waitForEvent(app, 'release:1');
});

test('文本为空时安全通知且不交付', async () => {
  const writes: string[] = [];
  const app = await openOcr({ modules: clipboardStub(writes, 'written') });
  await app.host.send('set-text', '   ');
  await app.press('id:ocr-copy');
  await waitForEvent(app, 'notify:ERR_VADU_OCR_EMPTY');
  expect(writes).toEqual([]);
  expect(app.window('translate').state()).toBeNull();
});

test('忙碌时忽略重复快捷键', async () => {
  const writes: string[] = [];
  const app = await openOcr({ modules: clipboardStub(writes, 'written') });
  await app.host.send('set-hold', true);
  await app.press('id:ocr-copy');
  await waitForEvent(app, 'recognize:spatial');
  await app.press('id:ocr-copy');
  await app.press('id:ocr-translate');
  await app.host.send('release');
  await app.waitUntil(() => writes.length === 1);
  expect(events(app).filter((event) => event === 'capture')).toHaveLength(1);
  expect(app.window('translate').state()).toBeNull();
});

test('取消后丢弃迟到 OCR 结果并清理截图', async () => {
  const writes: string[] = [];
  const app = await openOcr({ modules: clipboardStub(writes, 'written') });
  await app.host.send('set-hold', true);
  await app.press('id:ocr-copy');
  await waitForEvent(app, 'recognize:spatial');
  await app.press('id:ocr-cancel');
  await app.host.send('release');
  await app.wait(50);
  expect(writes).toEqual([]);
  expect(events(app)).toContain('cancel-native');
  await waitForEvent(app, 'release:1');
});

test('已取消的 OCR 晚于新任务返回时不交付结果或释放新任务', async () => {
  const writes: string[] = [];
  const app = await openOcr({ modules: clipboardStub(writes, 'written') });
  await app.host.send('set-hold', true);
  await app.press('id:ocr-copy');
  await waitForEvent(app, 'recognize:spatial');
  await app.press('id:ocr-cancel');
  await app.press('id:ocr-copy');
  const recognitionCount = () =>
    events(app).filter((event) => event === 'recognize:spatial').length;
  await app.waitUntil(() => recognitionCount() === 2);

  await app.host.send('release');
  await app.press('id:ocr-copy');
  expect(writes).toEqual([]);
  expect(recognitionCount()).toBe(2);

  await app.host.send('set-text', '第二次识别');
  await app.host.send('release');
  await app.waitUntil(() => writes.length === 1);
  expect(writes).toEqual(['第二次识别']);
});

for (const outcome of ['failed', 'throw'] as const) {
  test(`剪贴板失败（${outcome}）时通知且不打开翻译窗`, async () => {
    const writes: string[] = [];
    const app = await openOcr({ modules: clipboardStub(writes, outcome) });
    await app.press('id:ocr-copy');
    await waitForEvent(app, 'notify:ERR_VADU_OCR_CLIPBOARD');
    expect(writes).toEqual(['Hello OCR']);
    expect(app.window('translate').state()).toBeNull();
  });
}

for (const [name, code] of [
  ['未知错误', 'ERR_VADU_OCR_UNKNOWN'],
  ['通知权限不可用', 'ERR_VADU_OCR_EMPTY'],
] as const) {
  test(`失败通知只暴露安全文案（${name}）`, async () => {
    const shown: { id: string; title: string; body?: string | null }[] = [];
    const app = await openOcr({
      modules: {
        nsh: {
          'Notifications.show': (options: {
            id: string;
            title: string;
            body?: string | null;
          }) => {
            shown.push(options);
            return true;
          },
        },
      },
    });
    await app.host.send(
      'notify',
      name === '未知错误'
        ? { message: 'private /Users/x/model.rten' }
        : { code },
    );
    await app.waitUntil(() => shown.length === 1);
    expect(shown[0].id).toBe('vadu-ocr-failure');
    expect(JSON.stringify(shown)).not.toContain('private');
  });
}

for (const mode of ['拒绝', '异常']) {
  test(`系统通知${mode}时显示安全的布局错误提示，随后自动关闭`, async () => {
    const app = await openOcr({
      clock: {},
      modules: {
        nsh: {
          'Notifications.show': () => {
            if (mode === '异常') throw new Error('private');
            return false;
          },
        },
      },
    });
    await app.host.send('notify', {
      code: 'ERR_VADU_OCR_DISPLAY_MISMATCH',
      message: 'private',
    });
    await app.waitFor('id:ocr-failure-hint');
    expect(app.texts().join(' ')).toContain('截图与显示器布局不一致');
    expect(app.texts().join(' ')).not.toContain('private');
    await app.wait(4100);
    expect(app.shows('id:ocr-failure-hint')).toBe(false);
  });
}
