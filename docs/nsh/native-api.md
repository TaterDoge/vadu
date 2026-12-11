# NSH 平台 API 与任务契约

> 已实现设置、翻译任务、macOS 系统朗读、四种在线朗读与本地 OCR。可配置 TTS Profile 和第三方插件 API 属于目标设计。

## 1. 边界与类型来源

`src/feature/settings/index.ts` 组合各设置模块的命令。`src/feature/settings/store.ts` 统一读写普通配置，`providers/` 管理 Profile 校验及独立的 API Key。`src/api/` 将 Profile 和业务请求交给 `ext/vadu-llm`。Rig 构造协议请求、解析 JSON 和 SSE，HTTP 传输由 NSH `fetch` 执行。

## 2. API 按职责分组

| 模块                 | 状态与调用语义                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Translation（TS）    | 已实现。`start(input, onEvent)` 受理并登记回调，`cancel(requestId)` 取消翻译                                                                           |
| 服务商请求（TS）     | 已实现。`listModels` 查询已保存服务商，`listModelsDraft` 查询已确认的草稿地址，`checkModel` 对当前模型发起对话。三种协议均通过 Rig 与 NSH `fetch` 执行 |
| Settings（TS）       | 已实现。校验和保存外观、通用、快捷键、朗读、提示词与服务商 Profile，通过同一队列读取、保存与清除地址绑定的 API Key                                     |
| Pointer（nshm）      | 已实现。读取 macOS 鼠标位置，检测并请求辅助功能权限                                                                                                    |
| Selection（nshm）    | 已实现。返回 macOS 前台应用的有效选区、末字符范围和鼠标松开点                                                                                          |
| Ocr（nshm）          | 已实现。xcap 区域截图与 rusto-rs Spatial OCR；PP-OCRv6 Tiny FP32 基座加韩文、日文识别器                                                                |
| PromptExport（nshm） | 已实现。将提示词 JSON 安全写入系统下载目录，不接受目标路径，已有文件不覆盖                                                                             |
| Tts                  | 设计。返回一次音频结果，支持取消                                                                                                                       |
| Plugins              | 设计。安装用户插件、确认权限、启停与卸载                                                                                                               |

窗口和快捷键调用 NSH 提供的平台接口。

- `PromptExport.write(json): Promise<string>` 将提示词 JSON 写入系统默认下载目录并返回文件名。目标文件已存在时加序号生成新文件，不覆盖已有文件；下载目录不可用或保存失败时拒绝。

### 已实现的 Settings

- `Settings.load(): Promise<AppSettings>` 共享首次配置加载，加载成功后复用已发布的响应式快照。失败后可再次调用。
- `Settings.read(): Promise<AppSettings>` 等候已排队的更新后读取。缺键时先保存各模块的默认配置，再发布快照。已有配置直接校验读取。
- `Settings.setAppearance(patch: Partial<AppearanceSettings>): Promise<AppSettings>` 合并本次修改的显示模式、强调色或风格，校验后串行提交。
- `Settings.saveTranslationPrompt(draft, id?)` 保存或更新自定义模板。`selectTranslationPrompt(id)` 指定当前模板；`removeTranslationPrompt(id)` 删除自定义模板，若它正在使用则同时恢复标准翻译。`importTranslationPrompts(json)` 校验整批文本后追加模板。提示词页使用 NSH 原生文件选择器选取单个 `.json` 导入；导出将全部自定义模板写入系统默认下载目录，文件名冲突时自动添加序号且不覆盖。校验或存储失败时继续使用上次保存的设置。
- `Settings.setShortcut(id: string, keystroke: string | null)` 校验并保存全局项的键位，`null` 表示未绑定。
- `Settings.resetShortcut(id)` 清空全局键位，保留开关状态。
- `Settings.setShortcutEnabled(id, enabled)` 保存全局项的开关，开启前检查冲突。这三个命令均返回 `Promise<AppSettings>`，修改局内项会以 `INVALID_CONFIG` 拒绝。
- `Settings.readProfile(id: string)` 等候已排队的写入并从最新配置读取指定 Profile。
- `Settings.readProfileKey(id, baseUrl)` 在同一队列中核对已保存的 Profile 地址并读取匹配的密钥。缺少匹配密钥时返回 `null`。
- `Settings.current(): AppSettings | null`：最近一次成功读取或保存的响应式快照，供外观主题、快捷键注册与翻译浮窗观察。启动前为 `null`。
- `Settings.saveProfile(id, changes, create, key?)` 在队列内将字段修改合并到最新 Profile，返回校验后的 Profile。新建或更换地址必须提供新的 API Key，其他字段修改不读写密钥。配置和密钥均修改时，先写入密钥，再提交普通配置；普通配置写入失败时尝试恢复原来的密钥记录。
- `Settings.removeProfile(id)` 移除独立密钥并提交配置，配置提交失败时尝试恢复原密钥记录。删除、排序和凭据操作共用同一队列。
- `captureShortcutKeys(): string[]`：生成录入临时组合表，排除 NSH 已知保留键及取消 / 移焦键。

