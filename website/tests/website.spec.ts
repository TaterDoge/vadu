import { expect, test } from '@playwright/test';

test('项目子目录下的首页、下载入口、安装文档和更新日志', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./');
  await expect(page.locator('h1')).toContainText('多种译法');
  await expect(
    page.getByRole('link', { name: '下载测试版' }).first(),
  ).toHaveAttribute('href', 'https://github.com/TaterDoge/vadu/releases');
  await page
    .getByRole('link', { name: '下载安装', exact: true })
    .first()
    .click();
  await expect(page.locator('h1')).toHaveText('安装与更新');
  await page.reload();
  await expect(page.locator('h1')).toHaveText('安装与更新');
  await page.goto('./#/changelog');
  await expect(page.locator('h1')).toHaveText('更新日志');
  expect(errors).toEqual([]);
});
