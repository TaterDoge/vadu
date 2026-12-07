# NSH 架构

> 当前桌面翻译通过 Rig 与 NSH `fetch` 访问 Chat Completions、Responses 和 Anthropic Messages 服务商。第三方插件 VM 与授权桥为目标设计。实现进度见[迁移范围](../nsh-migration.md)。

## 1. 已确定的边界

- 保留用户安装第三方 JS 插件；内置与第三方插件遵循同一业务契约。
- 窗口与其他平台能力通过 NSH API 使用，Profile 校验、配置、凭据与翻译任务在 TypeScript 模块中实现。
- 第三方插件宿主的授权与隔离属于目标设计。
- 第三方 JS 在独立插件 VM 中执行，不装进 UI VM，不要求用户编译 Rust 动态库或 Wasm。
- 插件隔离与加载是 Vadu 要实现的能力，不是 NSH 已提供的翻译插件系统。

## 2. 窗口与运行时

主窗口通过 `src/tray.ts` 使用 `nsh/desktop` 的原生托盘，不新增 Rust 桥接。启动不显示设置窗口；托盘、Dock reopen 或浮内快捷键通过 `openSettings()` 打开并聚焦，关闭或失焦（含切换桌面 Space）只隐藏，隐藏不卸载视图，切回原 Space 不自动显示。NSH window model v2 中，启动可见性由根组件的受控 `open` 信号决定。生命周期配置见 [菜单栏托盘](../../README.md#菜单栏托盘)。

应用启动、设置页和翻译窗通过 `Settings.load()` 等待同一次初始化，并从 `Settings.current()` 响应式读取已提交的配置。修改通过 Settings 命令校验并保存。

服务商工作区的搜索、筛选和选中 ID 归 `provider-workspace-store.ts`，列表和编辑器通过 NSH `context` 读取 signal。模型抽屉和检测弹窗共用当前编辑器的模型状态，编辑草稿和临时显示的密钥随编辑器卸载清理。

翻译窗的创建、聚焦和外部提交归 `src/windows/translate/open.tsx`。窗口内的原文、语种、任务及朗读归 `translation-workspace.ts`，通过 NSH context 提供给输入区、语言选择与结果卡片。每张卡片保留自己的模型、结果和活动请求 ID。尺寸测量与定位归 `use-translate-window-layout.ts`。隐藏浮窗保留草稿，同时停止翻译、OCR 和朗读。

`App.tsx` 根组件初始化托盘、主题与快捷键，并用显式 `<Window id="main">` 声明设置窗口；设置窗口 TSX 位于 `src/windows/settings/SettingsWindow.tsx` 和 `src/windows/translate/TranslateWindow.tsx`。设置窗口的侧栏由本地 `SettingsSidebar.tsx` 拼装，内容区使用 NavStack / NavPage。桌面侧栏宽度在展开的 216 点与折叠的 72 点之间切换，窗口跨越 768 点断点时自动更新状态。底部按钮可手动切换，侧栏展开时按钮靠右，折叠时按钮居中。内容卡片始终紧贴侧栏右缘。七个一级分类用 `replace` 切换，选中态来自路由栈。折叠状态隐藏文字并居中图标，保留分类的可访问名称。侧栏内容独立滚动。

六个设置分类各自使用 `src/windows/settings/pages/<分类>/` 下的独立 Page 组件，路由配置通过 `render` 统一挂载当前页，不为快捷键页单独分支。`SettingsWindow.tsx` 负责侧栏、路由、滚动容器与内容区的可访问名称，不再渲染公共标题、分类说明或业务未迁移提示。快捷键页通过 NSH keymap 录入全局组合，通过 TS Settings 保存键位和开关或清空键位。局内键帽和开关只读。`src/feature/settings/shortcuts/runtime.ts` 集中声明已实现动作的 ID、作用域与执行函数，由 `setupShortcuts` 统一观察已保存组合：全局作用域使用 NSH GlobalShortcut，窗口作用域通过响应式 `Window.get` / `state` 仅在目标窗口可见且聚焦时使用 NSH keymap。翻译窗组件不再读取快捷键配置或维护绑定；录入期间两类动作均暂停，管理器随根组件卸载时统一清理，重挂时可重新绑定仍打开的翻译窗；外观页提供显示模式、主题色与六套界面风格；服务商页管理翻译 Profile 与本地存储中的 API Key，通过 TypeScript 请求模块查询模型。通用页提供翻译窗口位置；权限页集中管理 macOS 辅助功能与屏幕录制授权；备份恢复页为空容器。

两窗口共享 shadcn-nsh v0.16.1 的运行时主题。`lib/ui/preset.ts` 导出构建预设 NSH Gallery，`themes/` 提供另外五套主题。`src/feature/settings/appearance/theme.ts` 读取 `settings.appearance`，通过 `selectTheme` 应用完整主题，通过 `setColorScheme` 应用显示模式。选择自定义主题色时，用 `defineTheme` 在所选主题上覆盖主色、前景色和品牌色。`theme.json` 提供构建时配色和应用自定义 token。组件尺寸和交互样式由所选主题定义。按钮的键盘焦点沿用预设的 `feedback.focusRing()` 样式。设置页输入框使用当前强调色绘制焦点边框。翻译浮窗的原文编辑区与下方工具栏共用 1pt 外边框。面板内有焦点时外边框使用 `border` 色，其余时间透明。文本光标提示编辑位置，工具按钮保留独立的键盘焦点轮廓。输入、弹层、通知和图标使用 registry 组件或其样式工具。registry 组件的本地改动集中在 `lib/ui/disclosure`（`disclosure-chevron` 与 `paddingBottom`）、`collapsible`（`renderHeader`）、`kbd`（字号与键字体）、`select`（触发器读列表选项、`Picker` 单独用作触发器时提供按钮语义和当前值）、`sheet`（随开合创建内容）、`dialog`（固定标题区）和 `toast`（顶部定位、`closeOnEscape`）。重装组件后需按此清单重贴。组件内置文案来自 `locales/ui.yml`。模型抽屉由 `Command` 管理列表滚动，通过 `scroll={false}` 关闭 `SheetContent` 的外层滚动。

翻译浮窗顶部用 `View` 排布两个 `IconButton`，左右对齐原文面板边缘，通过 `desktop.windowDrag` 支持拖动窗口。设置窗口的拖拽区域覆盖可滚动的侧栏，横向 `TitleBar` 无法覆盖这块区域，`SettingsSidebar` 因此透传 `desktop.windowDrag`。快捷键录入使用 `Kbd`，外层 NSH `View` 在失焦时取消录入。服务商列表每行只有一个 Tab 焦点，`buttonLook` 的焦点环包住拖拽手柄、名称和状态。手柄通过原生 responder 拖拽排序，整行提供上移 / 下移辅助操作。列表与详情的滚动区各为焦点环预留 4 点。翻译浮窗除顶栏外的整块内容（原文区、目标语言、服务商卡片）放在同一个原生 `Scroll` 内，其上限取所在屏幕可用高度减去顶栏；窗口在 `boundsChange` 后按工作区的布局高度校正原生窗口，保留手动调整的宽度，不留下拦截点击的透明区域。若窗口底部超出屏幕可用区域，再按校正后的外框高度上移。每张卡片用可选文本呈现流式译文，与原文区共用文本工具栏。托盘使用 `nsh/desktop` 的 `Tray` 和原生图像。

源语言和目标语言共用 `LanguagePicker`，以 `Popover` 承载可搜索、可滚动的 `Command` 列表。弹层与按钮同宽，最多 280 点高，优先向下展开。macOS 上，Popover 在窗口内绘制。空间不足时弹层翻向或缩短可滚动列表，保持浮窗的尺寸和位置。

通用页将翻译浮窗位置保存到 `settings.general.translatePosition`。首次打开在内容布局与原生外框同步后按实际尺寸定位一次。隐藏后恢复复用当前尺寸，可见时重复唤起只聚焦。`pointer` 在唤起时通过 `ext/vadu-pointer` 读取 macOS 指针坐标，按所在屏幕可用区域放置浮窗。坐标不可用或当前平台不支持时采用居中。

macOS 鼠标模式缺少辅助功能权限时，翻译窗居中打开并显示授权提示，不自动打开设置或改写位置偏好。权限页管理辅助功能与屏幕录制权限，状态在设置窗重新聚焦时刷新，系统提示由用户主动请求。

全局快捷键调用 `openTranslateWindow()`，使用固定 ID `translate` 创建或聚焦独立翻译窗口。启用「快捷键唤起时带入划词内容」时，取当前有效选区填入原文并立即翻译；取用后清空选区缓存，避免下次唤起覆盖草稿。原文输入框用 Enter 发起翻译，用 Shift+Enter 换行。应用内可调用 `translateText(text)` 唤起浮窗，待配置加载后填入原文并翻译。程序提交会替换进行中的翻译。窗口类型与层级约束见[窗口与导航范围](../nsh-migration.md#2-窗口与导航范围)，不把翻译窗聚焦等同于激活整个应用。未固定的浮窗失焦时调用 `hide()` 并保留输入。固定后使用 `aboveDock` 层级，失焦时保持可见。根组件挂载时，仅为开启且有键位的全局项注册快捷键。隐藏或未打开设置窗口时都保持注册，关闭开关或清空键位时释放组合，录入时暂停，根组件卸载时注销并忽略过期回调。窗口切换与注册生命周期已有 headless 测试。macOS 原生测试宿主已用本地服务确认浮窗隐藏和关闭时断开上游连接。跨应用热键与其他桌面后端的原生行为仍需验证。

根组件启动 macOS 划词翻译监听，由配置开关与辅助功能权限控制。`src/windows/selection/SelectionIcon.tsx` 根据排除语言和最小字符长度筛选选区，在选区末尾显示独立的非激活浮标窗口。悬停或点击都会打开同一翻译窗口并直接提交翻译。开启仅点击模式后，设置主窗口隐藏时才显示浮标，悬停不再触发。

## 3. 职责与调用方向

模型查询和健康检测由 `src/api/models.ts` 发起，流式翻译由 `src/api/translation.ts` 发起。它们共用 `connection.ts` 读取 Profile 和绑定地址的凭据。`ext/vadu-llm` 使用 Rig 构造请求并解码 JSON 与 SSE。`request.ts` 通过 NSH `fetch` 向 Rig 提供响应字节，统一限制重定向、期限和响应体积。`src/api/translation-task.ts` 按 `requestId` 分发事件并处理取消。下图描述后续的独立 JS 插件路径。

```text
设置中心 / 翻译工作台（NSH TSX，同一应用 engine）
    ├── 配置和密钥 → TS Settings → NSH Storage
    ├── 内置请求与任务 → TypeScript → Rig → NSH fetch
    ▼
插件宿主（目标设计）
    └── 受控 HTTP、凭据、日志与插件生命周期
             ▲
             │ 调用上下文 / 结果
             ▼
独立 JS 插件 VM（按插件隔离，不共享 UI VM）
    └── 翻译 / OCR / TTS 的一次协议调用
             │ runtime.fetch，经宿主权限检查
             ▼
          外部服务
```

| 层            | 负责                                  | 不负责                                                |
| ------------- | ------------------------------------- | ----------------------------------------------------- |
| TSX 视图      | 输入、展示、页面草稿、按请求更新状态  | 厂商网络请求、直接读取 API Key 或写配置文件           |
| TS 设置模块   | 配置与凭据的校验、串行存取            | 插件执行与授权                                        |
| TS 请求与任务 | 内置请求、HTTP 传输、事件与取消       | 持久化凭据、第三方插件执行                            |
| `vadu-llm`    | Rig 协议选择、请求构造与响应解码      | 配置存储、窗口、第三方插件执行                        |
| 插件宿主      | 未来插件的隔离、授权和生命周期        | 厂商请求、提示词与响应解析                            |
| 插件          | 一次翻译 / OCR / TTS 调用与协议适配   | 自行读写配置、跨 Profile 取密钥、窗口、重试与缓存策略 |
| 平台设施      | 窗口、快捷键、NSH Storage、文件选择等 | 复用 Electron API 或绕过业务校验                      |

不预建缓存、自动重试、语言检测、术语表或万能能力调用框架。需要这些业务时，再在核心中设计；不由每个插件自行实现。

### 已实现链路与验证入口

下表的测试名对应仓库中的 `.test.tsx` 文件。

| 用户入口                     | 状态与副作用                                                                                                                                                                                                                                                                      | 失败或退出路径                                                                                                             | 回归入口                                           |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 启动、关设置、托盘打开或退出 | `App.tsx` 根组件初始化托盘 / 主题 / 快捷键并声明受控 `<Window id="main">`，启动不显示，`openSettings()` 打开或聚焦，`onClosePress` 隐藏                                                                                                                                           | 隐藏保留页面，卸载清除托盘                                                                                                 | Tray、AppShortcuts                                 |
| 切分类、缩放、外观选择       | `NavStack.replace` 切换一级页，侧栏独立滚动。`AppearancePage` 提交单项外观设置，主题监听器更新两窗共享的 token                                                                                                                                                                    | 切页卸载页面资源，缩放保留路由，重启恢复已保存主题                                                                         | App、Theme、Item、Kbd                              |
| 录入、重置与触发快捷键       | `ShortcutsPage` 临时捕获按键。`shortcuts/config.ts` 定义默认组合、别名和保留键，Settings 校验后串行保存。`setupShortcuts` 负责全局注册和焦点内绑定                                                                                                                                | 冲突保留原绑定，取消录入恢复绑定，注销后忽略迟到的回调                                                                     | Shortcuts、GlobalShortcuts、AppShortcuts、Settings |
| 配置读取、服务商筛选与排序   | 工作区 store 持有筛选与选中 ID。拖拽和无障碍移动均提交可见 ID 顺序，Settings 串行读取最新配置并写入                                                                                                                                                                               | 隐藏条目保留原位，损坏的配置初始化为默认值，排序失败保持已保存顺序                                                         | Providers、Settings                                |
| 服务商增删改、编辑或查看凭据 | `ProviderEditor` 按 ID 管理草稿与删除确认。`ProviderKeyField` 按当前地址读取和遮罩凭据。Settings 在同一队列内提交凭据与配置                                                                                                                                                       | 失焦或切换时清除显示值，改址使旧读取失效。普通配置提交失败时恢复原密钥记录                                                 | Providers、Settings                                |
| 选模型、刷新、健康检测       | `useProviderModels` 管理多选模型、候选列表与单模型检测。右侧抽屉与检测弹窗读取同一编辑器的状态。请求模块校验连接及凭据绑定                                                                                                                                                        | 关闭检测弹窗、隐藏或关闭窗口、卸载编辑器时中止相应请求                                                                     | Providers                                          |
| 唤起浮窗、编辑、复制、固定   | `openTranslateWindow` 复用固定窗口 ID。`TranslateInput` 持有输入引用，`TranslateTextToolbar` 复制当前原文或译文，图钉更新窗口层级                                                                                                                                                 | 空输入禁用操作，复制失败显示提示，未固定失焦隐藏，关闭释放窗口状态                                                         | TranslateWindow、AppShortcuts、GlobalShortcuts     |
| 提交翻译、收取增量、取消     | 浮窗按启用的 Profile 显示卡片，用卡片当前模型并行请求可用服务商。`translation-session.ts` 保存各卡活动 ID 与结果，`translation-task.ts` 按请求登记回调与中止控制器，`translation.ts` 接收 Rig 解码后的文本增量                                                                    | 拒绝受理直接返回错误。受理后每个请求各有一个终态。取消、隐藏、关闭或卸载先使本窗 ID 失效，再中止请求，保留已显示的部分译文 | TranslationTask、TranslateWindow、AppShortcuts     |
| OCR 快捷键、框选与识别       | `runOcrAction` 先准备 rusto-rs PP-OCRv6 Tiny FP32 基座与韩文、日文识别器，再打开非激活、不可聚焦的透明选择层。鼠标松开后关闭选择层，再用 xcap 截取选区；图片只在内存传递给 OCR，随后清零。OCR 翻译取图后立即开窗，原文工具栏显示识别状态；识别完才提交翻译，默认保留 Spatial 布局 | Esc、右键、零面积或显示器变化取消框选、不截图；取图后隐藏或关闭翻译窗会取消识别，不交付迟到结果；OCR 复制不打开翻译窗口    | OcrCapture、OcrShortcuts                           |

快捷键页与服务商编辑器通过 shadcn-nsh 的 `toast` 更新各自的通知，卸载时按 ID 清除。设置窗口的 `Toaster` 统一呈现通知。`languages.ts` 是语言的唯一注册表：语言代码沿用 Google 翻译的 NMT 列表（188 项），同一项提供选择器标签、翻译指令名，以及 Google、百度、有道、Bing 和系统朗读的映射；朗读映射只登记实测可用的语言（Google 66、Bing 65、有道 36、百度 6），缺映射时浮窗禁用朗读。`language-detection.ts` 调用 `ext/vadu-language` 的 Rust nshm，使用 lingua [自动识别原文语种](./native-api.md#内置朗读)。新增自动识别语种时，需同时启用对应的 Cargo feature、添加 Rust 候选及代码映射，并确认该代码已登记。

## 4. 业务调用与平台 API

TSX 视图直接调用同一 engine 中的 TypeScript 模块。网络和存储异步执行。翻译任务在受理时登记回调，按 `requestId` 处理并发、取消和过期结果。输入、事件、取消与错误语义见[平台 API](./native-api.md)。

## 5. 插件宿主与信任边界

独立插件 VM 由宿主管理，只注入当前调用需要的能力。UI 模块、原生模块注册表和系统模块不得直接暴露给插件。

- 网络只能通过宿主受控桥；凭据只向本次调用所属 Profile 提供。
- 设置内存上限、执行期限与中断机制；不能依赖插件主动检查取消来处理死循环。
- 插件加载失败、崩溃或超限，应终止所属任务并标记插件不可用，不能阻塞设置窗口启动。
- 禁用、卸载与应用退出要终止相关任务并释放 VM。
- 安装前展示来源与权限，用户确认后才启用；权限扩大需再次确认。

这是待实现的隔离目标，不是现有安全保证。QuickJS VM 隔离也不等于 OS 进程沙箱；原生桥和运行时漏洞仍影响宿主安全。未经隔离验证，不应对外开放第三方安装入口。

NSH 发布模式禁用 UI 中的 `eval` / `new Function` 等动态执行。不能用 UI 动态求值装插件，也不能通过关闭发布加固来绕过。独立插件 VM 的模块加载器须单独实现并验证发布构建。NSH 的签名 `.nsh` 应用包不等同于 Vadu 的业务插件包。

插件格式、调用上下文、权限与 AI 协议适配见[插件规范](./plugin-spec.md)。

## 6. 数据与保密

| 概念     | 唯一职责                                                         |
| -------- | ---------------------------------------------------------------- |
| Plugin   | 一种能力的实现、配置 schema 与权限声明                           |
| Profile  | 用户配置实例，绑定一个插件；包含端点、模型等非密钥配置与启停状态 |
| Preset   | 创建 Profile 的只读模板；更新模板不得覆盖用户已有实例            |
| Settings | 应用级偏好，不混入某个服务商配置                                 |
| Secrets  | 按 Profile 隔离的 NSH Storage 键，不混入普通配置                 |

核心解析明确选中的 Profile 与模型 ID，再决定插件；不得暗取第一个 AI 配置或替换用户选择的模型。Profile 关闭后保留数据，但不再接受新任务。不存在或插件不可用的引用要报错，不能静默换厂商。

`src/feature/settings/index.ts` 提供统一调用入口，外观、快捷键与服务商模块分别管理字段、校验和修改命令。`src/feature/settings/store.ts` 在同一应用 engine 内串行读取最新文档并修改单项，通过 NSH Storage 的 `vadu.config` 整包保存，底层后台写入并原子替换。此队列不提供跨进程事务。当前保存外观、快捷键与服务商 Profile。保存服务商时，普通配置先写入 `vadu.config`，本次输入的密钥再写入独立键 `vadu.secret.<profileId>`。NSH 0.6.0 的写盘回执、删除顺序和整包备份恢复方案见[配置存储设计](./storage.md)。

设置页聚焦时将当前服务商的已保存密钥载入密码输入框，默认遮蔽，点击眼睛可查看。窗口失焦时清除已载入的密钥，重新聚焦时恢复遮蔽显示。新输入的密钥只短暂存在于输入与提交路径，提交后清空。密钥是 NSH Storage 中的明文；读取失败时不覆盖原数据。凭据和授权的细节见[平台 API](./native-api.md#6-输入凭据与授权)。

日志默认不记录密钥、Authorization 头、翻译原文、译文或上游响应正文。确需识别密钥时最多前 4 后 4 位，短密钥全部遮蔽；正常诊断只记 `requestId`、插件 ID、耗时与安全错误码。

卸载插件不得静默删除关联 Profile 或密钥；删除配置、凭据或恢复覆盖必须单独确认。整包备份格式与确认后恢复流程已有设计但尚未实现；Electron 数据导入另行确认，不承诺旧格式兼容，也不继承旧版明文密钥导出行为。

## 7. 框架能力与待验证项

| 已核对的 NSH 机制                 | Vadu 仍需验证 / 实现                                                               |
| --------------------------------- | ---------------------------------------------------------------------------------- |
| 应用自有窗口共享 engine           | 局内按键、置顶层级和关窗取消的跨平台原生验证                                       |
| TS `fetch` 有流与 AbortController | 内置请求已接入。代理、Cookie 与断连语义依平台网络栈，见[平台 API](./native-api.md) |
| 能力声明可限制 NSH 提供的服务     | 每插件权限、URL 与重定向校验                                                       |
| NSH 使用 QuickJS 与有限标准模块   | 独立插件 VM、模块加载、资源配额与 npm 包兼容                                       |

`nsh.json` 已声明 network、audio、fs、process、windows、application、clipboard 和 openUrl；`openUrl` 仅允许 `x-apple.systempreferences`，用于权限页跳转到系统设置。应用级声明不能替代每插件、每 Profile 的授权。

### 原生验收步骤

以下步骤在目标桌面的独立测试账户执行，使用测试 Profile 和本地假服务。仅观察窗口状态、请求次数、连接关闭和重启后的界面。

| 环境                                      | 操作与通过条件                                                                                                                                                        |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 装有 Vadu 的 macOS、Windows 或 Linux 桌面 | 切到外观页，关闭设置 → 托盘打开设置，确认原分类与窗口恢复。从其他应用触发全局热键两次，只出现一个翻译窗。固定后切窗应保持可见，取消固定再切窗应隐藏。最后从托盘退出。 |
| 可让出前台焦点的 macOS 测试桌面           | 运行 `nsh test "tests/Shortcuts.test.tsx" --target macos --foreground`，核对按键录入、取消与重置。                                                                    |
| 目标平台发布包与可延迟发送 SSE 的本地服务 | 确认本地地址后，测试模型列表和健康检测。让假服务发送首段译文并保持连接，分别用取消按钮、隐藏和关闭结束翻译，服务端应收到断连。重开后只显示本次请求的结果。            |
| 目标平台发布包与独立测试数据目录          | 保存测试服务商、模型、快捷键和测试密钥，正常退出再启动。检查设置恢复，查看凭据需点击显示，改填其他地址后该凭据不可用。                                                |

## 框架参照

- [运行架构](https://nsh.dev/docs/architecture.md)
- [桌面窗口](https://nsh.dev/modules/nsh-desktop.md)
- [网络与流式读取](https://nsh.dev/zh-CN/docs/networking/#streaming)
- [能力与发布加固](https://nsh.dev/docs/sandbox-and-capabilities.md)
- [标准模块范围](https://nsh.dev/modules/standard-modules.md)
