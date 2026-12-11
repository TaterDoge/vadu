# vadu

## NSH 重写中

应用基于 NSH，界面和业务流程使用 TypeScript，LLM 协议由 Rust 的 Rig 库处理。设置主窗口和独立翻译浮窗共享应用状态，浮窗通过全局快捷键唤起。桌面版支持 OpenAI 兼容 Chat Completions、OpenAI Responses 和 Anthropic Messages，可获取模型、检测连接、流式翻译和取消。外观支持主题切换与重启恢复，快捷键支持录入、校验、持久化与单项重置。OCR 通过 xcap 框选截图，并用 rusto-rs PP-OCRv6 Tiny FP32 基座加韩文、日文识别器本地识别并输出 Spatial 格式。截图只在内存使用，识别后清零。TTS Profile、第三方插件与备份恢复仍在迁移中。

- 原 GitHub 仓库和提交历史继续保留，`main` 暂时保持 Electron 实现。
- 重写前的 Electron 快照保存在 [`electron-final`](https://github.com/TaterDoge/vadu/tree/electron-final) Tag。
- [迁移范围与进度](./docs/nsh-migration.md) 记录已实现内容、导航边界与后续验证顺序。
- [NSH 文档索引](./docs/README.md) 维护当前架构、平台 API 与第三方 JS 插件设计；本分支不再保留 Electron 文档副本。

## NSH 工程

`App.tsx` 只负责启动，窗口实现放在 `src/windows/`：

```text
App.tsx                                  # 根组件：托盘、主题、快捷键初始化与设置窗口声明
src/windows/settings/open.ts              # 设置窗口的打开信号与 openSettings / hideSettings
src/windows/settings/SettingsWindow.tsx   # 设置侧栏与内容路由
components/ui/                           # shadcn-nsh 组件
lib/ui/                                  # shadcn-nsh 主题、样式与图标工具
theme.json                               # 深浅配色、语义 token 与强调色色板
src/windows/settings/pages/              # 分类页、服务商配置、外观与快捷键
src/feature/settings/index.ts            # 窗口与翻译业务调用的 Settings 入口
src/feature/settings/store.ts            # 整包读写、串行更新与响应式快照
src/feature/settings/appearance/         # 显示模式、强调色、风格的校验、保存与应用
src/feature/settings/general/            # 翻译窗口位置等通用设置
src/feature/permissions/                 # 辅助功能与屏幕录制权限状态及系统设置入口
src/feature/settings/shortcuts/          # 默认组合、冲突校验、保存重置与全局 / 局内绑定
src/feature/settings/providers/          # Profile 结构、校验、保存排序与地址绑定的密钥
src/feature/settings/prompts/            # 内置规则、模板管理与翻译消息生成
src/tray.ts                              # 原生托盘菜单
src/windows/translate/TranslateWindow.tsx # 翻译浮窗与唤起函数
src/windows/translate/translation-session.ts # 当前窗口的活动请求、结果和取消
src/api/connection.ts                    # 读取 Profile 与地址绑定的凭据
src/api/request.ts                       # Rig 的 NSH fetch 传输、期限与取消
src/api/models.ts                        # 模型列表与健康检测
src/api/translation.ts                   # 注入翻译消息与发送请求
src/api/translation-task.ts              # 翻译事件、请求生命周期与取消
ext/vadu-llm/                            # Rig 处理模型列表、请求和 SSE 响应
ext/vadu-prompt-export/                   # 系统下载目录中的提示词 JSON 文件导出 nshm
ext/vadu-language/                       # 原文语种识别 nshm
ext/vadu-pointer/                        # macOS 鼠标位置、划词选区和辅助功能权限 nshm
ext/vadu-ocr/                            # xcap 冻结全屏与选区裁切、rusto-rs PP-OCRv6 Tiny 基座加韩文、日文识别 nshm
src/feature/ocr/                         # OCR 任务生命周期、结果交付与失败通知
src/windows/ocr/OcrCaptureOverlay.tsx    # 非激活的多屏框选层
```

设置侧栏由本地 `SettingsSidebar` 拼装，内容由 NavStack / NavPage 承载。通用、权限、服务商、外观、快捷键、提示词、备份恢复七个一级分类通过 `replace` 切换，默认通用。键盘用 Tab 移动焦点，Enter 或 Space 激活。全局快捷键调用 `openTranslateWindow()` 聚焦独立翻译窗；开启「快捷键唤起时带入划词内容」后会把当前选区填入原文并翻译。侧栏滚动、缩放与键盘导航由 `App.test.tsx` 覆盖。通用页可设置翻译浮窗居中或出现在鼠标位置。鼠标模式仅支持 macOS。鼠标模式缺少辅助功能权限时，翻译窗直接居中打开并在窗内提示，不弹出设置，也不修改位置偏好。辅助功能与屏幕录制权限统一在权限页检测、请求和打开系统设置。

组件源码由 CLI 写入项目，registry 固定在 v0.18.1。新增通用控件前先查现有组件，按需运行 `bunx --bun shadcn-nsh@0.18.1 add <组件名>`。复制组件的来源与许可见 [NOTICE](./NOTICE)、[shadcn-nsh MIT](./assets/licenses/shadcn-nsh-LICENSE.txt)、[NSH Apache-2.0](./assets/licenses/NSH-LICENSE-APACHE.txt)。

## 菜单栏托盘

启动不显示设置窗口，只通过 NSH `Tray` 显示 Hugeicons `Translate` 托盘图标（macOS 为菜单栏图标）。点击图标展开「打开设置 / 退出 Vadu」菜单；「打开设置」、macOS Dock 的 reopen 事件或翻译浮窗的「打开设置」会创建并聚焦设置窗口。关闭设置窗口只隐藏，不退出应用，重新打开保留当前分类与运行期外观。「退出 Vadu」使用原生 `quit` 角色结束应用。Dock 图标保持不变。设置 → 通用提供「登录时启动」，默认关闭，开关状态直接读取系统登录项；登录项启动保持静默，只显示托盘图标。macOS 需在「系统设置 > 通用 > 登录项」中允许，等待批准期间界面会说明；开发宿主 `nsh run` 无法注册登录项，开关不可用并给出提示。

根组件 `App.tsx` 通过受控窗口实现静默启动。设置窗口声明为 `<Window id="main" open={settingsOpen()} closeOnPress={false} onClosePress={hideSettings}>`，`settingsOpen` 初始为 `false`，首次打开前不挂载设置页内容。托盘、主题与快捷键都在根组件初始化，因此设置窗口未打开时全局快捷键也已可用；根组件同时设置 `Application.setQuitMode('explicit')` 并监听 `reopen`，避免没有窗口时退出。`tests/Tray.test.tsx` 覆盖启动无窗口、reopen 打开、重复关闭隐藏与分类保留；原生菜单栏图标和菜单行为仍需 macOS 实测，headless 不提供托盘菜单驱动。

## 原生主题

设置 → 外观提供 shadcn-nsh v0.18.1 的六种界面风格：NSH Gallery、shadcn/ui、Solid Glass、Apple、Material 和 WinUI 3。默认使用 NSH Gallery，显示模式跟随系统。风格切换即时应用于设置窗口和翻译浮窗，启动时从 `vadu.config` 恢复选择。

- 显示模式和主题色可独立设置。默认色使用当前风格的预设主色，可另选蓝色、翠绿、琥珀、玫红或紫色。琥珀色使用深色前景。
- NSH Gallery 是构建预设，另外五套来自 `themes/`。组件从所选主题读取圆角、材质、字体和焦点反馈。键帽修饰键符号使用 Lucida Grande。Apple 与 WinUI 3 的原生材质由宿主平台决定。

## 配置并开始翻译

1. 在**设置 → 服务商 → 翻译**中新增服务商。按服务商选 **Chat Completions**、**Responses** 或 **Anthropic Messages**，填写名称与含版本路径的接口根地址。OpenAI 使用 `https://api.openai.com/v1`，Anthropic 使用 `https://api.anthropic.com/v1`。兼容网关使用其提供的 Base URL。
2. 填写必填的 API Key，点击**新增服务商**。编辑已有服务商时，文本字段失焦后自动保存，启用开关、API 协议和模型选择立即保存。更换地址须填写新地址的 API Key；校验或保存失败会提示，后续请求继续使用上一次成功保存的配置。点击输入框右侧的眼睛可切换密钥显示。密钥绑定接口地址，以明文保存在本地 NSH Storage 的独立键（`vadu.secret.<profileId>`）中。
3. 点击**选择模型**打开右侧抽屉，在列表中搜索、勾选或取消勾选多个模型，也可手动添加模型 ID。具备连接条件时自动加载模型列表，右上角可刷新。新建服务商时，可在提交前用本次输入的地址和 API Key 获取列表。点击完成后，已选模型逐行显示，高亮星标表示当前默认模型。点击其他模型的星标可将它移到首位。点击减号可逐项移除，移除默认模型后由首个剩余模型接替。翻译浮窗默认使用已启用服务商的首个模型。保存新的默认模型后，已打开的浮窗也会切换到该模型。点击**测试**打开模型检测弹窗，从已获取或已选的模型中选一个进行检测。请求使用已保存的服务商配置和 API Key，进度和结果显示在弹窗内。
4. 首次使用时，在**设置 → 快捷键 → 唤起翻译浮窗**点击键帽，录入一个全局组合键。按该组合打开浮窗。每个已启用的服务商各有一张结果卡片，保存了多个模型的服务商可在卡片标题中切换模型。原文和译文都存在时，切换模型会用当前原文和语种重新翻译该卡片。在原文输入框按 **Enter** 同时请求可用的服务商，按 **Shift+Enter** 换行。源语言默认自动识别；未手动指定目标语言时，原文与第一目标语言相同就用第二目标语言，否则用第一目标语言。自动识别当前覆盖中文、英语、日语、韩语、法语、德语和西班牙语，其余语言可在下拉框搜索后手动选择；中文识别统一按简体处理。翻译期间清空原文或主动关闭浮窗会中止请求。切换到其他窗口使浮窗失焦、或单纯隐藏浮窗，不会中断翻译；重新唤起后可查看仍在流式输出的译文或已完成结果。结果卡片默认展开，点击标题右侧的箭头可收起或展开译文。卡片底部支持复制各自显示的译文。点击原文或译文的扬声器图标开始朗读，再点一次停止；当前朗读服务没有该语言时图标不可用。

翻译浮窗尚未配置翻译服务时，结果区会显示配置说明。点击**前往设置**后，选择**服务商 → 翻译**完成配置。

在**设置 → 提示词**选择标准翻译、自然表达，或**新建提示词**。也可在只读表单中查看完整的内置提示词，点**复制并编辑**创建可修改的副本。提示词查看、编辑和删除确认在右侧面板中完成，矮窗口中可滚动正文，标题和操作按钮留在原位。点击蒙层可关闭面板并丢弃未保存的草稿，操作进行时面板保持打开。在附加系统指令中填写语气或术语偏好，例如「将 workspace 统一译为『工作区』」。用户消息默认只有 `{{input}}`，它会替换为原文。自定义用户消息时须保留一次 `{{input}}`，两个字段都可使用 `{{sourceLanguage}}` 和 `{{targetLanguage}}`。

保存后点击**使用**。下一次手动、划词或 OCR 翻译会采用选中的模板。删除当前提示词时会切回标准翻译。**导出 JSON**会把全部自定义模板保存为 JSON 文件到系统默认下载目录；若文件已存在，会使用带序号的新文件名，不覆盖旧文件。**导入 JSON**会打开系统文件选择器，选择 `.json` 文件后校验并添加模板。

在**设置 → 服务商 → 朗读**中为原文和译文选择同一个朗读服务。切换服务时停止当前播放。

- **有道**是默认服务，适合单词和部分短语，长句可能无法朗读。
- **google、bing 和 baidu** 支持单词和段落，长文本分段顺序播放。
- **系统**在 macOS 本机运行。原文按识别或选择的语种使用对应系统语音，未识别时使用系统默认语音。

使用在线朗读时，点击扬声器才将当前文本发给所选服务。原文语种默认自动识别，也可在浮窗选择；译文按提交翻译时的目标语言朗读。音频随播随取，Bing 的临时音频在片段播完或停止时清理。

Rig 负责三种协议的请求构造与响应解析，NSH `fetch` 按平台网络规则执行请求。Responses 默认发送 `store: false`。Anthropic 的服务商选项可用 `max_tokens` 指定输出上限，默认 8192。网络行为与取消语义见[平台 API](./docs/nsh/native-api.md)。

## 从外部应用翻译

安装 Vadu 后，用系统打开 `vadu://translate?text=<percent-encoded>&target=<language-code>`。Windows 和 Linux 首次使用前先启动一次 Vadu，完成系统注册。链接会启动 Vadu 或复用现有翻译窗口，填入原文并立即提交。再次调用会替换当前待处理或进行中的翻译。

- `text` 必填。用 UTF-8 做 URL 百分号编码，例如 JavaScript 的 `encodeURIComponent(text)`。
- `target` 可选，接受 `src/languages.ts` 中登记的代码，例如 `zh-Hans`、`en`、`ja`。省略或无效时沿用通用设置的第一、第二目标语言逻辑。原文默认自动识别。
- 完整链接（含编码后的原文）最多 16 KiB（16,384 字节）。请在调用前检查长度，NSH 会丢弃超长链接。

在 macOS 的终端运行 `open 'vadu://translate?text=Hello%20world&target=zh-Hans'`。把 `open` 换成 Windows PowerShell 的 `Start-Process` 或 Linux 的 `xdg-open` 即可在对应平台调用。译文显示在 Vadu 浮窗中。

协议由打包后的应用注册，`nsh run` 的 macOS 开发宿主没有应用包，不能接收系统链接。macOS 上先运行 `nsh package --target macos` 生成 `.nsh/out/vadu.app`，启动一次或安装到 `/Applications` 后再打开链接。

Windows 发布包用 `python3 scripts/package-windows.py` 构建，输出 `.nsh/out/vadu-windows.zip`。脚本会补齐 NSH 0.8.1 打包时漏写的协议注册项。

## macOS 划词翻译

在**设置 → 通用 → 划词翻译**开启「划词后显示翻译图标」，并在**设置 → 权限**中授予辅助功能权限。拖选或双击选中文字后，图标出现在选区末尾。首次使用或切换默认目标语言时，排除语言自动设为默认目标语言。识别器不支持该语言时设为「不过滤」。也可手动更改排除语言。最小字符长度默认是 0，可在 0–50 之间调整。

悬停或点击图标会打开翻译窗口并直接提交给已启用的翻译服务商。开启「仅点击图标触发」后，设置窗口隐藏时才显示图标，悬停不会打开翻译窗口。

## 截图 OCR

在**设置 → 快捷键**为「OCR 翻译」或「OCR 复制」录入全局组合键。触发后隐藏 Vadu 的可见窗口，并在快捷键按下时冻结当前所有显示器画面；随后显示带静态画面的非激活选区层。鼠标松开后关闭选区层并立即打开翻译浮窗，再从冻结帧裁切选区，不再重新截屏；裁切期间显示的窗口不会进入截图。设置窗口不会随截图成功、取消或失败自动弹出。xcap 本身负责截图，不提供鼠标框选 UI，因此仍需轻量 overlay；该层不是正常布局窗口。右键或 Esc 取消。OCR 翻译在框选结束时就打开浮窗，原文复制按钮旁显示「正在识别…」，识别后自动翻译。OCR 复制只写入系统剪贴板。

本地 OCR 使用 rusto-rs **PP-OCRv6 Tiny FP32** 基座识别中、英与拉丁文字，并按需加载韩文（PP-OCRv5 Korean）与日文（PP-OCRv4 Japan）识别器。首次识别时需联网下载模型（合计约 30 MB）并缓存至应用数据目录；模型准备与冻结屏幕、框选并行，选区确认后立即开窗，裁切冻结帧与模型准备在后台进行，下载期间不会重新截屏。识别截图只在内存中传递，裁切后立即释放冻结像素，完成后清零 OCR 缓冲，不生成图片缓存或文件。

OCR 使用 Spatial 布局，翻译请求会提示模型保留换行、缩进及列间空白。macOS 屏幕录制授权在**设置 → 权限**中管理；Linux Wayland 的 portal 支持取决于桌面环境。

## 快捷键与配置存储

在**设置 → 快捷键**中，每行末尾的开关显示该项是否开启。全局项可以录入、开关和恢复默认。局内项的键帽和开关均为只读，其中「隐藏翻译浮窗」显示两个 `Esc` 键帽。按 Esc / Tab、失焦、切页或应用退后台会取消录入。设置模块校验键位、已启用项之间的冲突和 NSH 已知的系统保留组合。

已实现的动作由 `src/feature/settings/shortcuts/runtime.ts` 集中声明 action ID、作用域与执行函数，`setupShortcuts` 统一处理配置更新、全局注册与局内焦点边界。翻译窗口不再自行读取快捷键配置或调用 keymap；设置页仅负责录入 UI 与临时捕获。

“唤起翻译浮窗”默认开启、键位为空。录入后立即注册，关闭开关会释放组合，重新开启会沿用已保存的键位。恢复默认会清空键位，保留开关状态。重复按键会聚焦同一浮窗。未固定时，点击其他窗口或切换 Space 使浮窗失焦时会自动隐藏。浮窗聚焦时，350 毫秒内连按两次 `Esc` 可隐藏；macOS 上也可按 `⌘W` 隐藏。下次唤起保留原文，隐藏期间继续翻译。若已将 `⌘W` 分配给其他快捷键，优先使用已保存的绑定。设置窗口隐藏后快捷键仍有效。录入期间暂停全局与局内动作，取消后恢复，根组件卸载时统一清理绑定。全局项显示实际注册状态。注册失败会保留已保存的组合，可换键或释放占用后重新开启。

使用 Rift 管理虚拟工作区时，可将翻译窗排除在工作区分配之外。在 `~/.config/rift/config.toml` 的 `virtual_workspaces.app_rules` 中添加以下规则，匹配 NSH 开发宿主中的翻译窗标题。

```toml
{ app_name = "nsh", title_regex = "^vadu 翻译$", manage = false },
```

执行 `rift-cli execute config reload` 后重开 vadu，使翻译窗使用新标题。

“浮窗内打开设置”默认 `mod+,`（macOS 为 Command + 逗号），仅翻译窗口聚焦时生效；显示并聚焦原设置窗口，保留当前分类，也可恢复隐藏或最小化的设置窗口。翻译窗失焦、隐藏或关闭时解绑。

“浮窗内切换固定窗口”默认 `mod+p`（macOS 为 `⌘P`），也可点击浮窗工具栏的图钉。固定后窗口置顶，切换到其他应用仍保持可见。再次触发即取消固定，恢复失焦自动隐藏。关闭后重新打开默认未固定。

普通配置集中保存在 NSH Storage 的 `vadu.config`，文档包含 `settings` 和 `profiles`。只支持当前配置结构；缺失或不符合结构的数据会按默认配置初始化并写回，不自动迁移旧版格式。NSH 后台写盘，保存返回不等于已 fsync。后续整包备份复用业务文档，不复制底层 Storage，不含密钥；当前尚无导入 / 导出功能。格式、路径、扩展方式与恢复确认流程见 [配置存储设计](./docs/nsh/storage.md)。

Settings 通过同一队列提交各模块的修改，翻译服务商密钥独立存储。`nsh` CLI 负责构建平台宿主和打包应用。Rig 0.47.2 需要 Rust 1.97.1 或更新版本。[Rig 许可](./assets/licenses/Rig-LICENSE.txt)

界面图标使用 `lucide` 和 shadcn-nsh 的 Icon。健康检测期间，按钮显示 Spinner，并遵循系统的减少动态效果设置。原生托盘直接加载 [Hugeicons Translate SVG](./assets/tray-translate.svg)，无需图标生成器。许可见 [Lucide](./assets/licenses/Lucide-LICENSE.txt) 与 [Hugeicons](./assets/licenses/Hugeicons-LICENSE.txt)。

```sh
bun install --frozen-lockfile # 安装依赖
nsh run                       # 启动本机开发宿主
nsh check                     # 检查 TS/TSX 类型
nsh test                      # 运行单元与 headless 交互测试
nsh package --target macos    # 默认输出到 .nsh/out/
```
