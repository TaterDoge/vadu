import { expect, open, test } from 'nsh/test';

import { providerStorageWithKeys } from './fixtures/provider-config';
import { settingsDocument } from './fixtures/settings-config';

const category = 'id:settings-providers';
const ocrTab = 'label:识别';
const preserveLayoutSwitch = 'id:ocr-preserve-layout';

function ocrOf(app: Awaited<ReturnType<typeof open>>) {
  return JSON.parse(app.storage()['vadu.config']).settings.ocr;
}

async function openOcr(options: Parameters<typeof open>[1] = {}) {
  const app = await open('../App.tsx', {
    platform: 'macos',
    width: 960,
    height: 620,
    ...options,
  });
  await app.reopen();
  await app.press(category);
  await app.press(ocrTab);
  return app;
}

function documentWithOcr(ocr: unknown) {
  const document = settingsDocument();
  (document.settings as { ocr?: unknown }).ocr = ocr;
  return document;
}

test('Spatial 布局默认开启，关闭后保存为纯文本配置', async () => {
  const app = await openOcr();
  expect(ocrOf(app)).toEqual({ preserveLayout: true });
  expect(app.texts().join(' ')).toContain('Spatial 格式');

  await app.press(preserveLayoutSwitch);
  await app.waitUntil(() => ocrOf(app).preserveLayout === false);
  expect(ocrOf(app)).toEqual({ preserveLayout: false });
  expect(JSON.parse(app.storage()['vadu.config']).settings.shortcuts).toEqual(
    settingsDocument().settings.shortcuts,
  );

  const reopened = await openOcr({ storage: app.storage() });
  expect(ocrOf(reopened)).toEqual({ preserveLayout: false });
});

for (const [name, ocr] of [
  ['缺少布局字段', {}],
  ['布局值类型错误', { preserveLayout: 'yes' }],
  ['包含未知字段', { preserveLayout: true, extra: true }],
] as const) {
  test(`OCR 设置${name}时按默认配置初始化`, async () => {
    const app = await openOcr({
      storage: { 'vadu.config': JSON.stringify(documentWithOcr(ocr)) },
    });
    expect(ocrOf(app)).toEqual({ preserveLayout: true });
    expect(JSON.parse(app.storage()['vadu.config'])).toEqual(
      settingsDocument(),
    );
  });
}

test('OCR 设置不呈现权限状态或授权操作', async () => {
  const app = await openOcr();
  expect(app.shows('id:ocr-settings')).toBe(true);
  expect(app.shows('id:request-screen-recording')).toBe(false);
  expect(app.shows('id:open-screen-recording-settings')).toBe(false);
  expect(app.shows('id:recheck-screen-recording')).toBe(false);
});

test('保存失败时显示安全文案且不改动原配置', async () => {
  const storage = { 'vadu.config': JSON.stringify(settingsDocument()) };
  const app = await openOcr({
    storage,
    modules: {
      nsh: {
        'Storage.setItem': () => {
          throw new Error('private storage failure');
        },
      },
    },
  });
  await app.press(preserveLayoutSwitch);
  await app.waitFor('text:无法读取识别配置，请稍后重试。');
  expect(app.texts().join(' ')).not.toContain('private');
  expect(app.storage()).toEqual(storage);
});