可预期错误以 `SettingsError` 拒绝，带安全的 `code` / `message`；错误码包括 `INVALID_CONFIG`、`SHORTCUT_CONFLICT` 和 `STORAGE_FULL`。页面仍捕获意外 Promise 拒绝，只显示通用安全提示。

`ext/vadu-pointer` 的 `Pointer.position()` 在 macOS 通过 `device_query` 读取屏幕坐标点。未授权、坐标不可用或平台不支持时返回 `null`。项目的 Cargo 补丁在 `readmouse` 创建系统事件失败时返回专用坐标标记，`vadu-pointer` 将其转换为 `null`。`Pointer.accessibilityGranted()` 只检测辅助功能权限，`Pointer.requestAccessibility()` 由用户点击授权时调用。

`ext/vadu-pointer` 的 `Selection` 用 macOS 只读鼠标事件监听触发后台 AX 查询。`start()` 检查已有授权并启动监听。`current()` 返回有效选区的缓存，`take(id)` 复核授权、来源和选区 ID 后取得并清除缓存，`stop()` 停止监听并清除缓存。鼠标拖选或多击后的有效文本最多 12,000 个 UTF‑16 单元，缓存最多保留 5 秒。外部点击、滚动或前台来源变化会使缓存失效。末字符范围不可用时使用鼠标松开位置。原文只在内存保留，读取选区时不会操作剪贴板。

鼠标模式下确认缺权限时，翻译窗直接居中并在窗内提示，不打开设置或改写位置偏好。已授权但坐标不可用时居中，不显示缺权限提示。权限页在设置窗重新聚焦时刷新权限，并区分未授权、检测失败和请求失败。`nsh.json` 的 `openUrl` 仅允许 `x-apple.systempreferences`，用于打开对应系统设置。

`nsh.Storage` 提供持久化，`nsh.keymap` 提供语法解析、平台标签及窗口内临时录入。`nsh/desktop.GlobalShortcut.register(shortcut, onPress): Promise<boolean>` 用于真正的系统全局注册；它不是配置存储或录入 API。`src/feature/settings/shortcuts/runtime.ts` 仅在全局项开启且有键位时注册翻译浮窗动作。系统返回 `false` 或拒绝 Promise 时展示失败，不把保存成功当作注册成功。录入期间暂停，关闭开关、换绑、清空键位和根组件卸载时通过 `unregister` 清理。同一系统组合等待前一轮异步注册和清理结束后再绑定。同一模块通过 `nsh.keymap.bind` 绑定打开设置和固定窗口两个局内动作，仅可见且聚焦时启用，失焦、隐藏与关闭时清理；组合来自已校验的 `Settings.current()`，不使用 GlobalShortcut 注册。图钉和局内快捷键共用置顶动作，通过 `WindowRef.set({ level })` 切换窗口层级。存储格式、队列边界、后台写盘限制与后续备份设计见[配置存储](./storage.md)。

## 3. 结构化业务错误

业务错误包含 `code`、`message` 和 `retryable`。翻译受理返回 `ApiError` 或 `null`。请求失败以 `SettingsError` 或 `ProviderRequestError` 拒绝。异步翻译在终态事件的 `error` 字段返回安全错误。UI 捕获意外 Promise 拒绝并展示通用提示。OCR 原生错误以稳定错误码映射为安全通知；TTS 草案使用带 `ok` 标签的 `NativeResult<T>`。

| ErrorCode            | 含义                               |
| -------------------- | ---------------------------------- |
| AUTH_FAILED          | 凭据缺失或服务端拒绝认证           |
| RATE_LIMITED         | 服务限流                           |
| NETWORK              | 网络不可达或连接失败               |
| TIMEOUT              | 宿主期限到达                       |
| INVALID_CONFIG       | 输入、配置或 Profile 引用不合法    |
| UNSUPPORTED_LANGUAGE | 能力不支持该语言                   |
| PERMISSION_DENIED    | 插件、端点或系统能力未获授权       |
| PLUGIN_LOAD_FAILED   | 插件校验或初始化失败               |
| PLUGIN_CRASH         | 插件异常退出或资源超限             |
| ABORTED              | 一次性任务被取消或运行环境正在退出 |
| INTERNAL             | 其余宿主内部失败                   |

