# Vadu 网站

在本目录运行 `bun install --frozen-lockfile`，然后运行 `bun run dev`。`bun run build` 执行类型检查并输出到 `dist/`。运行 `bun run preview` 可本地预览生产构建。

网站使用相对资源路径和 HashRouter。把 `dist/` 的内容部署到静态站点根目录或子目录即可，刷新 `#/docs/install` 等链接无需服务器重写规则。

## 更新内容

- 首页在 `src/Home.tsx`，翻译浮窗在 `src/Demo.tsx`。示例为本地预设文本，无需 API Key。
- 使用文档从上级仓库的 `README.md`、`docs/installation.md` 和 `docs/privacy.md` 导入。更新日志从 `CHANGELOG.md` 导入。构建时保留这些文件的相对路径，内容变更后重新构建并部署。
- 新增文档时，在 `src/Reading.tsx` 的 `pages` 中登记 `slug`、`title` 和 `content`。沿用 README 的二级标题可使用 `chapter()`，独立 Markdown 文件用 `?raw` 导入。改动 README 二级标题时同步更新 `chapter()` 的标题参数。需要在站内跳转的 Markdown 相对链接在 `localLinks` 中映射。
- 页面路由和导航在 `src/main.tsx`，下载和源码链接在 `src/links.ts`。

## GitHub Pages

[Website](../.github/workflows/website.yml) 在网站或导入的 Markdown 变化时构建并用 Chromium 验证页面。PR 只构建和测试，合并到 `main` 后自动部署到 https://taterdoge.github.io/vadu/ 。也可在 `main` 手动运行 Website 重新部署。

本地运行 `bun x playwright install chromium`，再运行 `bun run build && bun run test`，按 `/vadu/` 子目录检查首页、下载入口、文档刷新和更新日志。
