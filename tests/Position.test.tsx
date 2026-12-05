import { expect, open, test } from 'nsh/test';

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

test('浮标靠近边缘时留在末字符所在屏，缺少范围时在鼠标松开处翻转', () => {
  const size = { width: 32, height: 32 };
  expect(
    atSelection(
      { x: 1901, y: 60, width: 14, height: 20 },
      { x: 1922, y: 70 },
      size,
      [main, right],
    ),
  ).toEqual({ x: 1863, y: 54 });
  expect(atSelection(null, { x: 3190, y: 980 }, size, [main, right])).toEqual({
    x: 3152,
    y: 942,
  });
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