`message` 只能包含安全、可行动的信息，不回传原始上游正文、请求头或密钥。`retryable` 由核心决定，只提示用户可重试，不代表自动重试。插件错误码也以本表为准。

## 4. 翻译：受理、增量、终态

`start` 接收 `requestId`、`profileId`、所选模型 ID `model`、`text`、可选的源语言 `source` 和目标语言 `target`。`source` 省略或为 `auto` 时由翻译指令按原文处理；显式传入时使用同一语言代码。翻译请求使用所选模板渲染原文，语言代码与 Google 翻译的 NMT 列表一致（`languages.ts` 共 188 项，含 `zh-Hans`、`zh-Hant`），源语言另支持 `auto`。回调按 `requestId` 接收增量及终态。

### 开始

1. 工作台为每张可用服务商卡片生成新的 `requestId`，建立各自的视图状态，再并行调用 `start`。
2. `start` 同步校验输入并登记任务。拒绝受理时返回 `ApiError`，受理成功返回 `null`。
3. 任务异步读取 Profile，确认已启用且包含请求指定的模型 ID，再读取绑定该地址的最新已保存密钥。缺少密钥时返回 `AUTH_FAILED` 并中止请求。每次翻译携带该密钥，由服务端认证。增量和终态由该请求的回调发送。

活动请求 ID 不得重复；重复请求返回 `INVALID_CONFIG`，不覆盖原任务。UI 不复用历史 ID。核心不得在调用期间重新选择 Profile 或让其他页面草稿替换本次配置。

每次翻译开始时取当前已保存的提示词。「标准翻译」使用陪读蛙的系统指令和用户消息模板，系统指令要求仅输出译文、保留段落数和格式、按译文语序安置 HTML 标签，并原样保留无需翻译的内容。「自然表达」沿用同一用户消息模板和翻译规则，并要求按目标语言的习惯调整措辞和语序，保留原意、语气和术语。模板预览与请求渲染使用同一份定义。Vadu 的共用系统指令指定目标语言、要求仅翻译原文并输出译文，并保留输入的空间排版（换行、缩进与列间空白）。所选模板的系统指令放在这些规则之后。系统指令和用户消息均可使用 `{{sourceLanguage}}`、`{{targetLanguage}}`；源语言未知时前者替换为 `auto-detected language`。用户消息必须包含一次 `{{input}}`，替换时按字面插入原文。用户消息模板围绕原文添加文字时，系统指令要求仅翻译原文段落。模板编辑与切换从下一次翻译起生效。

### 事件

正常顺序为零到多个 `delta`，再到一个 `done`、`error` 或 `cancelled`。同一任务的事件有序，至多一个终态；回调仍有效时，受理的任务最终必须结束，不能永久挂起。

- `delta.text` 是增量片段，UI 追加展示。
- `done.text` 是完整权威结果，UI 用它校正最终文本，不能再追加一次。
- 核心只回调发起方，不向全部窗口广播翻译内容。
- 发生错误时保留已显示文本并标注失败，不把部分结果伪装为成功。
- 终态后释放任务、回调、网络流与取消资源；迟到结果不得产生第二终态。

### 取消与生命周期

- UI 取消时立即停止更新并保留已显示文本。`cancel` 通过该请求的 `AbortController` 中止 `fetch` 并释放 reader。
- `cancel` 可重复调用，已结束的请求不会再次触发事件。任务登记后即可取消，包括 `fetch` 发出前。
- 取消与完成竞速时，只允许先提交的终态生效；UI 已取消的视图不被迟到 `done` 覆盖。
- 工作台隐藏或失焦不影响已受理的翻译请求；浮窗保持挂载，流式结果在后台继续更新，重新唤起后可查看结果。清空原文、主动取消、关闭工作台或组件卸载会取消活动请求。停用或移除服务商时取消对应卡片的请求。应用退出时释放 engine 和剩余任务。

### 内置朗读

「设置 → 服务商 → 朗读」由 `Settings.setSpeechProvider(provider)` 保存原文和译文共用的朗读服务。默认服务为 `youdao`。原文语种默认自动识别，译文使用该轮翻译的目标语言。

