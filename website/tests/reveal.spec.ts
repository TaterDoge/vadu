import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import type { SwarmController } from '../packages/swarm-reveal/src';
declare global {
  interface Window {
    swarm: SwarmController;
  }
}

test('高窗口首次打开首页，无需滚动即可显示输入方式', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('./#/');
  const inputs = page.locator('[data-section=inputs]');
  await expect(inputs.locator('h2')).toBeInViewport();
  await expect(
    inputs.locator('[data-rv-pending],[data-rv-active]'),
  ).toHaveCount(0, { timeout: 9000 });
  await expect(inputs.locator('h2')).toHaveCSS('opacity', '1');
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('常见问题只绘制可见的问题，跳过收起的答案和链接', async ({ page }) => {
  await page.goto('./');
  const faq = page.locator('[data-section=faq]');
  await faq.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect(faq.locator('.rv-layer')).toHaveCount(1);
  const targets = faq.locator(
    'details :is([data-rv-pending],[data-rv-active])',
  );
  await expect(targets.first()).toHaveJSProperty('tagName', 'SUMMARY');
  await expect(targets.and(faq.locator('p, a'))).toHaveCount(0);
  await faq.locator('summary').last().click();
  await expect(faq.locator('details[open] p')).toHaveCSS('opacity', '1');
  await expect(faq.locator('details[open] a')).toBeVisible();
});

test('首屏逐层绘制，后续区块滚动时只绘制一次', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./');
  const hero = page.locator('[data-section=hero]');
  const inputs = page.locator('[data-section=inputs]');
  await expect(hero.locator('.rv-hand')).toHaveCount(7);
  await page.waitForSelector('[data-section=hero] .rv-edge:visible', {
    timeout: 4000,
  });
  await expect(hero.locator('[data-tool=text]').first()).toBeVisible();
  await expect(inputs.locator('h2')).toHaveCSS('opacity', '0');
  await expect(hero.locator('.rv-layer')).toHaveCount(0, { timeout: 9000 });
  await expect(hero.locator('[data-rv-pending],[data-rv-active]')).toHaveCount(
    0,
  );
  await inputs.evaluate((el) => el.scrollIntoView());
  await expect(inputs.locator('.rv-layer')).toHaveCount(1);
  await page.waitForFunction(
    () => !!document.querySelector('[data-section=inputs] [data-tool=pen]'),
    undefined,
    { timeout: 3000 },
  );
  // 顶部分隔线的钢笔应完整可见，笔尖与正在延伸的线头重合。
  await expect
    .poll(() =>
      inputs.evaluate((section) => {
        const pen = section
          .querySelector('.rv-hand[data-tool=pen] svg')
          ?.getBoundingClientRect();
        const line = section
          .querySelector('.rv-frame[data-line]:not([hidden])')
          ?.getBoundingClientRect();
        return (
          !!pen &&
          !!line &&
          pen.width >= 26 &&
          line.width > 50 &&
          pen.top >= section.getBoundingClientRect().top - 1 &&
          Math.abs(pen.left + pen.width * 0.05 - line.right) < 1 &&
          Math.abs(pen.top + pen.height * 0.05 - line.bottom) < 1
        );
      }),
    )
    .toBe(true);
  await expect(
    inputs.locator('.rv-layer,.rv-hand,.rv-guide,.rv-frame'),
  ).toHaveCount(0);
  await page.evaluate(() => scrollTo(0, 0));
  await inputs.evaluate((el) => el.scrollIntoView());
  await expect(inputs.locator('.rv-layer')).toHaveCount(0);
  await page.getByText('截图识字', { exact: true }).click();
  await expect(page.getByText('Beyond the mountains')).toBeVisible();
  await page.getByText('翻译需要自己提供 API Key 吗？').click();
  await expect(page.locator('details[open] p')).toHaveCSS('opacity', '1');
  await page.locator('header').getByText('更新日志').click();
  await expect(page.locator('h1')).toHaveText('更新日志');
  await expect(
    page.locator('.rv-orbit,.rv-layer,[data-rv-pending]'),
  ).toHaveCount(0);
  await page.locator('header').getByRole('link', { name: 'Vadu' }).click();
  await expect(hero).toBeVisible();
  await expect(hero.locator('h1 span').first()).toHaveCSS('opacity', '1');
  await expect(
    inputs.locator('.rv-layer,[data-rv-pending],[data-rv-active]'),
  ).toHaveCount(0);
  await expect(inputs.locator('h2')).toHaveCSS('opacity', '1');
  await expect(page.locator('.rv-orbit')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('开场时进入文档再后退不重播，刷新后重新播放', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.rv-orbit')).toBeVisible();
  await page.locator('header nav').getByText('使用文档').click();
  await expect(page.locator('.landing')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('.landing')).toBeVisible();
  await expect(
    page.locator(
      '.rv-orbit,[data-intro] .rv-layer,[data-intro] [data-rv-pending]',
    ),
  ).toHaveCount(0);
  const features = page.locator('[data-section=features]');
  await expect(features.locator('h2')).toHaveCSS('opacity', '0');
  await features.evaluate((el) => el.scrollIntoView());
  await expect(features.locator('.rv-layer')).toHaveCount(1);
  await page.locator('header nav').getByText('更新日志').click();
  await expect(page.locator('h1')).toHaveText('更新日志');
  await page.locator('header').getByRole('link', { name: 'Vadu' }).click();
  await expect(features.locator('h2')).toHaveCSS('opacity', '1');
  await expect(features.locator('.rv-layer,[data-rv-pending]')).toHaveCount(0);
  const footer = page.locator('footer');
  await expect(footer.locator('[data-rv-pending]').first()).toBeAttached();
  await footer.evaluate((el) => el.scrollIntoView());
  await expect(footer.locator('.rv-layer')).toHaveCount(1);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.reload();
  await expect(page.locator('.rv-orbit')).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(
    page.locator('.rv-orbit,.rv-layer,[data-rv-pending]'),
  ).toHaveCount(0);
});

test('首页光束覆盖整个视口，滚动后保持位置并响应减少动态效果设置', async ({
  page,
}) => {
  await page.goto('./');
  const rays = page.locator('.landing > [aria-hidden=true]');
  const viewport = { x: 0, y: 0, ...page.viewportSize() };
  expect(await rays.boundingBox()).toEqual(viewport);
  await page.locator('footer').scrollIntoViewIfNeeded();
  expect(await rays.boundingBox()).toEqual(viewport);
  await expect(rays).toHaveCSS('pointer-events', 'none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(rays).toBeHidden();
});

test('设置截图加载期间和切换后，首屏布局保持稳定', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 1000 });
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/appearance.webp', async (route) => {
    await blocked;
    await route.continue();
  });
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  const frame = page.locator('.showcase');
  const before = await frame.boundingBox();
  await page.getByText('设置窗口').click();
  const loading = await frame.boundingBox();
  release();
  expect(loading).toEqual(before);
  await page
    .locator('.shot-stage .appearance')
    .evaluate((el) => (el as HTMLImageElement).decode());
  expect(await frame.boundingBox()).toEqual(before);
  await page.getByText('翻译浮窗').click();
  expect(await frame.boundingBox()).toEqual(before);
});

