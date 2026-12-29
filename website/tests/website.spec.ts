import { expect, test } from '@playwright/test';

import { installerUrl, releases } from '../src/links';

test('仅为支持的 64 位平台选择手动安装包', () => {
  for (const [platform, arch, file] of [
    ['macOS', 'arm', 'vadu-macos-arm64.dmg'],
    ['Windows', 'arm', 'vadu-windows-aarch64.zip'],
    ['Windows', 'x86', 'vadu-windows-x86_64.zip'],
    ['Linux', 'x86', 'vadu-linux-x86_64.tar.gz'],
  ]) {
    expect(installerUrl(platform, arch, '64')).toBe(
      `${releases}/latest/download/${file}`,
    );
  }
  expect(installerUrl('macOS', 'x86', '64')).toBe(releases);
  expect(installerUrl('Windows', 'x86', '32')).toBe(releases);
  expect(installerUrl('Linux', 'arm', '64')).toBe(releases);
  expect(installerUrl('Windows', '', '')).toBe(releases);
});

test('项目子目录下的首页、下载入口、安装文档和更新日志', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./');
  await expect(page.locator('h1')).toContainText('多种译法');
  const systems = page
    .locator('details')
    .filter({ hasText: 'Vadu 支持哪些操作系统？' });
  await systems.locator('summary').click();
  await expect(systems).toContainText('macOS 15');
  await expect(systems).toContainText('Windows（x64 或 ARM64）');
  await expect(systems).toContainText('Linux（x86_64）');
  const expected = await page.evaluate(async () => {
    const hints = navigator.userAgentData;
    const { architecture, bitness } = await hints.getHighEntropyValues([
      'architecture',
      'bitness',
    ]);
    return [hints.platform, architecture, bitness] as const;
  });
  await expect(
    page.getByRole('link', { name: '下载', exact: true }).first(),
  ).toHaveAttribute('href', installerUrl(...expected));
  await page
    .getByRole('link', { name: '下载安装', exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/#\/download$/);
  await expect(page.locator('h1')).toHaveText('下载 Vadu');
  await page.reload();
  await expect(page).toHaveTitle('Vadu · 下载安装');
  await expect(
    page.getByRole('link', { name: 'SHA256 校验和' }),
  ).toHaveAttribute('href', `${releases}/latest/download/SHA256SUMS.txt`);
  await expect(page.locator('main section a')).toHaveCount(4);
  for (const [platform, arch, label] of [
    ['macOS', 'arm', 'Apple 芯片'],
    ['Windows', 'x86', 'x64'],
    ['Windows', 'arm', 'ARM64'],
    ['Linux', 'x86', 'x86_64'],
  ]) {
    const group = page.locator('main section').filter({ hasText: platform });
    await expect(
      group.getByRole('link', { name: new RegExp(label) }),
    ).toHaveAttribute('href', installerUrl(platform, arch, '64'));
  }
  await page.getByRole('link', { name: '安装与更新' }).click();
  await expect(page.locator('h1')).toHaveText('安装与更新');
  await page.reload();
  await expect(page.locator('h1')).toHaveText('安装与更新');
  await page.goto('./#/changelog');
  await expect(page.locator('h1')).toHaveText('更新日志');
  expect(errors).toEqual([]);
});

test('安装包按平台直接下载，手机目录和章节翻页保持同步', async ({ page }) => {
  await page.goto('./#/docs/install');
  await expect(page.locator('article > :first-child')).toHaveText('安装与更新');
  await expect(
    page.getByRole('link', { name: 'GitHub Releases' }),
  ).toHaveAttribute('href', releases);
  const downloads = page.locator('article table a');
  await expect(downloads).toHaveCount(4);
  for (const link of await downloads.all()) {
    await expect(link).toHaveAttribute(
      'href',
      `${releases}/latest/download/${await link.innerText()}`,
    );
  }
  await page.setViewportSize({ width: 320, height: 640 });
  for (const table of await page.locator('article .table-scroll').all()) {
    expect(await table.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
  }
  await page.getByText('文档目录').click();
  const chapters = page.getByRole('navigation', { name: '使用文档' });
  await chapters.getByText('第一次翻译').click();
  await expect(page.locator('h1')).toHaveText('第一次翻译');
  await expect(chapters).toBeHidden();
  await page.getByRole('link', { name: /上一篇/ }).click();
  await expect(page.locator('h1')).toHaveText('安装与更新');
});

test('窄屏下载页仅推荐匹配的安装包', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgentData', {
      value: {
        platform: 'Windows',
        getHighEntropyValues: async () => ({
          architecture: 'arm',
          bitness: '64',
        }),
      },
    });
  });
  await page.goto('./#/download');
  await expect(
    page.getByRole('link', { name: /适用于此设备/ }),
  ).toHaveAttribute('href', installerUrl('Windows', 'arm', '64'));
  await expect(page.locator('main section a')).toHaveCount(4);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
