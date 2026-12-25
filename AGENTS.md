# vadu 开发指南

vadu 是用 NSH TSX 和 TypeScript 实现的桌面翻译应用。判断功能是否可用，先查当前工作树的实现和测试。运行和原生验收步骤见[开发指南](docs/README.md)。

## 开发与验证

界面使用 TSX，业务与存储使用 TypeScript，平台能力使用 NSH 提供的 API。

在仓库根目录执行。`nsh --version` 可查 CLI 版本。Bun 安装 TSX 依赖并负责格式化，应用由 NSH 构建。`ext/` 下的原生模块需要 Rust 工具链。

```sh
bun install                   # 安装前端依赖
bun fmt --check               # 检查格式，写回用 bun fmt
nsh run                       # 启动本机开发宿主
nsh check                     # 检查 TS/TSX 类型
nsh test                      # check 通过后运行单元与 headless 交互测试
nsh test "App.test.tsx"       # 只跑设置窗口交互用例
nsh package --target macos    # 默认输出到 .nsh/out/
```

- 代码改动先跑 `nsh check`，再跑 `nsh test`。非平凡逻辑补对应回归。NSH 交互测试在 `App.test.tsx` 和 `tests/`，用 `nsh/test`、`id:` / `label:` 定位，专用入口放 `tests/fixtures/`。
- 侧栏布局改动覆盖矮窗口滚动、缩放和键盘导航。测试 macOS 原生快捷键录入用 `nsh test "tests/Shortcuts.test.tsx" --target macos --foreground`，会占用前台焦点。真实托盘、跨应用热键、磁盘恢复和上游取消需要平台或发布构建验证。
- 根 `tsconfig.json` 继承 `.nsh/tsconfig.json`。首次检出缺少类型时先跑 `nsh check`。`.nsh/` 由工具生成，不手改、不提交。

## 按任务找入口

- **通用工具与语言**　无业务依赖的文本、对象工具放在 `src/lib/utils/`。语言表和识别在 `src/feature/language/`，朗读播放在 `src/feature/speech/`，窗口内朗读状态由 `use-translation-speech.ts` 管理。

- **设置与托盘**　`App.tsx` 根组件初始化托盘、主题与快捷键，并用受控 `open` 信号声明静默启动的设置主窗口，设置页实现在 `src/windows/settings/SettingsWindow.tsx`，侧栏导航在 `src/windows/settings/SettingsSidebar.tsx`。设置页放在 `src/windows/settings/pages/`。一级分类用 `nav.replace`，选中态取自路由栈。保留侧栏独立滚动。`src/app/tray.ts` 只负责托盘菜单；主窗口关闭时隐藏由 `<Window>` 的 `closeOnPress={false}` 与 `onClosePress` 实现，托盘与浮窗内快捷键统一走 `src/windows/settings/open.ts` 的 `openSettings()`。
- **快捷键与翻译浮窗**　动作、作用域、注册和清理集中在 `src/app/shortcuts.ts`。录入期间暂停绑定，浮窗内动作仅在浮窗聚焦时生效，全局动作显示实际注册结果。快捷键通过 `src/windows/translate/open.tsx` 唤起或聚焦独立浮窗。`TranslateWindow.tsx` 负责界面组合，`translation-workspace.ts` 管理窗口内状态与命令。
- **输入与识别**　划词入口在 `src/windows/selection/SelectionIcon.tsx`，外部链接解析在 `src/windows/translate/url.ts`。`src/app/ocr.ts` 调度模型准备、框选与结果交付，`src/windows/ocr/` 管理选区层，`ext/vadu-ocr` 负责冻结、裁切和识别。隐藏浮窗时取消未完成的 OCR。
- **界面与主题**　优先使用 `components/ui/` 的 shadcn-nsh 组件和 `lib/ui/theme.ts` 的语义样式。用 `bunx --bun shadcn-nsh@0.30.0 add <组件名>` 按需添加，registry 版本取 `nsh-ui.json`。组件私有状态留在组件内。页面或窗口内多个层级共用的状态由该工作区的 store 持有，通过 NSH `context` 提供 `signal` / `computed` 和修改命令。应用配置从 `Settings.current()` 读取，初始化使用 `Settings.load()`。组件副作用用 `effect` / `cleanup` 管理，条件和列表优先用 `<If>`、`<Each>`。Lucide 图标通过 `lib/ui/icons.tsx` 渲染，尺寸以点指定。Kubai 图标统一在 `src/components/KubaiIcon/constants.ts` 按需导入并登记，业务组件用 `KubaiIcon`、`KubaiIcon.Button` 或 `KubaiIcon.Toggle` 的 `name` 选择图标。悬停、键盘焦点和动画由 `KubaiIcon` 内部处理。保留可访问名称、shadcn-nsh 预设键盘焦点样式和原生拖拽。注释用中文说明原因。
- **样式覆盖**　业务界面的样式调整只在调用处通过组件公开的 `class`、`style` 等属性或外层布局实现，禁止改动 `lib/ui/` 内的组件代码。
- **服务商与翻译**　服务商编辑在 `src/windows/settings/pages/providers/`。`src/feature/settings/providers/` 管理 Profile、接口地址校验及与地址绑定的密钥。请求实现集中在 `src/api/`。`connection.ts` 读取绑定凭据，`request.ts` 为 Rig 提供 NSH `fetch` 传输。`models.ts` 和 `translation.ts` 组织业务请求，`ext/vadu-llm` 通过 Rig 实现 Chat Completions、Responses 和 Anthropic Messages，`translation-task.ts` 管理翻译生命周期。在线朗读接口位于 `src/api/speech/`。