test('切换原生窗口截图，功能一览仅展示内容', async ({ page }) => {
  await page.goto('./');
  const shot = page.locator('.shot-stage img:not([hidden])');
  await expect(shot).toHaveAttribute('src', './screens/translate.webp');
  await page.getByText('设置窗口').click();
  await expect(shot).toHaveAttribute('src', './screens/appearance.webp');
  await page.getByText('翻译浮窗').click();
  await expect(page.locator('.feature img')).toHaveCount(7);
  for (const img of await page.locator('.showcase img,.feature img').all()) {
    if (await img.isVisible()) await img.scrollIntoViewIfNeeded();
    await img.evaluate((el) => (el as HTMLImageElement).decode());
  }
  await expect(page.locator('[data-section=features] a')).toHaveCount(0);
  const screenshots = page.locator('.feature img');
  for (const width of [1280, 1024, 768, 360]) {
    await page.setViewportSize({ width, height: 800 });
    for (const img of await screenshots.all()) {
      const frame = await img.locator('..').boundingBox();
      const shot = await img.boundingBox();
      expect(shot!.x).toBeGreaterThan(frame!.x);
      expect(shot!.y).toBeGreaterThan(frame!.y);
      expect(shot!.x + shot!.width).toBeLessThan(frame!.x + frame!.width);
      expect(shot!.y + shot!.height).toBeLessThan(frame!.y + frame!.height);
    }
  }
});
for (const touch of [true, false])
  test(touch ? '触屏窄窗口' : '减少动态效果', async ({ browser }) => {
    const page = await browser.newPage({
      hasTouch: touch,
      reducedMotion: touch ? 'no-preference' : 'reduce',
      viewport: { width: 360, height: 800 },
    });
    await page.goto('./');
    await expect(page.locator('h1')).toBeVisible();
    await expect(
      page.locator('.rv-orbit,.rv-layer,[data-rv-pending]'),
    ).toHaveCount(0);
    await page.getByText('设置窗口').click();
    await expect(page.locator('.shot-stage img:not([hidden])')).toHaveAttribute(
      'src',
      './screens/appearance.webp',
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(360);
    await page.getByLabel('切换导航').click();
    await page.locator('header nav').getByText('使用文档').click();
    await expect(page).toHaveURL(/#\/docs/);
    await page.close();
  });

test('普通 HTML 使用独立 ESM 和 CSS，支持滚动容器、重复挂载和销毁', async ({
  page,
}) => {
  const base = 'packages/swarm-reveal/';
  const js = readFileSync(base + 'dist/index.js', 'utf8');
  await page.setContent(
    `<main style="height:150px;overflow:auto"><article style="height:200px"><h1>Example</h1><p data-rv-skip>Static</p></article><article><h2>Next</h2><button>Test</button></article></main><p>Outside</p>`,
  );
  await page.addStyleTag({ path: base + 'src/style.css' });
  await page.evaluate(async (code) => {
    const url = URL.createObjectURL(
      new Blob([code], { type: 'text/javascript' }),
    );
    const { createSwarmReveal } = await import(url);
    const root = document.querySelector('main')!;
    const start = () =>
      createSwarmReveal(root, {
        sections: 'article',
        cursors: 1,
        speed: 0.4,
        scrollRoot: root,
      });
    start();
    Object.assign(window, { swarm: start() });
    URL.revokeObjectURL(url);
  }, js);
  await expect(page.locator('.rv-hand')).toHaveCount(1);
  await expect(page.locator('p[data-rv-pending]')).toHaveCount(0);
  await expect(page.locator('h2')).toHaveCSS('opacity', '0');
  await page.evaluate(() =>
    window.swarm.finish(document.querySelector('article')!),
  );
  await page.locator('main').evaluate((el) => (el.scrollTop = 200));
  await expect(page.locator('article:last-child .rv-layer')).toHaveCount(1);
  await page.evaluate(() => window.swarm.destroy());
  await expect(
    page.locator(
      '.rv-layer,[data-rv-pending],[data-rv-active],[data-rv-relative]',
    ),
  ).toHaveCount(0);
  await expect(page.locator('h2')).toHaveCSS('opacity', '1');
});

test('Logo 环绕后再绘制，滚动跳过开场', async ({ page }) => {
  await page.goto('./');
  const hands = page.locator('.rv-orbit .rv-hand');
  await expect(hands).toHaveCount(7);
  await expect(page.locator('.rv-orbit img')).toBeVisible();
  await expect(page.locator('h1 span').first()).toHaveCSS('opacity', '0');
  await expect(page.locator('.rv-frame')).toHaveCount(0);
  const start = await hands.first().getAttribute('style');
  await expect.poll(() => hands.first().getAttribute('style')).not.toBe(start);
  await expect(page.locator('.rv-orbit')).toHaveCount(0);
  await expect(page.locator('.rv-layer').first()).toBeVisible();
  await page.reload();
  await expect(hands).toHaveCount(7);
  await page.mouse.wheel(0, 600);
  await expect(page.locator('.rv-orbit')).toHaveCount(0);
});

test('重复卡片从第一张卡片拖出', async ({ page }) => {
  await page.goto('./');
  await page
    .locator('[data-section=features]')
    .evaluate((el) => el.scrollIntoView());
  await page.waitForSelector('.rv-tag:text-is("Alt")', { timeout: 5000 });
});

test('宽屏下首屏光标从顶部和左右两侧移出视口', async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 900 });
  await page.goto('./');
  await page.waitForSelector('.hero .rv-hand');
  const edges = await page.evaluate(async () => {
    const layer = document.querySelector('.hero .rv-layer')!;
    const seen = new Set<string>();
    // IntersectionObserver 会计入祖先的 overflow 裁切。
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { intersectionRect: rect } of entries) {
          if (!rect.width || !rect.height) continue;
          if (rect.top < 40) seen.add('top');
          if (rect.left < 40) seen.add('left');
          if (rect.right > innerWidth - 40) seen.add('right');
        }
      },
      { threshold: [0, 0.5, 1] },
    );
    layer
      .querySelectorAll('.rv-hand')
      .forEach((hand) => observer.observe(hand));
    while (layer.isConnected) await new Promise(requestAnimationFrame);
    observer.disconnect();
    return [...seen].sort();
  });
  expect(edges).toEqual(['left', 'right', 'top']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    1800,
  );
});