- `system` 适用于 macOS。`nsh.json` 授权启动 `/usr/bin/say`，文本通过标准输入传入。原文按识别或选择的语种使用对应系统语音，未识别时使用系统默认语音。
- `google`、`baidu` 和 `youdao` 通过固定 HTTPS 地址将文本和语种提交给所选网页接口，由 NSH `AudioPlayer` 使用 `audio` 和 `network` 权限播放。`languages.ts` 只登记实测可用的语种：Google 66 种、Bing 65 种、有道 36 种、百度 6 种（中、英、日、韩、乌克兰语），未登记的语言在浮窗里禁用朗读。Google、百度和有道每段分别至多 180、400 和 600 个 UTF-16 代码单元。百度使用 `zh` 语音朗读简体和繁体中文。有道使用网页签名接口 `pronounce/base`，支持单词和长句。
- `bing` 每次朗读时从 Bing 翻译网页取得会话参数，按语种生成 SSML，POST 获取 MP3。每段至多 1000 个 UTF-16 代码单元。适配器限制响应体大小并将取消传给 NSH `fetch`。播放器读取应用数据目录下 `speech` 中的当前片段，播完或停止后删除该文件。进程异常退出时可能残留临时片段。

原文语种由 `ext/vadu-language` 的 lingua 自动识别。自动模式在停止输入 200 毫秒后更新结果。提交时复用当前文本的结果，尚未识别则立即识别。自动模式支持中文、英语、日语、韩语、法语、德语和西班牙语；最高置信度低于 0.5 时不采用该结果，含拉丁字母的文本按英语回退以保证朗读可用，其余情况返回 null，翻译不指定源语言，在线朗读需手动选择支持的源语言。lingua 当前不区分简繁，中文按 `zh-Hans` 处理。

下一段在上一段播放结束后请求。重复朗读时重新获取音频。网页端的可用性受上游变更影响。

浮窗一次只朗读一段文本。再次点击同一按钮停止朗读，点击另一段则切换。编辑原文或更改源语言时停止原文朗读。折叠或移除结果卡片、清除译文时停止对应译文朗读。清空、开始新一轮翻译、切换朗读服务、隐藏或关闭浮窗时释放当前播放资源。朗读失败时工具栏显示提示，再次点击会用所选服务重试。

## 5. OCR 与 TTS Profile

OCR 已实现：本地使用 xcap 截取选区，rusto-rs PP-OCRv6 Tiny FP32 基座加韩文、日文识别器识别。TTS Profile 仍是目标设计。

### 已实现：本地 OCR（`ext/vadu-ocr`）

| 入口         | 签名                                                                                                          | 契约                                                                                                                                                                                                                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 模型准备     | `Ocr.prepare(cacheDir, requestId): Promise<void>`                                                             | 准备 PP-OCRv6 Tiny FP32 基座与韩文、日文识别器；首次使用自动下载模型并缓存到应用数据目录。与屏幕冻结、框选并行准备，识别在模型就绪后开始。                                                                                                                                                             |
| 识别         | `Ocr.recognize(cacheDir, imagePng, requestId): Promise<string>`                                               | 内存 PNG 解码为 RGB 后送入 rusto-rs；每张图检测、裁切一次，各识别器复用裁图。基座结果没有汉字时直接采用，否则依次尝试韩文、日文识别器，出现置信度不低于 0.9 的谚文或假名时采用对应识别器；语言识别器不可用时退回基座。胜出结果排为 Spatial 文本后返回，不重复推理。PNG 与 RGB 缓冲区清零，不写入磁盘。 |
| 取消         | `Ocr.cancel(requestId): boolean`                                                                              | 任务存在时置位取消标记并返回 `true`；推理中的迟到结果由 TS 任务代际检查丢弃。初始化下载期间无法中断底层下载，取消会终止选区或丢弃迟到截图，不开始推理。                                                                                                                                                |
| 冻结截图     | `ScreenCapture.freeze(): Promise<FrozenCapture>`                                                              | 快捷键触发时抓取所有显示器并编码为遮罩图片，同时保留原生 RGBA 像素供裁切。多屏先全部抓取再编码，避免显示器之间出现时间差。macOS 抓取期间临时将应用窗口设为不可共享，完成后恢复原状态。同一时间只保留最近一次冻结。                                                                                     |
| 裁切冻结帧   | `ScreenCapture.cropFrozen(id, region): Promise<CaptureOutput>`                                                | 只从冻结帧裁切并合成选区，不读取当前屏幕；坐标为屏幕点，多屏区域按显示器交集合成，超过 40,000,000 像素或 32 MiB PNG 时拒绝。冻结帧使用后立即释放并清零。                                                                                                                                               |
| 释放冻结帧   | `ScreenCapture.releaseFrozen(id): boolean`                                                                    | 取消、选区无效或失败时丢弃未使用的冻结帧，释放截图像素。                                                                                                                                                                                                                                               |
| 屏幕录制权限 | `ScreenCapture.screenRecordingGranted(): boolean`、`ScreenCapture.requestScreenRecording(): Promise<boolean>` | macOS 使用 `CGPreflightScreenCaptureAccess` / `CGRequestScreenCaptureAccess`；其他平台恒为 `true`。                                                                                                                                                                                                    |

