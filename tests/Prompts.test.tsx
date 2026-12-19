import { expect, open, test } from 'nsh/test';

import { dictionarySchema } from '../src/feature/dictionary/entry';
import {
  builtinDictionaryPrompts,
  dailyDictionaryPromptId,
  defaultDictionarySettings,
  findDictionaryPrompt,
} from '../src/feature/settings/dictionary/config';
import {
  builtinPrompts,
  promptJsonLimit,
} from '../src/feature/settings/prompts/config';
import { provider, providerStorageWithKeys } from './fixtures/provider-config';
import { reopenSettings } from './fixtures/reopen-settings';
import { settingsDocument } from './fixtures/settings-config';

const category = 'id:settings-prompts';
const add = 'id:prompt-add';
const name = 'id:prompt-name';
const system = 'id:prompt-system';
const message = 'id:prompt-message';
const save = 'id:prompt-save';
const dictionaryMode = 'id:prompts-mode-dictionary';
const dictionaryAdd = 'id:dictionary-add';

async function openDictionary(options: Parameters<typeof open>[1] = {}) {
  const app = await openPrompts(options);
  await app.press(dictionaryMode);
  await app.waitFor(dictionaryAdd);
  return app;
}

function savedDictionary(app: Awaited<ReturnType<typeof openPrompts>>) {
  return JSON.parse(app.storage()['vadu.config']).settings.dictionary;
}

async function openPrompts(options: Parameters<typeof open>[1] = {}) {
  const app = await open('../App.tsx', {
    platform: 'macos',
    width: 960,
    height: 620,
    ...options,
  });
  await reopenSettings(app);
  await app.press(category);
  await app.waitFor(add);
  return app;
}

function saved(app: Awaited<ReturnType<typeof openPrompts>>) {
  return JSON.parse(app.storage()['vadu.config']).settings.translationPrompts;
}

async function create(
  app: Awaited<ReturnType<typeof openPrompts>>,
  title: string,
) {
  await app.press(add);
  await app.type(name, title);
  await app.type(system, '使用正式语气。');
  await app.press(save);
  await app.waitFor(`label:编辑${title}`);
}

test('可独立新增、编辑、使用和删除多条提示词，重新打开恢复选择', async () => {
  const app = await openPrompts();
  expect(saved(app)).toEqual({ activeId: 'standard', custom: [] });
  await create(app, '技术文档');
  await create(app, '日常对话');
  const [technical, casual] = saved(app).custom;
  expect(technical.id).not.toBe(casual.id);
  expect(saved(app).activeId).toBe('standard');
  await app.press('label:使用技术文档');
  await app.waitUntil(() => saved(app).activeId === technical.id);

  const reopened = await openPrompts({ storage: app.storage() });
  expect(
    reopened.shows('id:prompt-' + technical.id + ' >> text:当前使用'),
  ).toBe(true);
  await reopened.press('label:编辑技术文档');
  expect(reopened.value(system)).toBe('使用正式语气。');
  await reopened.clear(system);
  await reopened.type(system, '保留命令行术语。');
  await reopened.press(save);
  await reopened.waitUntil(
    () => saved(reopened).custom[0].systemPrompt === '保留命令行术语。',
  );
  await reopened.press('label:编辑技术文档');
  await reopened.press('id:prompt-delete');
  await reopened.press('label:取消删除');
  expect(saved(reopened).custom).toHaveLength(2);
  await reopened.press('id:prompt-delete');
  await reopened.press('id:prompt-confirm-delete');
  await reopened.waitUntil(() => saved(reopened).custom.length === 1);
  expect(saved(reopened)).toEqual({ activeId: 'standard', custom: [casual] });
});

test('默认标准翻译显示陪读蛙的系统提示词和用户消息', async () => {
  const app = await openPrompts();
  await app.press('label:查看标准翻译');
  expect(app.value(system))
    .toBe(`You are a professional {{targetLanguage}} native translator who needs to fluently translate text into {{targetLanguage}}.

## Translation Rules
1. Output only the translated content, without explanations or additional content (such as "Here's the translation:" or "Translation as follows:")
2. The returned translation must maintain exactly the same number of paragraphs and format as the original text.
3. If the text contains HTML tags, consider where the tags should be placed in the translation while maintaining fluency.
4. For content that should not be translated (such as proper nouns, code, etc.), keep the original text.`);
  expect(app.value(message)).toBe(
    'Translate to {{targetLanguage}}:\n\n\n{{input}}',
  );
  expect(app.layout(system)?.height).toBe(192);
  expect(app.layout(message)?.height).toBe(112);
});

