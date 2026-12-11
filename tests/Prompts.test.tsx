import { expect, open, test } from 'nsh/test';

import {
  builtinPrompts,
  promptJsonLimit,
} from '../src/feature/settings/prompts/config';
import { reopenSettings } from './fixtures/reopen-settings';
import { settingsDocument } from './fixtures/settings-config';

const category = 'id:settings-prompts';
const add = 'id:prompt-add';
const name = 'id:prompt-name';
const system = 'id:prompt-system';
const message = 'id:prompt-message';
const save = 'id:prompt-save';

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