OCR 始终按 Spatial 格式交付识别文本。翻译窗口收到布局提示，尽量保留行列、缩进和空白；复制动作同样交付该文本。

错误只返回安全文案与稳定错误码，不含模型路径、截图或 OCR 文本：`ERR_VADU_OCR_CANCELLED`、`ERR_VADU_OCR_BUSY`、`ERR_VADU_OCR_INVALID_REQUEST`、`ERR_VADU_OCR_MODELS_UNAVAILABLE`、`ERR_VADU_OCR_INVALID_IMAGE`、`ERR_VADU_OCR_INFERENCE_FAILED`、`ERR_VADU_OCR_CAPTURE_*`。

### 编排与授权

`src/feature/ocr/runtime.ts` 并行启动选区和模型准备。选择层是透明、非激活、不可聚焦的 overlay；快捷键触发后先隐藏 Vadu 窗口并冻结所有显示器，选区层展示这张静态画面。鼠标松开后先关闭 overlay 并通过截图回调打开翻译窗口显示识别状态，再从冻结帧裁切选区；裁切与模型准备不阻塞开窗，裁切期间显示的窗口不会进入截图。macOS 冻结时暂时将应用窗口设为不可共享，抓取后恢复原状态。截图成功、取消或失败后，设置窗口保持隐藏，其他窗口仅恢复本次为取图而隐藏的窗口。模型只缓存于 `${dataDir}/ocr-models/rusto/`；冻结帧的原生像素在裁切、取消或失败时清零，OCR 的 PNG 与 RGB 缓冲在识别完成或取消时清零。忙碌时重复触发忽略；取消、应用退出或推理完成后释放图像与任务状态。识别成功后将结果交付到已打开窗口；关闭、隐藏窗口或编辑原文都会取消识别。

macOS 屏幕录制权限与辅助功能权限相互独立；设置 → 权限页提供权限检测、请求与系统设置入口。Linux X11 由 xcap 截图；Wayland 依赖桌面 portal，具体支持范围仍待实机验证。rusto-rs 模型首次使用时需要联网下载，缓存后可离线运行。OCR 截图不会上传云端。

### TTS Profile 的目标设计

TTS 仍按下列目标设计实现，带 `requestId` 和 `profileId`，遵守与翻译相同的配置快照、授权、宿主期限、取消传播和旧结果过滤规则，但不强套文本增量事件：

| 能力 | 业务输入                         | 业务结果                                                |
| ---- | -------------------------------- | ------------------------------------------------------- |
| TTS  | 文本；声音等服务配置来自 Profile | `NativeResult<{ audio: Uint8Array; mimeType: string }>` |

取消后一次性调用以 `ABORTED` 结束；不再发送翻译的 `cancelled` 事件。一次性入口必须先登记任务，再交给异步工作，确保调用返回 Promise 后 `cancel` 已能找到任务。若 NSH 绑定无法保证该顺序，先调整为显式受理 API 并同步本文；不能等完整结果返回后才补发取消。

音频是业务字节，不把浏览器 Blob、HTML audio 或磁盘路径当作 NSH 契约。跨绑定的二进制表达、输入 / 输出大小、媒体类型与播放资源释放，需在对应切片中确定并测试后开放能力。

## 6. 输入、凭据与授权

vadu 仅发布桌面版，内置服务商连接不再按操作系统分支。