test('内置提示词使用同一套只读表单，复制后可直接编辑', async () => {
  const app = await openPrompts();
  await app.setViewport(500, 288);
  await app.scroll('id:settings-sidebar-scroll', 400);
  await app.press(category);
  await app.press('label:查看自然表达');
  const original = builtinPrompts.find(({ id }) => id === 'natural')!;
  const insert = 'label:在用户消息中插入目标语言';
  expect(app.value(name)).toBe(original.name);
  expect(app.value(system)).toBe(original.systemPrompt);
  expect(app.value(message)).toBe(original.prompt);
  expect(app.enabled(name)).toBe(false);
  expect(app.enabled(system)).toBe(false);
  expect(app.enabled(message)).toBe(false);
  expect(app.enabled(insert)).toBe(false);
  expect(app.shows(save)).toBe(false);

  const initialY = app.layout(message)!.y;
  await app.scroll(name, 300);
  expect(app.layout(message)!.y).toBeLessThan(initialY);
  await app.press('id:prompt-duplicate');
  expect(app.value(name)).toBe('自然表达 副本');
  expect(app.value(system)).toBe(original.systemPrompt);
  expect(app.value(message)).toBe(original.prompt);
  expect(app.enabled(name)).toBe(true);
  expect(app.enabled(system)).toBe(true);
  expect(app.enabled(message)).toBe(true);
  expect(app.enabled(insert)).toBe(true);
  await app.press(save);
  await app.waitFor('label:编辑自然表达 副本');
  expect(saved(app).activeId).toBe('standard');
  expect(saved(app).custom[0].systemPrompt).toBe(original.systemPrompt);
});

test('校验用户消息的原文变量，取消编辑会丢弃草稿', async () => {
  const app = await openPrompts();
  await app.setViewport(560, 480);
  await app.press(add);
  await app.type(name, '草稿');
  await app.clear(message);
  await app.type(message, '译成');
  await app.press('label:在用户消息中插入目标语言');
  expect(app.value(message)).toBe('译成{{targetLanguage}}');
  await app.press(save);
  await app.waitFor('text:用户消息必须包含一次 {{input}} 原文变量。');
  expect(saved(app).custom).toEqual([]);
  await app.press('label:在用户消息中插入原文');
  await app.type(system, '{{input}}');
  await app.press(save);
  await app.waitFor('text:请将 {{input}} 原文变量放在用户消息中。');
  expect(saved(app).custom).toEqual([]);
  await app.press('id:prompt-cancel');
  await app.press(add);
  expect(app.value(name)).toBe('');
  expect(app.value(message)).toBe('{{input}}');
});

test('矮窗口右侧面板可滚动正文，标题和保存按钮留在原位', async () => {
  const app = await openPrompts();
  await app.setViewport(440, 350);
  await app.press(add);
  const header = 'id:prompt-sheet-header';
  const titleBar = app.layout(header)!;
  const saveButton = app.layout(save)!;
  const body = app.layout('id:prompt-sheet-scroll')!;
  for (const selector of [name, system, message]) {
    const field = app.layout(selector)!;
    const left = field.x - body.x;
    const right = body.x + body.width - (field.x + field.width);
    expect(left).toBeGreaterThanOrEqual(4);
    expect(right).toBe(left);
    expect(field.x).toBe(titleBar.x);
    expect(field.width).toBe(titleBar.width);
  }
  expect(440 - (titleBar.x + titleBar.width)).toBeLessThan(titleBar.x);
  expect(titleBar.y).toBeLessThan(50);
  expect(saveButton.y).toBeGreaterThan(250);
  expect(saveButton.y + saveButton.height).toBeLessThan(350);
  const inputY = app.layout(message)!.y;
  await app.scroll(name, 300);
  const field = app.layout(message)!;
  expect(field.y).toBeLessThan(inputY);
  expect(field.y).toBeGreaterThan(titleBar.y + titleBar.height);
  expect(field.y + field.height).toBeLessThan(saveButton.y);
  expect(app.layout(header)?.y).toBe(titleBar.y);
  expect(app.layout(save)?.y).toBe(saveButton.y);
  await app.keyboard.press('escape');
  await app.waitUntil(() => !app.shows(header));
});

