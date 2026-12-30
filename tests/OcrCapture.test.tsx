import { expect, open, test } from 'nsh/test';
import type { ScreenRegion } from 'vadu-ocr';

async function openCapture({ fail = false } = {}) {
  const captures: ScreenRegion[] = [];
  let freezeId = 0;
  const app = await open('./fixtures/OcrCapture.tsx', {
    width: 960,
    height: 620,
    platform: 'macos',
    host: {},
    modules: {
      'vadu-ocr': {
        'ScreenCapture.freeze': () => ({
          id: `freeze-${++freezeId}`,
          displays: [],
        }),
        'Ocr.recognize': (_cache: string, id: string, region: ScreenRegion) => {
          expect(id).toBe('freeze-' + freezeId);
          captures.push(region);
          if (fail) throw new Error('capture failed');
          return JSON.stringify({
            width: Math.round(region.width * 2),
            height: Math.round(region.height * 2),
          });
        },
        'ScreenCapture.releaseFrozen': () => true,
      },
    },
  });
  return { app, captures };
}

async function startCapture(
  app: Awaited<ReturnType<typeof openCapture>>['app'],
) {
  await app.press('id:ocr-start');
  await app.waitFor('id:ocr-overlay');
}

type App = Awaited<ReturnType<typeof openCapture>>['app'];

async function readResult(app: App) {
  await app.waitUntil(() =>
    app.texts().some((text) => text.startsWith('OCR 结果 ')),
  );
  const line = app.texts().find((text) => text.startsWith('OCR 结果 '))!;
  return JSON.parse(line.slice('OCR 结果 '.length));
}

const otherWindows = ['translate', 'selection-icon'];
const visibleWindows = ['main', ...otherWindows];

async function openCaptureWindows(app: App) {
  await app.host.send('open-capture-windows');
  await app.waitUntil(() =>
    visibleWindows.every((id) => app.window(id).state()?.visible === true),
  );
  expect(app.window('hidden').state()?.visible).toBe(false);
}

test('框选和取图前隐藏所有窗口，取图后设置保持隐藏', async () => {
  const { app, captures } = await openCapture();
  await openCaptureWindows(app);
  await startCapture(app);
  for (const id of visibleWindows) {
    expect(app.window(id).state()?.visible).toBe(false);
  }
  await app.drag('id:ocr-overlay', { x: 120, y: 80 });
  expect(await readResult(app)).toMatchObject({ width: 240 });
  expect(captures).toHaveLength(1);
  expect(app.texts()).toContain('取图时可见窗口 []');
  expect(app.window('main').state()?.visible).toBe(false);
  for (const id of otherWindows) {
    expect(app.window(id).state()?.visible).toBe(true);
  }
  expect(app.window('hidden').state()?.visible).toBe(false);
  await app.host.send('reopen-settings');
  expect(app.window('main').state()?.visible).toBe(true);
});

test('框选期间重开的窗口保持可见，裁切仍用冻结帧', async () => {
  const { app } = await openCapture();
  await openCaptureWindows(app);
  await startCapture(app);
  await app.host.send('reopen-translate');
  await app.host.send('reopen-settings');
  await app.waitUntil(() =>
    ['main', 'translate'].every((id) => app.window(id).state()?.visible),
  );
  await app.drag('id:ocr-overlay', { x: 120, y: 80 });
  expect(await readResult(app)).toMatchObject({ width: 240 });
  const line = app.texts().find((text) => text.startsWith('取图时可见窗口 '))!;
  const visible = JSON.parse(line.slice('取图时可见窗口 '.length)) as string[];
  expect(visible).toContain('translate');
  expect(visible).toContain('main');
  expect(app.window('main').state()?.visible).toBe(true);
  expect(app.window('translate').state()?.visible).toBe(true);
});

test('松开鼠标先开窗，裁切完成前窗口已可见', async () => {
  const { app } = await openCapture();
  await app.host.send('hold-crop');
  await app.press('id:ocr-start-early');
  await app.waitFor('id:ocr-overlay');
  await app.drag('id:ocr-overlay', { x: 120, y: 80 });
  await app.waitUntil(() => app.window('translate').state()?.visible === true);
  expect(app.texts().some((text) => text.startsWith('OCR 结果 '))).toBe(false);
  await app.host.send('release-crop');
  expect(await readResult(app)).toEqual({ width: 240, height: 160 });
});

