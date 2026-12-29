import { expect, open, test } from 'nsh/test';

import { screenPoint } from '../src/feature/permissions/accessibility';
import { atPointer, atSelection } from '../src/windows/translate/position';
import { settingsDocument } from './fixtures/settings-config';

test('指针在下沿附近时按实际大小首次定位，隐藏恢复一致，可见时不跟随布局重置', async () => {
  const config = settingsDocument();
  config.settings.general.translatePosition = 'pointer';
  const at = { x: 640, y: 800 };
  const app = await open('./fixtures/Windows.tsx', {
    platform: 'macos',
    host: {},
    storage: { 'vadu.config': JSON.stringify(config) },
    modules: {
      'vadu-pointer': {
        'Pointer.position': at,
        'Pointer.accessibilityGranted': true,
      },
    },
  });
  const window = app.window('translate');
  await app.host.send('open-translate');
  await app.waitUntil(() => {
    const frame = window.state()?.bounds;
    return !!frame && frame.size.height < 280 && frame.origin.y === at.y;
  });
  expect(window.state()?.bounds.origin).toEqual(at);
  await app.host.send('move-translate', { x: 40, y: 30 });
  await app.paste('id:translation-source-input', {
    text: '拖动后输入\n第二行',
  });
  await app.host.send('open-translate');
  expect(window.state()?.bounds.origin).toEqual({ x: 40, y: 30 });
  await app.host.send('hide-translate');
  await app.host.send('open-translate');
  expect(window.state()?.bounds.origin).toEqual(at);
});

test('已有辅助功能权限但读不到坐标时，首次打开按实际大小居中', async () => {
  const config = settingsDocument();
  config.settings.general.translatePosition = 'pointer';
  const app = await open('./fixtures/Windows.tsx', {
    platform: 'macos',
    host: {},
    storage: { 'vadu.config': JSON.stringify(config) },
    modules: {
      'vadu-pointer': {
        'Pointer.position': null,
        'Pointer.accessibilityGranted': true,
      },
    },
  });
  await app.host.send('open-translate');
  const window = app.window('translate');
  await app.waitUntil(() => {
    const frame = window.state()?.bounds;
    return (
      !!frame &&
      frame.size.height < 320 &&
      frame.origin.y === (1080 - frame.size.height) / 2
    );
  });
  expect(window.state()?.bounds.origin.x).toBe(720);
  expect(app.shows('id:translation-pointer-permission')).toBe(false);
});

const main = {
  bounds: {
    origin: { x: 0, y: 0 },
    size: { width: 1920, height: 1080 },
  },
  visibleBounds: {
    origin: { x: 0, y: 25 },
    size: { width: 1920, height: 1015 },
  },
};

const right = {
  bounds: {
    origin: { x: 1920, y: 0 },
    size: { width: 1280, height: 1024 },
  },
  visibleBounds: {
    origin: { x: 1920, y: 0 },
    size: { width: 1280, height: 984 },
  },
};

test('浮标贴近松手位置，靠近屏幕右下边缘时向左上翻转', () => {
  const size = { width: 28, height: 28 };
  expect(atSelection({ x: 1922, y: 70 }, size, [main, right])).toEqual({
    x: 1930,
    y: 78,
  });
  expect(atSelection({ x: 3190, y: 980 }, size, [main, right])).toEqual({
    x: 3154,
    y: 944,
  });
});

test('Windows 按所在屏的缩放与原点映射像素，显示器断开后放弃定位', () => {
  const point = { x: 300, y: 150, displayId: 'left' };
  const screens = [
    { ...main, id: 'main', scaleFactor: 1.25 },
    {
      id: 'left',
      scaleFactor: 1.5,
      bounds: { ...right.bounds, origin: { x: -1280, y: -120 } },
    },
  ];
  expect(screenPoint(point, screens)).toEqual({ x: -1080, y: -20 });
  expect(screenPoint(point, [screens[0]])).toBeNull();
});

test('Windows 鼠标模式按指针定位，无坐标时居中且不提示辅助功能权限', async () => {
  const config = settingsDocument();
  config.settings.general.translatePosition = 'pointer';
  for (const pointer of [{ x: 600, y: 370 }, null]) {
    const app = await open('./fixtures/Windows.tsx', {
      platform: 'windows',
      host: {},
      storage: { 'vadu.config': JSON.stringify(config) },
      modules: {
        'vadu-pointer': {
          'Pointer.position': pointer,
          'Pointer.accessibilityGranted': false,
          'Selection.shortcutText': null,
        },
      },
    });
    await app.host.send('open-translate');
    const window = app.window('translate');
    await app.waitUntil(
      () => window.state()?.bounds.origin.x === (pointer?.x ?? 720),
    );
    if (pointer) expect(window.state()?.bounds.origin).toEqual(pointer);
    expect(app.shows('id:translation-pointer-permission')).toBe(false);
  }
});

test('鼠标位置靠近边缘时收进所在屏幕，跨屏时跟随指针', () => {
  expect(
    atPointer({ x: 1900, y: 1000 }, { width: 480, height: 320 }, [main]),
  ).toEqual({
    x: 1440,
    y: 720,
  });
  expect(
    atPointer({ x: 2000, y: 100 }, { width: 480, height: 320 }, [main, right]),
  ).toEqual({
    x: 2000,
    y: 100,
  });
  expect(
    atPointer({ x: -100, y: -100 }, { width: 480, height: 320 }, [main]),
  ).toEqual({
    x: 0,
    y: 25,
  });
  expect(atPointer({ x: 10, y: 10 }, { width: 480, height: 320 }, [])).toEqual({
    x: 10,
    y: 10,
  });
});