test('文件选择器只请求一个 JSON，校验整批后追加并重新生成 ID', async () => {
  const app = await openPrompts();
  const good = {
    name: '技术',
    systemPrompt: '保留术语。',
    prompt: '{{input}}',
  };
  const encoder = new TextEncoder();
  let json = JSON.stringify([good, { ...good, prompt: '{{webContent}}' }]);
  app.onPick((request) => {
    expect(request.kind).toBe('files');
    expect(request.multiple).toBe(false);
    expect(request.filters).toEqual([{ name: 'JSON', extensions: ['json'] }]);
    expect(request.maxSize).toBe(promptJsonLimit * 4);
    return [{ name: 'prompts.json', data: encoder.encode(json) }];
  });
  await app.press('id:prompt-import');
  await app.waitFor('text:提示词含有不支持的变量。');
  expect(saved(app).custom).toEqual([]);

  json = JSON.stringify([good, { ...good, name: '另一条' }]);
  await app.press('id:prompt-import');
  await app.waitFor('label:编辑另一条');
  await app.waitFor('id:prompt-toast >> text:已导入提示词。');
  const { activeId, custom } = saved(app);
  expect(custom[0].id).not.toBe(custom[1].id);
  expect(activeId).toBe('standard');
  expect(custom[0]).toMatchObject(good);
  expect(custom[1]).toMatchObject({ ...good, name: '另一条' });
});

test('取消文件选择保持配置，过大的 JSON 显示错误', async () => {
  const app = await openPrompts();
  const storage = app.storage();
  let picks = 0;
  app.onPick(() => {
    picks++;
    return null;
  });
  await app.press('id:prompt-import');
  await app.waitUntil(() => picks === 1 && app.enabled('id:prompt-import'));
  expect(app.shows('id:prompt-sheet-header')).toBe(false);
  expect(app.storage()).toEqual(storage);

  app.onPick(() => [
    { name: 'too-large.json', data: new Uint8Array(promptJsonLimit * 4 + 1) },
  ]);
  await app.press('id:prompt-import');
  await app.waitFor('text:提示词 JSON 文件太大。');
  expect(app.storage()).toEqual(storage);
});

test('导出文件只包含自定义模板，写入失败可重试', async () => {
  let exported = '';
  let writable = false;
  let writes = 0;
  const app = await openPrompts({
    modules: {
      'vadu-prompt-export': {
        'PromptExport.write': (json: string) => {
          writes++;
          if (!writable) throw new Error('private path');
          exported = json;
          return 'vadu-prompts-2.json';
        },
      },
    },
  });
  await app.press('id:prompt-export');
  await app.waitFor(
    'id:prompt-toast >> text:暂无可导出的自定义提示词，请先创建。',
  );
  expect(writes).toBe(0);
  expect(app.enabled('id:prompt-add')).toBe(true);
  await create(app, '技术文档');
  await app.press('id:prompt-export');
  await app.waitFor('text:无法保存提示词 JSON，请检查下载目录是否可写。');
  expect(app.texts().join(' ')).not.toContain('private path');

  writable = true;
  await app.press('id:prompt-export');
  await app.waitFor(
    'id:prompt-toast >> text:已保存到下载目录：vadu-prompts-2.json',
  );
  expect(JSON.parse(exported)).toEqual([
    { name: '技术文档', systemPrompt: '使用正式语气。', prompt: '{{input}}' },
  ]);
});

test('保存失败时保留草稿和上次保存的配置', async () => {
  const storage = { 'vadu.config': JSON.stringify(settingsDocument()) };
  const app = await openPrompts({
    storage,
    modules: {
      nsh: {
        'Storage.setItem': () => {
          throw new Error('private storage failure');
        },
      },
    },
  });
  await app.press(add);
  await app.type(name, '技术文档');
  await app.type(system, '使用正式语气。');
  await app.press(save);
  await app.waitFor('text:无法访问提示词配置，请稍后重试。');
  expect(app.value(system)).toBe('使用正式语气。');
  expect(app.enabled(save)).toBe(true);
  expect(app.storage()).toEqual(storage);
  expect(app.texts().join(' ')).not.toContain('private');
});