test('截图失败后设置也保持隐藏', async () => {
  const { app } = await openCapture({ fail: true });
  await openCaptureWindows(app);
  await startCapture(app);
  await app.drag('id:ocr-overlay', { x: 120, y: 80 });
  expect(await readResult(app)).toEqual({ error: 'ERR_NSH_HOST_ERROR' });
  expect(app.texts()).toContain('冻结次数 1 释放次数 1');
  expect(app.window('main').state()?.visible).toBe(false);
  for (const id of otherWindows) {
    expect(app.window(id).state()?.visible).toBe(true);
  }
  expect(app.window('hidden').state()?.visible).toBe(false);
});

test('预览仍在编码时即可完成拖选，迟到的预览不会重开窗口', async () => {
  const { app, captures } = await openCapture();
  await app.host.send('hold-preview');
  await startCapture(app);
  expect(app.count('id:ocr-snapshot')).toBe(0);
  await app.drag('id:ocr-overlay', { x: 120, y: 80 });
  expect(await readResult(app)).toEqual({ width: 240, height: 160 });
  await app.host.send('release-preview');
  expect(app.count('id:ocr-overlay')).toBe(0);
  expect(captures).toHaveLength(1);
});

test('拖选后关闭非激活框选层，从冻结帧裁切选区', async () => {
  const { app, captures } = await openCapture();
  await startCapture(app);
  expect(app.count('id:ocr-overlay')).toBeGreaterThan(0);
  await app.waitFor('id:ocr-snapshot');
  await app.drag('id:ocr-overlay', { x: 120, y: 80 });
  expect(await readResult(app)).toEqual({ width: 240, height: 160 });
  expect(captures).toHaveLength(1);
  expect(captures[0]?.width).toBe(120);
  expect(captures[0]?.height).toBe(80);
  expect(app.count('id:ocr-overlay')).toBe(0);
  expect(app.texts()).toContain('冻结次数 1 释放次数 0');
});

test('右键取消不截图并释放冻结帧', async () => {
  const { app, captures } = await openCapture();
  await startCapture(app);
  await app.rightClick('id:ocr-overlay');
  expect(await readResult(app)).toBeNull();
  expect(captures).toEqual([]);
  expect(app.count('id:ocr-overlay')).toBe(0);
  expect(app.texts()).toContain('冻结次数 1 释放次数 1');
});

test('Esc 取消不截图、清理框选层且设置保持隐藏', async () => {
  const { app, captures } = await openCapture();
  await openCaptureWindows(app);
  await startCapture(app);
  await app.keyboard.press('escape');
  expect(await readResult(app)).toBeNull();
  expect(captures).toEqual([]);
  expect(app.count('id:ocr-overlay')).toBe(0);
  expect(app.window('main').state()?.visible).toBe(false);
  for (const id of otherWindows) {
    expect(app.window(id).state()?.visible).toBe(true);
  }
  expect(app.window('hidden').state()?.visible).toBe(false);
});

test('零面积选区视为取消，不截图', async () => {
  const { app, captures } = await openCapture();
  await startCapture(app);
  await app.press('id:ocr-overlay');
  expect(await readResult(app)).toBeNull();
  expect(captures).toEqual([]);
});

test('忙碌时重复触发被忽略', async () => {
  const { app, captures } = await openCapture();
  await startCapture(app);
  await app.host.send('duplicate-capture');
  await app.host.send('cancel-capture');
  expect(await readResult(app)).toBeNull();
  await app.waitFor('text:重复触发已忽略');
  expect(captures).toEqual([]);
});

test('跨屏选区按交集裁剪并保留点坐标', async () => {
  const { app } = await openCapture();
  await app.press('id:ocr-geometry');
  expect(await readResult(app)).toEqual({
    selected: { x: 20, y: 20, width: 100, height: 60 },
    intersection: { x: 20, y: 20, width: 80, height: 60 },
  });
});

test('选区层不激活或抢焦点，且显式接收鼠标', async () => {
  const { app } = await openCapture();
  await app.press('id:ocr-window-options');
  expect(await readResult(app)).toEqual({
    kind: 'overlay',
    activate: false,
    focusable: false,
    pointerEvents: 'auto',
  });
});

test('屏幕布局不匹配时报告错误并释放冻结帧，恢复其他窗口', async () => {
  const { app, captures } = await openCapture();
  await openCaptureWindows(app);
  await app.host.send('mismatch');
  await app.press('id:ocr-start');
  expect(await readResult(app)).toEqual({
    error: 'ERR_VADU_OCR_DISPLAY_MISMATCH',
  });
  expect(app.texts()).toContain('冻结次数 1 释放次数 1');
  expect(app.shows('id:ocr-overlay')).toBe(false);
  expect(captures).toHaveLength(0);
  for (const id of otherWindows)
    expect(app.window(id).state()?.visible).toBe(true);
});
