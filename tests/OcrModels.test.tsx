import { expect, open, test } from 'nsh/test';

import { createModelLoader } from '../src/feature/ocr/models';

test('启动和快捷键共享基础模型，补充下载失败不阻塞识别且可重试', async () => {
  const calls: boolean[] = [];
  const loader = createModelLoader(async (extra) => {
    calls.push(extra);
    if (calls.length === 2) throw new Error('offline');
  });
  loader.start();
  loader.start();
  await Promise.all([loader.waitForBase(), loader.waitForBase()]);
  expect(loader.phase()).toBe('partial');
  expect(calls).toEqual([false, true]);
  loader.start();
  await loader.waitForBase();
  expect(loader.phase()).toBe('ready');
  loader.start();
  expect(calls).toEqual([false, true, true]);
});

test('首次启动断网后可以重新准备基础模型', async () => {
  let offline = true;
  const loader = createModelLoader(async () => {
    if (offline) throw new Error('offline');
  });
  loader.start();
  await loader.waitForBase().catch(() => {});
  expect(loader.phase()).toBe('failed');
  offline = false;
  await loader.waitForBase();
  await Promise.resolve();
  expect(loader.phase()).toBe('ready');
});

test('设置聚焦时补齐缓存，下载中重复聚焦不重启，缓存完整不显示进度', async () => {
  let requests = 0;
  const loader = createModelLoader(async (extra, report) => {
    requests++;
    if (requests === 3 && !extra) report(12);
  });
  loader.start();
  await loader.waitForBase();
  await Promise.resolve();
  expect(loader.progress()).toBe(null);
  loader.checkOnFocus();
  loader.checkOnFocus();
  await Promise.resolve();
  expect(loader.progress()).toBe(12);
  await loader.waitForBase();
  await Promise.resolve();
  expect(requests).toBe(4);
  expect(loader.progress()).toBe(null);
});

test('侧栏进度位于折叠按钮左侧，失败可重试，完成自动隐藏', async () => {
  const app = await open('./fixtures/OcrTask.tsx', {
    width: 960,
    height: 300,
    platform: 'windows',
  });
  expect(app.shows('id:sidebar-task')).toBe(false);
  await app.host.send('progress', 37);
  await app.waitFor('text:37%');
  const task = app.layout('id:sidebar-task')!;
  const toggle = app.layout('label:折叠侧栏')!;
  expect(task.width).toBeGreaterThan(100);
  expect(toggle.x).toBeGreaterThan(task.x + task.width);
  await app.press('label:折叠侧栏');
  expect(app.shows('id:sidebar-task')).toBe(false);
  await app.press('label:展开侧栏');
  await app.host.send('progress', -1);
  await app.waitFor('label:重试下载OCR 模型');
  await app.host.send('progress', 100);
  expect(app.shows('id:sidebar-task')).toBe(false);
});
