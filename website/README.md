# Vadu 网站

在本目录运行 `bun install --frozen-lockfile`，然后运行 `bun run dev`。`bun run build` 执行类型检查并输出到 `dist/`。运行 `bun run preview` 可本地预览生产构建。

网站使用相对资源路径和 HashRouter。把 `dist/` 的内容部署到静态站点根目录或子目录即可，刷新 `#/docs/install` 等链接无需服务器重写规则。

## 更新内容

- 首页在 `src/Home.tsx`，首屏截图切换在 `src/Demo.tsx`。
- 使用文档从上级仓库的 `README.md`、`docs/installation.md` 和 `docs/privacy.md` 导入。更新日志从 `CHANGELOG.md` 导入。构建时保留这些文件的相对路径，内容变更后重新构建并部署。
- 新增文档时，在 `src/Reading.tsx` 的 `groups` 中选择分组，在对应的 `pages` 中登记 `slug`、`title` 和 `content`。沿用 README 的二级标题可使用 `chapter()`，独立 Markdown 文件用 `?raw` 导入。改动 README 二级标题时同步更新 `chapter()` 的标题参数。需要在站内跳转的 Markdown 相对链接在 `localLinks` 中映射。
- 页面路由和导航在 `src/main.tsx`，下载页 `#/download` 在 `src/DownloadPage.tsx`，安装包列表和源码链接在 `src/links.ts`。

## GitHub Pages

[Website](../.github/workflows/website.yml) 在网站或导入的 Markdown 变化时构建并用 Chromium 验证页面。PR 只构建和测试，合并到 `main` 后自动部署到 https://taterdoge.github.io/vadu/ 。也可在 `main` 手动运行 Website 重新部署。

本地运行 `bun x playwright install chromium`，再运行 `bun run build && bun run test`，按 `/vadu/` 子目录检查首页、下载入口、文档刷新和更新日志。

## 首页绘制动画

首页在 `src/Home.tsx` 的 `useLayoutEffect` 中挂载 [swarm-reveal](packages/swarm-reveal/README.md)。首页按 `data-section` 记录已开始播放的区块。后退或点击首页时，这些区块直接显示，尚未播放的区块仍在进入视口时播放。整页刷新后记录清空。

运行 `bun run build:swarm` 可单独构建浏览器库，`bun run build` 同时构建库和网站。独立包的安装、HTML 示例和配置见库文档。

### 产品截图

`public/screens/` 中的无损 WebP 来自 Vadu 的 macOS 原生渲染。功能一览中的词典和长难句分析保留完整翻译浮窗。首屏翻译使用 `tests/fixtures/Translate.tsx` 配合本地样例响应，设置页使用 `SettingsApp.tsx`。更新时用 `nsh test --target macos --headless` 的 `app.screenshot()` 截取测试窗口，保留相应展示区域后替换同名图片。请勿截入真实密钥、服务地址或私人文本。网站构建不需要安装 NSH。