test('系统文件对话框期间挂起失焦隐藏，结束后恢复', async () => {
  const { holdSettingsFocus, settingsFocusHeld } =
    await import('../src/windows/settings/open');
  expect(settingsFocusHeld()).toBe(false);
  const release = holdSettingsFocus();
  expect(settingsFocusHeld()).toBe(true);
  const releaseAnother = holdSettingsFocus();
  release();
  release();
  expect(settingsFocusHeld()).toBe(true);
  releaseAnother();
  expect(settingsFocusHeld()).toBe(false);
});

test('词典模板查找回退到日常模板', () => {
  expect(findDictionaryPrompt(defaultDictionarySettings).name).toBe('日常英语');
  const custom = {
    id: 'mine',
    name: '我的词典',
    systemPrompt: '',
    prompt: '{{input}}',
  };
  expect(
    findDictionaryPrompt({
      ...defaultDictionarySettings,
      activeId: 'mine',
      custom: [custom],
    }),
  ).toEqual(custom);
  expect(
    findDictionaryPrompt({
      ...defaultDictionarySettings,
      activeId: 'missing',
    }).id,
  ).toBe(dailyDictionaryPromptId);
});

test('词典默认使用日常模板，可切换编程模板并在重新打开后恢复', async () => {
  const app = await openDictionary();
  expect(savedDictionary(app)).toEqual(defaultDictionarySettings);
  expect(app.accessibility('id:dictionary-automatic')?.checked).toBe('true');
  expect(app.shows('id:dictionary-structured')).toBe(false);
  expect(app.shows('text:日常英语')).toBe(true);
  expect(app.shows('text:编程英语')).toBe(true);
  const sample = 'id:dictionary-sample';
  expect(app.shows(sample + ' >> text:词形 branches')).toBe(true);
  expect(app.shows(sample + ' >> text:树枝，树干上分出的部分')).toBe(true);
  expect(app.layout(sample)!.x).toBeGreaterThan(
    app.layout('id:prompt-dictionary-daily')!.x,
  );
  expect(app.shows('id:prompt-dictionary-daily >> text:当前使用')).toBe(true);

  await app.press('label:查看日常英语');
  expect(app.value(system)).toContain('日常生活');
  expect(app.value(message)).toBe('{{input}}');
  expect(app.shows('id:dictionary-preview-model')).toBe(false);
  await app.press('id:dictionary-fields');
  await app.waitFor('text:exampleTranslation');
  for (const key of dictionarySchema.required) {
    expect(app.shows('text:' + key)).toBe(true);
  }
  await app.press('id:prompt-cancel');
  await app.press('label:使用编程英语');
  await app.waitUntil(
    () => savedDictionary(app).activeId === 'dictionary-programming',
  );
  await app.waitFor(sample + ' >> text:代码分支，独立于主线的开发版本');
  expect(app.shows(sample + ' >> text:约 B1')).toBe(false);
  expect(app.requests()).toHaveLength(0);

  const reopened = await openDictionary({ storage: app.storage() });
  expect(
    reopened.shows('id:prompt-dictionary-programming >> text:当前使用'),
  ).toBe(true);
});

test('窄窗口词典预览移到表单下方，展开字段后可以滚动查看示例', async () => {
  const app = await openDictionary();
  await app.press('label:查看编程英语');
  const preview = 'id:dictionary-preview';
  expect(
    app.shows(preview + ' >> text:测试完成后，我们合并了这两个分支。'),
  ).toBe(true);
  expect(app.layout(preview)!.x).toBeGreaterThan(app.layout(message)!.x);
  await app.setViewport(440, 350);
  await app.press('id:dictionary-fields');
  await app.waitFor('text:exampleTranslation');
  expect(app.layout(preview)!.y).toBeGreaterThan(app.layout(message)!.y);
  expect(app.layout(preview)!.width).toBe(app.layout(message)!.width);
  const y = app.layout(preview)!.y;
  await app.scroll('id:prompt-sheet-scroll', 600);
  expect(app.layout(preview)!.y).toBeLessThan(y);
  await app.keyboard.press('escape');
  await app.waitUntil(() => !app.shows(preview));
  expect(savedDictionary(app)).toEqual(defaultDictionarySettings);
});