- 翻译 UI 调用传入 `profileId` 和该 Profile 已保存的模型 ID。当前 OCR 只在本机运行，无需 Profile；未来 TTS 调用沿用 `profileId`。核心从 Profile 得到插件与权限，拒绝任意插件路径、临时 config 或已保存密钥覆写。
- 核心验证对象形状、字段类型、非空文本、语言与当前 kind；文本上限 50,000、Profile 名称上限 100、URL 上限 2,000 个 Unicode 码点。这些是业务限制，不是 NSH 框架限制。
- 插件输出和外部网络响应同样是不可信输入，需要体积限制、类型检查与安全错误归一。
- 内置适配只请求已保存、或设置页当前输入且绑定了本次密钥的 HTTP(S) 地址，拒绝重定向。地址由用户自行填写，连接前不再弹窗确认。第三方插件的独立来源授权见[插件规范](./plugin-spec.md)。
- 插件安装与备份文件选择由宿主控制；UI 不可传任意路径覆盖应用文件。安装包内容与路径仍需校验。
- 设置页聚焦时通过 `Settings.readProfileKey(profileId, baseUrl)` 读取与当前接口地址匹配的 API Key，作为密码输入框的实际值。默认按字符掩码显示，眼睛按钮只切换掩码。API Key 必填。已有服务商的密钥在输入区域失焦时保存，空值会提示重新填写，不会删除旧密钥。更换地址与新密钥一起提交，确认删除服务商时清除其密钥。API Key 以明文存在 NSH Storage，与普通配置同一 `storage.json`，但使用独立键。
- `listModelsDraft(protocol, baseUrl, key)` 仅使用本次输入的非空密钥查询模型。为某个地址输入的草稿密钥会在改址时清空。新建时也可先填密钥，再输入地址；首个使用该密钥的地址成为其边界。查询过程不写配置、密钥或日志。
- `checkModel(profileId, model)` 使用已保存 Profile 的地址和绑定凭据。检测弹窗每次检测一个模型，可从服务商返回的模型或草稿已选的模型中选择。关闭检测弹窗会中止当前请求，关闭模型抽屉会中止模型列表请求。设置窗口隐藏、关闭或编辑器卸载时也会中止模型请求。

三种协议均查询 `/models`。Chat Completions 与 Responses 使用 Bearer 凭据和配置的 Base URL。Anthropic Messages 使用 `x-api-key` 和 `anthropic-version`，由 Rig 在根地址下生成 `/v1/models` 和 `/v1/messages`，并处理 Anthropic 模型列表分页。流式翻译只转发 Rig 的文本增量，按协议终态校验是否成功。

### NSH 网络行为

- 翻译服务商请求使用 `redirect: "manual"`，拒绝 3xx。每次模型列表或健康检测请求的总期限为 25 秒，累计响应上限 1 MiB。翻译总期限 120 秒，等待响应头或下一块最多 25 秒，响应上限 2 MiB。连接建立由 NSH 后端管理，计入对应请求期限。
- NSH 0.6.1 的 macOS 后端使用系统代理。发送请求时设置 `credentials: "omit"`，本地探针仍观察到 NSURLSession 复用同源 Cookie。Windows / Linux 后端读取环境代理，阻塞读取期间可能延后断连。取消后应用立即丢弃迟到数据。

## 7. 验证清单

先用可控假插件 / 假 HTTP 服务验证，测试不依赖真实厂商或真实密钥：

- 正常增量、无增量直接结束、`done.text` 校正与唯一终态。
- 参数拒绝、重复 ID、禁用 / 不存在的 Profile、kind 不匹配、并发请求互不串结果。
- 受理前取消、流中取消、取消与完成竞速、插件忽略取消、关窗与卸载清理。
- 受理后超时 / 崩溃一定结束；任务表、回调与上游连接无泄漏。
- 结构化错误码和安全提示正确到达 UI，未知异常显示通用提示。
- 测试鼠标模式缺权限时直接居中、不打开设置且保留偏好，以及坐标不可用时的居中降级。另验证授权后左上角与指针对齐、首次定位与恢复一致、重新聚焦后刷新权限。
- 划词配置和浮标使用测试选区验证。macOS 原生宿主已验证浮标定位和悬停。跨应用烟测用独立的 `NSTextView` 验证了双击时读取原文和字符范围。不同应用的 AX 兼容性与真实多屏定位仍需验证。
- OCR / TTS 的取消、二进制边界和资源释放，不仅验证 happy path。

应用检查使用 `nsh check` 与 `nsh test`；涉及插件加载、网络或动态执行的能力，还必须验证发布构建，不能仅凭开发模式通过。