## 配置、凭据与任务边界

- **历史数据兼容**　开发阶段只维护当前数据结构，不写任何历史数据迁移、兼容或回退分支。缺失或无效的偏好按字段使用当前默认值，忽略未知字段。不得为了兼容旧数据牺牲代码可维护性（不新增兼容层、版本号判断、双格式解析或一次性迁移脚本）。确需兼容时由用户显式授权，并单独设计、单独验证。
- **配置写入**　UI 通过 `src/feature/settings/index.ts` 提交单项修改。`src/feature/settings/` 下的外观、快捷键、服务商模块各自维护结构、默认值和校验。`store.ts` 在同一 engine 内串行读取最新 `vadu.config`，组合各模块并统一提交。页面处理 `SettingsError` 和 Promise 拒绝。仅存储键缺失时初始化并写回。已有配置读取时不写回，文档损坏时拒绝读写。服务商或提示词数据校验失败时保留该模块原数据，禁止修改该模块及关联凭据。修改结构时同步校验和测试。
- **用户数据**　NSH Storage 后台写盘，写入成功不能证明已 fsync。修改 `nsh.json` 的应用 ID 会切换数据目录。删除 Profile 或凭据、卸载伴随数据清理、恢复覆盖前，须让用户明确确认。旧配置、插件与备份的兼容性需单独验证。
- **密钥**　`src/feature/settings/providers/commands.ts` 通过 NSH `Storage` 将 API Key 明文存入本地 `storage.json` 的独立键 `vadu.secret.<profileId>`，并校验绑定的 Base URL。地址由用户自行填写，连接前不再弹窗确认。仅在用户主动查看时临时显示已保存的密钥，隐藏、切换服务商、保存或窗口失焦时清除显示值，新输入值提交后清空。普通配置和备份不得含密钥，不直接复制 `storage.json` 做备份。日志与崩溃报告不得含密钥、Authorization、原文、译文或上游响应正文。
- **翻译与插件**　请求使用用户明确选择的 Profile，厂商协议留在适配器内。按 `requestId` 路由增量结果，每个已受理请求只有一个终态。主动取消、清空原文、关窗或卸载要向 NSH `fetch` 传递中止信号并清理回调；隐藏或失焦不得中断已受理的翻译。在目标系统验证代理和断连行为。第三方插件不得在 UI 中用 `eval` 或 `new Function` 执行；开放安装前须验证运行时隔离，新增权限须经宿主校验和用户确认。

## 文档维护

用户操作变更同步更新 [README](README.md)，构建与验收步骤写入[开发指南](docs/README.md)，窗口、任务与存储契约写入[架构说明](docs/architecture.md)。本文件只维护开发入口、命令和跨模块约束。

修改前核对调用方、测试及 fixture，保留工作树中已有改动。