test('用所选模型试查未保存的指令，修改草稿后清除结果并校验变量', async () => {
  const storage = providerStorageWithKeys(
    provider('unused', '其他服务商'),
    provider('ready', '测试服务商', { model: ['first', 'second'] }),
  );
  const entry = {
    term: 'port',
    phonetic: '',
    partOfSpeech: 'noun',
    definition: '网络端口',
    example: 'The server listens on port 80.',
    exampleTranslation: '服务器监听 80 端口。',
    etymology: '',
    synonyms: '',
    difficulty: '',
  };
  const content = JSON.stringify(entry);
  const app = await openDictionary({
    storage,
    network: {
      'POST https://example.com/v1/chat/completions': ({ body }) =>
        JSON.parse(body!).response_format
          ? {
              status: 400,
              body: { error: { message: '该模型不支持 JSON Schema。' } },
            }
          : {
              headers: { 'content-type': 'text/event-stream' },
              body:
                'data: ' +
                JSON.stringify({ choices: [{ delta: { content } }] }) +
                '\n\ndata: [DONE]\n\n',
            },
    },
  });
  await app.press(dictionaryAdd);
  await app.type(system, '优先解释网络术语，使用 {{targetLanguage}}。');
  await app.clear(message);
  await app.type(message, '解释 {{input}}');
  const run = 'id:dictionary-preview-run';
  const word = 'id:dictionary-preview-word';
  const result = 'id:dictionary-preview-result';
  expect(app.enabled(run)).toBe(false);
  await app.press('id:dictionary-preview-model');
  await app.press('text:测试服务商 · second');
  await app.clear(word);
  expect(app.enabled(run)).toBe(false);
  await app.type(word, 'port');
  expect(app.requests()).toHaveLength(0);
  await app.press(run);
  await app.waitFor(result + ' >> text:网络端口');
  expect(app.shows(result + ' >> text:服务器监听 80 端口。')).toBe(true);
  const body = JSON.parse(app.requests()[0].body!);
  expect(body.model).toBe('second');
  expect(body.messages[0].content).toContain(
    '优先解释网络术语，使用 English。',
  );
  expect(body.messages[1].content).toBe('解释 port');
  expect(body.response_format.json_schema.strict).toBe(true);
  const retry = JSON.parse(app.requests()[1].body!);
  expect(retry.model).toBe('second');
  expect(retry.messages).toEqual(body.messages);
  expect(retry.response_format).toBeUndefined();
  await app.clear(message);
  expect(app.shows(result)).toBe(false);
  await app.press(run);
  await app.waitFor(
    result + ' >> text:用户消息必须包含一次 {{input}} 原文变量。',
  );
  expect(app.requests()).toHaveLength(2);
  await app.press('id:prompt-cancel');
  expect(app.storage()).toEqual(storage);
});

test('停止试查、修改词语或关闭编辑器后清除未完成的词条', async () => {
  const storage = providerStorageWithKeys(provider('ready', '测试服务商'));
  const app = await openDictionary({
    storage,
    network: {
      'POST https://example.com/v1/chat/completions': ({ body }) => {
        const text = JSON.parse(body!).messages[1].content;
        const content = '{"definition":"' + text + ' 的释义",';
        return {
          headers: { 'content-type': 'text/event-stream' },
          body:
            'data: ' +
            JSON.stringify({ choices: [{ delta: { content } }] }) +
            '\n\n',
          open: true,
        };
      },
    },
  });
  const run = 'id:dictionary-preview-run';
  const word = 'id:dictionary-preview-word';
  const result = 'id:dictionary-preview-result';
  await app.press('label:查看日常英语');
  await app.press('id:dictionary-preview-model');
  await app.press('text:测试服务商 · demo-model');
  await app.press(run);
  await app.waitFor(result + ' >> text:branches 的释义');
  await app.press('label:停止试查');
  expect(app.shows(result)).toBe(false);
  await app.press(run);
  await app.waitFor(result + ' >> text:branches 的释义');
  await app.clear(word);
  expect(app.shows(result)).toBe(false);
  await app.type(word, 'leaf');
  await app.press(run);
  await app.waitFor(result + ' >> text:leaf 的释义');
  await app.press('id:prompt-cancel');
  await app.press('label:查看日常英语');
  expect(app.shows(result)).toBe(false);
  expect(app.value(word)).toBe('branches');
  expect(app.requests()).toHaveLength(3);
  expect(app.storage()).toEqual(storage);
});

