import { expect, open, test } from 'nsh/test';

import { contrastRatio } from '../lib/ui/relative-color';
import {
  iconSpec,
  KUBAI_SPECS,
  type KubaiIconName,
} from '../src/components/KubaiIcon/constants';
import {
  iconColors,
  kubaiIconSource,
  motionPaths,
  toolbarPaths,
} from '../src/components/KubaiIcon/glyph';
import {
  createKubaiMotion,
  staticKubaiLayers,
} from '../src/components/KubaiIcon/motion';

test('收件箱固定在终帧时直接显示信件和横线，初始帧保持隐藏', () => {
  const hidden = motionPaths('inbox').filter((path) => path.hidden);
  expect(hidden.map((path) => path.layer)).toEqual(['a0', 'a1']);
  const end = staticKubaiLayers('inbox', 'end');
  for (const { layer } of hidden) {
    expect(end[layer]?.opacity).toBe(1);
    expect(end[layer]?.y).toBe(0);
  }
  expect(staticKubaiLayers('inbox', 'rest')).toEqual({});
});

test('Kubai 自定义双色填充保留蒙版和图标尺寸', () => {
  const svg = decodeURIComponent(
    kubaiIconSource(
      { name: 'copy', size: 24, primary: '#123456', secondary: '#abcdef' },
      false,
    ),
  );
  expect(svg.includes('width="24" height="24" viewBox="0 0 16 16"')).toBe(true);
  expect(svg.includes('fill="#123456"')).toBe(true);
  expect(svg.includes('fill="#abcdef"')).toBe(true);
  expect(svg.includes('fill="#000"')).toBe(true);
  expect(svg.includes('mask="url(#ki-g1)"')).toBe(true);
  expect(/__K__|currentColor|var\(/.test(svg)).toBe(false);
});

test('Kubai 次色描边随深浅模式和底色变化', () => {
  const props = {
    name: 'history' as const,
    primary: '#ffffff',
    background: '#000000',
  };
  const light = decodeURIComponent(kubaiIconSource(props, false));
  const dark = decodeURIComponent(kubaiIconSource(props, true));
  expect(light.includes('stroke="#5c5c5c"')).toBe(true);
  expect(dark.includes('stroke="#6b6b6b"')).toBe(true);
  expect(
    decodeURIComponent(
      kubaiIconSource({ ...props, background: '#ffffff' }, true),
    ).includes('stroke="#ffffff"'),
  ).toBe(true);
});

test('关键操作轮廓在浅深卡片上保持至少三比一的对比度', () => {
  for (const name of ['rotate-cw', 'rotate-ccw', 'sync', 'settings'] as const) {
    for (const dark of [false, true]) {
      const background = dark ? '#33353b' : '#f3f4f7';
      const primary = dark ? '#ffbe66' : '#994500';
      const palette = iconColors({ name, background, primary }, dark);
      expect(contrastRatio(palette.secondary, background) >= 3).toBe(true);
    }
  }
});

test('Kubai 徽标使用主色作为 CSS 变量的回退色', () => {
  const svg = decodeURIComponent(
    kubaiIconSource(
      { name: 'eye-off', primary: '#123456', secondary: '#abcdef' },
      false,
    ),
  );
  expect(svg.includes('stroke="#123456"')).toBe(true);
  expect(svg.includes('var(')).toBe(false);
});

test('图钉只绘制针尖和钉头，悬停回弹后移出复位', () => {
  expect(
    toolbarPaths(KUBAI_SPECS.pin.data.markup).map((path) => path.layer),
  ).toEqual(['0', '1']);
  const poses: number[][] = [];
  const motion = createKubaiMotion('pin', ({ x, y }) =>
    poses.push([Math.round(x * 10), Math.round(y * 10)]),
  );
  motion.hover(true, true);
  motion.hover(false, true);
  motion.destroy();
  expect(poses).toEqual([
    [-6, 6],
    [0, 0],
  ]);
});

test('外观保留半圆裁剪，备份和重新生成箭头按长圆弧绘制，提示词从文字左端缩放', () => {
  expect(motionPaths('appearance')[1]?.clip).toBe('M8 0L17 0L17 16L8 16Z');
  for (const name of ['rotate-ccw', 'rotate-cw'] as const) {
    const length = motionPaths(name)[0]!.length;
    expect(length > 30 && length < 36).toBe(true);
  }
  const origins: number[] = [];
  const motion = createKubaiMotion('file-text', (pose, layer) => {
    if (layer === '1') origins.push(pose.originX);
  });
  motion.hover(true, true);
  motion.destroy();
  expect(origins).toEqual([5]);
});

test('OCR 扫描线使用独立的动画图层和遮罩，静止时隐藏', () => {
  const paths = motionPaths('scan-text');
  expect(paths.map((path) => path.layer)).toEqual(['0', '1', '2', '3', 'a0']);
  expect(paths[4]!.hidden).toBe(true);
  expect(paths[4]!.gap).toBe(1.846);
});

test('圆形加号的竖线和横线等长', () => {
  expect(
    motionPaths('circle-plus')
      .slice(1)
      .map((path) => path.length),
  ).toEqual([6, 6]);
});

test('心电线描边长度包含首尾两段水平线', () => {
  const pulse = motionPaths('heart-pulse')[1]!;
  const expected =
    1.75 +
    Math.hypot(1.25, 2.5) +
    Math.hypot(2, 4.5) +
    Math.hypot(1.25, 2) +
    2.25;
  expect(Math.abs(pulse.length - expected) < 0.001).toBe(true);
});

test('齿轮外圈按 Kubai 定义旋转半圈', () => {
  const angles: number[] = [];
  const motion = createKubaiMotion('settings', (pose) =>
    angles.push(pose.radians),
  );
  motion.hover(true, true);
  motion.destroy();
  expect(angles).toEqual([Math.PI]);
});

test('更新箭头悬停时上跳，移出打断后复位，再进入可完整回弹', async () => {
  const app = await open('./fixtures/KubaiMotion.tsx', {
    platform: 'macos',
    clock: {},
  });
  await app.clock!.pause();
  const y = () => Number(app.texts()[0]);
  await app.hover('id:outside');
  await app.hover('id:arrow');
  await app.clock!.runFor(280);
  expect(y() < 7.2).toBe(true);
  await app.hover('id:outside');
  await app.clock!.runFor(400);
  expect(y()).toBe(8);
  await app.hover('id:arrow');
  await app.clock!.runFor(280);
  expect(y() < 7.2).toBe(true);
  await app.clock!.runFor(360);
  expect(y()).toBe(8);
});

test('分析原句图标的圆环只在交互时出现', () => {
  const paths = motionPaths('invoice');
  expect(paths.filter((path) => path.hidden).map((path) => path.layer)).toEqual(
    ['a0'],
  );
});

test('双语卡片分别带动文字向两侧移动，调色保留白色文字', () => {
  const end = staticKubaiLayers('vadu', 'end');
  expect(end[0]).toEqual(end[1]);
  expect(end[2]).toEqual(end[3]);
  expect(end[0]!.x < 0 && end[0]!.y < 0).toBe(true);
  expect(end[2]!.x > 0 && end[2]!.y > 0).toBe(true);
  const paths = motionPaths('vadu');
  expect(paths[1]!.whiteStroke).toBe(true);
  expect(paths[2]!.secondary).toBe(true);
  const svg = decodeURIComponent(
    kubaiIconSource(
      { name: 'vadu', primary: '#123456', secondary: '#abcdef' },
      false,
    ),
  );
  expect(svg.includes('fill="#abcdef"')).toBe(true);
  expect(svg.includes('stroke="#123456"')).toBe(true);
  expect(svg.includes('stroke="#fff"')).toBe(true);
});

test('登记名称、双色与线性资源以及运动层保持一致', () => {
  for (const name of Object.keys(KUBAI_SPECS) as KubaiIconName[]) {
    const spec = iconSpec(name);
    expect(spec.data.name).toBe(name);
    const line = ['plus', 'arrow-right', 'check'].includes(name);
    expect(spec.data.style).toBe(line ? 'line' : 'duotone');
    const svg = decodeURIComponent(
      kubaiIconSource(
        { name, primary: '#123456', secondary: '#abcdef' },
        false,
      ),
    );
    if (name === 'book-text') {
      // 词典图标使用完整 SVG，保留封面的蒙版和书脊的裁剪区域。
      expect(motionPaths(name)).toEqual([]);
      expect(svg.includes('mask="url(#ki-x0)"')).toBe(true);
      expect(svg.includes('clip-path="url(#ki-c1)"')).toBe(true);
      expect(svg.includes('fill="#abcdef"')).toBe(true);
    } else {
      expect(motionPaths(name).length > 0).toBe(true);
    }
    const side = spec.data.style === 'line' ? 24 : 16;
    expect(svg.includes(`viewBox="0 0 ${side} ${side}"`)).toBe(true);
    expect(/__K__|var\(|currentColor/.test(svg)).toBe(false);
    expect(svg.includes('#123456')).toBe(true);
  }
});

test('持续悬停切换图标时，复制双层错开、勾叉逐笔绘制、播放和停止缩放、侧栏和箭头滑动', async () => {
  const app = await open('./fixtures/KubaiMotion.tsx', {
    platform: 'macos',
    clock: {},
  });
  await app.clock!.pause();
  const frame = () =>
    JSON.parse(app.texts().find((text) => text.startsWith('{'))!);
  const next = async (ms: number) => {
    await app.press('id:cycle');
    await app.clock!.runFor(ms);
    return frame();
  };
  await app.hover('id:outside');
  await app.hover('id:cycle');
  await app.clock!.runFor(300);
  expect(frame()[0].x > 0 && frame()[1].x < 0).toBe(true);
  expect(toolbarPaths(KUBAI_SPECS.copy.data.markup)[1]!.gap).toBe(2);
  const check = await next(288);
  expect(Object.keys(check)).toEqual(['1']);
  expect(check[1].progress < 0.1).toBe(true);
  const cross = await next(350);
  expect(cross[1].progress > 0.3 && cross[2].progress === 0).toBe(true);
  await app.clock!.runFor(380);
  expect(frame()[2].progress).toBe(1);
  const play = await next(220);
  expect(play.all.scaleX < 1 && play[1].x > 0).toBe(true);
  const stop = await next(220);
  expect(Object.keys(stop)).toEqual(['all']);
  expect(stop.all.scaleY < 1).toBe(true);
  expect(motionPaths('sidebar').map((path) => path.layer)).toEqual(['0', '1']);
  const sidebar = await next(160);
  expect(sidebar[1].x < 0).toBe(true);
  await app.hover('id:outside');
  await app.clock!.runFor(400);
  expect(frame()[1].x).toBe(0);
  await app.hover('id:cycle');
  const arrow = await next(120);
  expect(arrow.all.x > 0).toBe(true);
  await app.clock!.runFor(1000);
  expect(frame().all.x).toBe(0);
});

test('悬停新建按钮时线性加号绕中心旋转并复位', async () => {
  const app = await open('./fixtures/KubaiMotion.tsx', {
    platform: 'macos',
    clock: {},
  });
  await app.clock!.pause();
  const frame = () => JSON.parse(app.texts().at(-1)!);
  await app.hover('id:outside');
  await app.hover('id:add');
  await app.clock!.runFor(100);
  const plus = motionPaths('plus')[0]!;
  expect(plus.stroke).toBe(1.75);
  const rotation = frame()[plus.layer];
  expect(rotation.originX).toBe(12);
  expect(rotation.radians > 0 && rotation.radians < Math.PI / 2).toBe(true);
  await app.clock!.runFor(900);
  expect(frame()[plus.layer].radians).toBe(0);
});

test('开启减少动态效果时，悬停和切换图标均保持静止', async () => {
  const app = await open('./fixtures/KubaiMotion.tsx', {
    platform: 'macos',
    reducedMotion: true,
    clock: {},
  });
  await app.clock!.pause();
  await app.hover('id:cycle');
  await app.clock!.runFor(240);
  expect(app.texts().find((text) => text.startsWith('{'))).toBe('{}');
  await app.press('id:cycle');
  await app.clock!.runFor(240);
  expect(app.texts().find((text) => text.startsWith('{'))).toBe('{}');
  await app.hover('id:add');
  await app.clock!.runFor(100);
  expect(app.texts().at(-1)).toBe('{}');
});

test('减少动态效果时键盘聚焦立即展开，切换焦点后收起', async () => {
  const app = await open('./fixtures/KubaiMotion.tsx', {
    platform: 'macos',
    reducedMotion: true,
  });
  await app.hover('id:outside');
  const width = () => app.layout('id:reveal')!.width;
  const closed = width();
  await app.keyboard.press('tab');
  expect(width()).toBeGreaterThan(closed);
  await app.keyboard.press('tab');
  expect(width()).toBe(closed);
});
