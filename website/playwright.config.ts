import { defineConfig } from '@playwright/test';

// 按 GitHub Pages 项目子目录预览，检查相对资源和文档路由。
const url = 'http://127.0.0.1:4173/vadu/';
export default defineConfig({
  testDir: './tests',
  use: { baseURL: url, screenshot: 'only-on-failure' },
  webServer: {
    command:
      'bun run preview --host 127.0.0.1 --port 4173 --strictPort --base /vadu/',
    url,
  },
});