test('复制词典模板后可直接编辑，删除当前模板恢复日常模板', async () => {
  const app = await openDictionary();
  const original = builtinDictionaryPrompts.find(
    ({ id }) => id === 'dictionary-programming',
  )!;
  await app.press('label:查看编程英语');
  expect(app.value(name)).toBe(original.name);
  expect(app.value(system)).toBe(original.systemPrompt);
  expect(app.enabled(name)).toBe(false);
  expect(app.shows(save)).toBe(false);
  await app.press('id:prompt-duplicate');
  expect(app.value(name)).toBe('编程英语 副本');
  expect(app.enabled(name)).toBe(true);
  await app.clear(system);
  await app.type(system, '优先解释前端框架中的用法。');
  await app.press(save);
  await app.waitFor('label:编辑编程英语 副本');
  const copied = savedDictionary(app).custom[0];
  expect(copied).toMatchObject({
    name: '编程英语 副本',
    systemPrompt: '优先解释前端框架中的用法。',
    prompt: '{{input}}',
  });
  expect(savedDictionary(app).activeId).toBe(dailyDictionaryPromptId);

  await app.press('label:使用编程英语 副本');
  await app.waitUntil(() => savedDictionary(app).activeId === copied.id);
  await app.press('label:编辑编程英语 副本');
  await app.press('id:prompt-delete');
  await app.press('id:prompt-confirm-delete');
  await app.waitUntil(() => savedDictionary(app).custom.length === 0);
  expect(savedDictionary(app).activeId).toBe(dailyDictionaryPromptId);
});

test('词典开关仅保存自动查词偏好', async () => {
  const app = await openDictionary();
  await app.press('id:dictionary-automatic');
  await app.waitUntil(() => savedDictionary(app).automatic === false);
  expect(savedDictionary(app)).toEqual({
    ...defaultDictionarySettings,
    automatic: false,
  });

  const reopened = await openDictionary({ storage: app.storage() });
  expect(reopened.accessibility('id:dictionary-automatic')?.checked).toBe(
    'false',
  );
  expect(reopened.shows('id:dictionary-structured')).toBe(false);
});

test('词典模板与翻译模板分开保存，沿用原文变量校验', async () => {
  const app = await openPrompts();
  await create(app, '技术文档');
  await app.press(dictionaryMode);
  await app.waitFor(dictionaryAdd);
  expect(app.shows('label:编辑技术文档')).toBe(false);

  await app.press(dictionaryAdd);
  await app.type(name, '我的词典');
  await app.clear(message);
  await app.type(message, '解释');
  await app.press(save);
  await app.waitFor('text:用户消息必须包含一次 {{input}} 原文变量。');
  expect(savedDictionary(app).custom).toEqual([]);
  await app.press('id:prompt-cancel');

  await app.press(dictionaryAdd);
  expect(app.value(name)).toBe('');
  await app.type(name, '短语词典');
  await app.type(system, '优先解释短语。');
  await app.press(save);
  await app.waitFor('label:编辑短语词典');
  expect(saved(app).custom).toHaveLength(1);
  expect(savedDictionary(app).custom).toHaveLength(1);
  expect(savedDictionary(app).custom[0].name).toBe('短语词典');

  await app.press('id:prompts-mode-translation');
  await app.waitFor(add);
  expect(app.shows('label:编辑短语词典')).toBe(false);
  expect(app.shows('label:编辑技术文档')).toBe(true);
});

test('工具专用服务商不进入词典试查模型候选', async () => {
  const storage = providerStorageWithKeys(
    provider('tool', '工具专用', {
      model: ['tool-model'],
      translationEnabled: false,
    }),
    provider('ready', '测试服务商', { model: ['first'] }),
  );
  const app = await openDictionary({ storage });
  await app.press(dictionaryAdd);
  await app.press('id:dictionary-preview-model');
  expect(app.shows('text:工具专用 · tool-model')).toBe(false);
  expect(app.shows('text:测试服务商 · first')).toBe(true);
  await app.press('text:测试服务商 · first');
  expect(
    app.shows('id:dictionary-preview-model >> text:测试服务商 · first'),
  ).toBe(true);
});
