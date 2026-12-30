# Vadu 架构

[App.tsx](../App.tsx) 设置显式退出模式，初始化托盘、主题、快捷键和划词监听，处理系统重新打开应用与 `vadu://` 链接事件。NSH 管理桌面窗口和系统接口，TypeScript 组织业务流程，Rust 模块处理语言识别、模型协议、截图识别、指针定位和备份文件保存。

## 窗口与输入

设置窗口由 [settings/open.ts](../src/windows/settings/open.ts) 控制显示和聚焦。macOS 安装版独立使用本机 Storage 键 `vadu.macOnboarding`。缺失时首次普通启动自动展示引导，展示后记录 `pending`，完成或跳过写入 `done`。从链接启动时优先打开翻译浮窗，保留首次展示机会。中途退出后静默启动，用户可从菜单栏继续。其他构建首次创建配置时展示引导，由 `general.onboardingPending` 控制。[SettingsWindow](../src/windows/settings/SettingsWindow.tsx) 根据引导状态切换全窗引导与侧栏设置。引导按平台生成“权限（仅支持的平台）→全局快捷键→配置翻译服务”步骤，最后一步复用服务商工作区，至少启用一个带模型的翻译服务商才能完成。权限步骤和备份文件对话框共用 `holdSettingsFocus`，暂停失焦隐藏并临时使用普通层级，最后一次释放后恢复浮动层级。macOS 设置窗口保留隐藏的原生标题栏，让文件面板附属于设置窗口，关闭时由系统把焦点交回父窗。关闭设置时隐藏窗口，保留当前分类。macOS 的聚焦搜索与程序坞共用 `reopen` 事件，均不打开设置。其他平台延迟处理 `reopen`，避免设置窗口覆盖链接唤起的翻译浮窗。

引导和权限页按权限 ID 共用本机 Storage 请求记录。安装版使用 `vadu.permissionRequested.<id>`，开发宿主使用 `vadu.devPermissionRequested.<id>`。值 `1` 仅表示发起过请求，实际授权状态始终由系统检测。

跨窗口调度集中在 `src/app/`。设置页通过[快捷键状态](../src/feature/settings/shortcuts/state.ts)读取注册结果并控制录入期间的暂停。

[快捷键管理器](../src/app/shortcuts.ts) 在配置加载后注册全局动作。浮窗内的操作只在浮窗聚焦时生效。录入组合键期间暂停绑定，结束后恢复。保存的键位和系统实际注册结果分别维护。

[浮窗入口](../src/windows/translate/open.tsx) 负责创建或复用窗口。划词浮标在提交前复核选区和权限。[链接入口](../src/windows/translate/url.ts) 只接受主机为 `translate`、路径为空或 `/`、不含用户名和密码的 `vadu` 链接。外部调用可指定原文和目标语言，服务商和模型由应用配置决定。

[划词监听](../ext/vadu-pointer/src/selection.rs)使用 macOS CGEventTap、Windows 低级鼠标钩子和 X11 XInput2 识别拖选或双击。松手时记录位置，后台等待 50 毫秒后读取选区。macOS 和 Windows 通过 `on-selected-text` 读取，禁用模拟复制。X11 通过 XFixes 确认本次动作更新了 PRIMARY。快照保留 5 秒，新动作、切换应用和停止监听都会使它失效。[浮标](../src/windows/selection/SelectionIcon.tsx)每 100 毫秒查看一次快照，只在出现新动作编号时定位。提交前复核选中文字。快捷键单独读取当前选区，不依赖浮标。

鼠标定位和划词共用[屏幕坐标换算](../src/feature/permissions/accessibility.ts)。macOS 直接使用屏幕点，Windows 按显示器标识将屏内物理像素换算到 NSH 逻辑坐标，X11 使用根窗口像素与 GTK 缩放。NSH 0.11.1 的 GTK 4 宿主忽略窗口位置，[X11 适配](../ext/vadu-pointer/src/x11.rs)只移动本进程的翻译窗口和浮标。Wayland 不启用全局鼠标定位和划词监听。

[语言识别模块](../ext/vadu-language/src/) 在本机判定中、英、法、德、日、韩、西七种语言，供自动翻译、划词排除和朗读共用。macOS 按 Unicode 文字系统识别中日韩文字，混排时比较中日韩字符数与拉丁词数。拉丁语种由系统 `NLLanguageRecognizer` 区分。其他平台使用 `lingua`。纯汉字和繁体中文都返回 `zh-Hans`。浮窗只读显示原文识别状态，文本变更后延迟 200 毫秒识别。提前提交时同步识别并缓存结果。

## 模型能力与请求参数

[模型目录](../src/feature/models/catalog.ts) 首次使用时解析随包发布的 models.dev 快照。能力始终按实际模型 ID 查询，优先查询完整 ID，再查忽略大小写的 ID 和目录中的规范 ID，不按 URL、模型名前缀或多数票猜测。目录只辅助选择参数，服务商实时列表仍决定模型是否可用。

`settings.general.thinkingStrategy` 取 `auto`（默认）或 `default`。请求与凭据使用同一份配置快照。[参数适配](../src/api/model-options.ts) 在全局开关开启时按完整模型 ID 查找 `profiles[].modelThinking`。未单独配置时默认组合发送五种关闭参数，包括目录未收录的模型。映射只保存非默认选择。队列从最新配置中更新单个模型的键，已保存服务商的下拉框跟随提交结果。新建草稿在调整模型列表时清理被移除的键。重排不影响设置。选择 `auto` 时仅在目录候选预设一致时注入，`default` 跳过注入，其余值按用户指定的等级或格式生成。

手写思考字段（含 `extra_body.google.thinking_config`）优先于所有预设。原句分析跳过自动思考控制。原始高级 JSON 与预设分别传给 Rust，由 Rig 递归合并，手填值优先，保留 64 位整数和推理摘要，结果不回写配置。目录候选一致明确不支持温度或结构化输出时省略对应字段。Messages 自动匹配优先 `thinking.type = disabled`，仅有等级可选时需明确支持 `output_config.effort = low`。手填 `top_p` 或启用 `adaptive`、`enabled` 思考时，Messages 省略应用温度。

## 翻译任务

1. [翻译工作区](../src/windows/translate/translation-workspace.ts) 协调原文输入、语言选择和翻译提交。窗口就绪后手动提交直接执行，外部入口和初始化期间的提交通过 `submission` 暂存，窗口可见且配置加载结束后消费最新请求。每个已启用的服务商对应一个[翻译会话](../src/app/translation-session.ts)，独立维护模型、输出和请求状态。配置不完整的卡片显示原因并跳过请求。
2. [Translation.start](../src/api/translation-task.ts) 校验语种、原文和请求 ID。校验失败直接返回错误。受理后按 `requestId` 分发普通翻译的 `delta` 或词典的 `dictionary` 字段快照，最后只发送一次 `done`、`error` 或 `cancelled`。
3. [translation.ts](../src/api/translation.ts) 组织翻译请求，[connection.ts](../src/api/connection.ts) 在同一次配置队列操作中读取服务商及其地址绑定的凭据。翻译、分类和模型检查通过 [completion.ts](../src/api/completion.ts) 统一传入模型参数和增量回调。[vadu-llm](../ext/vadu-llm/) 通过 Rig 处理服务商协议，[request.ts](../src/api/request.ts) 用 NSH `fetch` 传输请求并处理超时与中止。

浮窗提交、重新生成和切换模型时读取 `dictionary.automatic`。该设置默认开启。工作区[检查原文结构](../src/feature/dictionary/lookup.ts)时忽略首尾空白。正文含换行符或以列表标记和空白开头时，工作区直接提交 `translate` 请求，保留原文排版。其他输入由[会话集合](../src/windows/translate/hooks/use-translation-sessions.ts)按本次提交的配置和参与者决定模式。

若设置了工具模型，[分类请求](../src/api/classify.ts)在分发前将完整原文发送一次，只接受仅含 `action` 的 JSON 对象，取值为 `dictionary` 或 `translate`。分类耗时上限 2 秒，累计输出上限 1 KiB，不重试。等待期间，停止、移除或替换卡片会使其退出本批次，最后一张卡片退出时中止分类。分类成功后只向仍参与的会话分发相同模式。单卡重新生成和切换模型另起一次单卡提交。

未配置工具模型、授权失效或分类失败时，仍参与的会话使用 `auto` 请求，各模型独立判断。[自动模式解析器](../src/feature/dictionary/automatic.ts) 读取 JSON 对象的唯一字段 `result`。字符串逐段解码为译文，词条对象交给词典解析器，收到首个字段快照时切换到词典卡片。关闭自动查词后仅提交 `translate` 请求，直接显示流式译文。

每次提交时记录源语言和目标语言。浮窗只有目标语言可选，已有结果且原文非空时，切换目标语言会自动重新提交。词条和例句使用本机识别的源语言，单词译文使用提交时的目标语言。单个拉丁字母词交给模型推断源语言，朗读时优先识别完整例句。中文词条的例句若被识别为日语，隐藏该例句及其对应译文。

[词典预览](../src/windows/settings/pages/prompts/DictionaryPreview.tsx) 与浮窗共用[词条视图](../src/components/DictionaryEntryView.tsx)。本地示例不发请求。试查和翻译浮窗共用应用层的会话实现，各自创建独立实例。试查只向选定的服务商和模型提交词语与经过校验的草稿指令，固定使用 `dictionary` 请求和默认目标语言，直接解析词条，不写入配置。修改草稿、词语或模型，停止试查或关闭编辑器时，取消未完成的请求并清除结果。

[词典指令](../src/feature/dictionary/messages.ts) 单独组合模板与固定字段规则。Rig 默认将 JSON Schema 转换为对应厂商的参数。[请求层](../src/api/schema-rejection.ts) 检查生成请求的 HTTP 400 和 422 错误，最多读取 8 KiB。思考参数被拒绝时提示调整设置，不自动重试。仅在 `output_config` 只含 `format` 时才将整个父字段被拒识别为格式错误。服务商明确拒绝输出格式参数时，当前任务保留原指令和中止信号，去掉结构化参数重试一次。无 Schema 请求成功后才按服务商 ID、接口地址、协议和模型 ID 在内存中记录不支持的组合，重启后重新判断。其他错误直接交付给调用方。

[词典解析器](../src/feature/dictionary/entry.ts) 按名称收集已完成的字符串字段，限制累计输入长度为 65,536 个 UTF-16 码元。十个字段全部返回且词条、译文与释义非空时才完成任务。任务结果、复制和目标语言朗读均使用 `translation`，释义 `definition` 单独展示。词源 `etymology` 和近义词 `synonyms` 与释义共用一次请求，各自有内容时才显示。中途失败保留先前交付的字段，原始 JSON 不进入结果卡。

停止一张结果卡只取消对应会话。清空原文、关闭窗口或卸载工作区会中止相关请求并丢弃迟到的响应。[窗口生命周期](../src/windows/translate/hooks/use-window-lifecycle.ts) 统一处理固定层级和失焦隐藏。翻译浮窗统一使用 NSH `panel`，唤起时显式调用 `focus()`。在 macOS 上，原应用保持激活时面板可独立获得键盘焦点。应用活跃且原生弹层交接焦点时保留浮窗。面板交还键盘焦点、焦点转到其他窗口或已激活的应用失活时，未固定的浮窗隐藏，清除未消费的提交并保留已启动的会话。流式请求中途失败时，已显示的译文仍保留在卡片中。

## 长难句分析

[结果卡片](../src/windows/translate/components/TranslateResult.tsx)只在普通翻译成功且原文满足单行长度限制时显示「分析原句」。每个翻译会话拥有一个独立的[分析任务](../src/api/sentence.ts)。用户点击时读取该会话已提交的原文和语言，向该卡片的服务商与模型发送 `sentence` 请求。它复用三种协议、连接校验和 Schema 降级逻辑，跳过工具分类。分析不占用普通翻译的等待状态，也不覆盖译文。

任务用独立的 AbortController 标识当前请求。停止、重新提交、换模型、移除卡片、清空和关窗都会中止旧分析并忽略迟到结果。单纯收起卡片或隐藏窗口保留结果。截图、划词和外部输入沿用现有翻译入口，不会自动发起分析。

[分析指令](../src/feature/sentence/messages.ts)要求模型先返回主干，再逐层拆解从句和非谓语短语。`annotations` 是二维字符串数组。普通成分只需角色和连续引文，如 `["subject","The pilots"]`。复杂成分按需补充结构、先行词、被动、省略还原和简短说明，如 `["attributive","who were rescued","clause","head=pilots"]`。模型无需生成 ID、父子引用、空字段或译文。三种协议和无 Schema 请求使用相同的输出格式。

[流式解析器](../src/feature/sentence/stream.ts)扫描增量字符，每行闭合时单独校验。[原文定位](../src/feature/sentence/locate.ts)用原文词序和 UTF-16 范围定位，允许空白、大小写、引号和插入语逗号差异。重复引文可用 `#1`、`#2` 指定在全文中的出现序号，仍有歧义时跳过该行。先行词单独定位，缺失时不画箭头。[标注解析器](../src/feature/sentence/analysis.ts)用最小包围范围确定父项。外层短语匹配失败时，已定位的内部标注仍可显示。首条标注立即发布，同一帧内的后续更新合并，结束时直接交付最终结果。

收尾时校验完整响应、各层词语覆盖和从句内部的谓语。返回内容截断时仅保留已验证的完整前缀。缺少成分或出现无效行时提示用户手动重试。无可用标注、停止、网络失败或超限时撤回预览。最多 96 条标注，累计输出上限为 65,536 个 UTF-16 码元。

[句法视图](../src/components/SentenceAnalysisView.tsx)与[设置试用](../src/windows/settings/pages/prompts/SentencePreview.tsx)共用排版。只读 Editor 先显示原生下划线。[测量与动画](../src/components/use-sentence-measurement.ts)负责读取坐标、丢弃过期结果并控制描线进度。坐标返回后 Canvas 为新增标注描线，每批最多 320 毫秒。按原文范围复用测量结果，标签、星号、窗口宽度或换行改变时重新测量。断句只替换边界空格。试用结果展示从任务启动到收到首段非空文本、解析出首条标注和整次完成的累计时间，包含请求准备和必要的 Schema 降级，计时不含最终绘制。耗时只保留在当前任务中。设置键 `settings.sentencePrompts` 独立保存模板选择和自定义指令，配置损坏时沿用原数据保护。

## 截图识别

[启动任务](../src/feature/ocr/models.ts)与快捷键共享基础模型准备结果。应用启动或设置窗口获得焦点时，[下载器](../ext/vadu-ocr/src/models.rs) 在后台通过 HTTPS 从 Hugging Face 的固定版本下载文件，校验长度和 SHA-256 后原子替换。复用校验通过的文件。下载期间再次聚焦不会重复发起任务。展开的设置侧栏底部显示模型文件的字节进度，校验完成后隐藏，失败时显示重试按钮。基础模型就绪后继续下载日语、韩语模型，失败可在 OCR 设置页重试。取消框选不影响后台下载。RustO 只读取本地文件，在使用 OCR 时初始化。

[OCR 调度器](../src/app/ocr.ts) 在任务运行期间忽略重复触发。模型准备与框选并行。[框选流程](../src/windows/ocr/capture.ts)负责临时快捷键、窗口隐藏与恢复、冻结帧的释放与交接。[选区层](../src/windows/ocr/OcrCaptureOverlay.tsx) 通过[选区状态](../src/windows/ocr/selection.ts)统一处理跨屏坐标。隐藏应用窗口后，[vadu-ocr](../ext/vadu-ocr/src/) 冻结各显示器画面。macOS 使用 xcap 的 `capture_image_hdr()`，由 ScreenCaptureKit 在取图时排除系统鼠标指针。冻结帧转换为 SDR 后立即清零临时 HDR 像素。Windows 和 Linux 使用 `capture_image()`。Windows 通过设备接口路径匹配 NSH 显示器和 xcap 冻结帧，保留 NSH 的逻辑原点、尺寸和缩放比例，用原图像素尺寸校验布局。布局不匹配或框选期间屏幕配置改变时，释放冻结帧并提示重试。用户通过 Esc 或右键取消时保持静默。系统未接收错误通知时，应用在主屏显示不抢焦点的短提示。冻结完成后立即返回编号和显示器布局，透明选区层可直接响应拖选。各屏预览在后台从同一帧编码，预览就绪前遮罩下仍可看到实时桌面。预览和裁切共享只读像素，最后一个引用释放时清零。松开鼠标后，选区层只交付冻结帧编号和选区坐标。Rust 在后台一次性取出对应帧。[裁切计划](../ext/vadu-ocr/src/capture/plan.rs)按参与屏幕的最大缩放确定输出尺寸，按各冻结图像的实际尺寸计算取样范围。[截图模块](../ext/vadu-ocr/src/capture.rs)完成裁切和拼接，RustO 使用 RGB 像素。未进入识别的冻结帧按编号释放。

`vadu-ocr` 统一使用 rusto-rs 的 `ppocrv6-tiny` 基座和日文、韩文识别器，返回保留行列间距的 Spatial 文本。截图只在内存中处理，识别结束后清零截图缓冲区。

- OCR 复制将结果写入剪贴板，不打开翻译浮窗。
- OCR 翻译在选区确认后立即显示识别进度。识别期间隐藏或关闭浮窗、编辑原文都会取消识别。成功后将文字交给翻译工作区，普通翻译请求会提示模型保留布局。此后按翻译任务的取消规则处理。

## 配置和文件

工具模型默认关闭，`settings.utilityModel` 只保存 `{ profileId, model }` 或 `null`。服务商的 `enabled` 统一控制翻译卡片、引导就绪、模板试用和工具模型候选。保存时若所选模型失效、服务商停用、被删除或更改地址和协议，同步清空工具引用。分类前重新核对工具引用、地址、协议和绑定的密钥。见[工具模型架构图](./utility-model-architecture.html)。

[提示词页](../src/windows/settings/pages/prompts/PromptsPage.tsx)负责列表与编辑器布局，[页面状态](../src/windows/settings/pages/prompts/use-prompts-page.ts)管理编辑和提交互斥。翻译、词典和长难句各自定义内置模板、默认 ID 和配置字段，共用[模板命令](../src/feature/settings/prompts/collection.ts)。模板 ID 仅在本集合内唯一。删除当前模板时恢复本集合的默认模板，删除其他模板时保留当前选择。

[备份恢复](../src/feature/settings/backup/commands.ts) 在配置队列中读出完整设置，经 `encodeSettings` 导出。恢复时逐项核对解码后的字段与输入，拒绝缺失或错误数据。用户确认后在队列内重新检查本机受保护模块，单次写入 `vadu.config`。默认备份和恢复均不读写独立密钥。用户勾选后，备份在顶层 `apiKeys` 数组中保存匹配的 `id`、`baseUrl` 和明文 `key`。恢复校验 ID 唯一性、接口地址绑定和密钥格式，仅在用户勾选后写入独立凭据。后续写入失败时尝试逆序回滚。[WebDAV](../src/feature/settings/backup/webdav.ts) 通过 NSH `fetch` 对目录下的 `vadu-backup.json` 执行 PUT 或 GET，使用 Basic 认证，禁止跟随重定向，除本机回环地址外要求 HTTPS。目录、用户名和密码填齐后，每次编辑完整表单都会将当前值以明文写入 NSH Storage 的独立键 `vadu.webdav`，无需连接服务器。密码仅绑定 URL 来源，同源修改目录或用户名时保留密码。该记录不参与配置备份或恢复。

[存储入口](../src/feature/storage.ts) 根据 `appInfo().development` 和数据目录选择存储。安装版沿用 NSH Storage。开发宿主在默认应用目录下独立读写 `development/storage.json`，使用相同的键名，串行更新并通过临时文件重命名提交。开发文件缺失时从空配置开始，读取错误时直接报错，不回退到安装版。`nsh test` 的内存存储和独立临时目录沿用 NSH Storage。

界面通过 [Settings](../src/feature/settings/index.ts) 读取状态并提交单项修改。[配置文档](../src/feature/settings/document.ts) 定义默认值、校验和序列化规则。[store.ts](../src/feature/settings/store.ts) 在同一引擎内串行读取最新配置并写回，写入成功后更新界面状态。NSH Storage 在后台写盘。仅在存储键缺失时写入初始配置；全新配置的 `general.onboardingPending` 初始为 true，已有文档缺失该字段时按 false 默认。读取已有文档时，偏好按字段校验并补充默认值，快捷键按动作 ID 匹配。保存时写入当前结构，移除未知偏好字段。JSON 或文档结构损坏时拒绝读写并提示错误。服务商列表、自定义翻译提示词、词典模板或长难句模板校验失败时，该模块在内存中使用默认值，禁止修改该模块及关联凭据，其他模块保存时保留异常模块的原数据。

| 位置                                 | 内容与生命周期                                                                                                                                                                         |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storage 键 `vadu.config`             | `settings` 保存通用（含待引导标记）、外观、快捷键、朗读服务、翻译提示词、词典设置 `dictionary`、长难句模板 `sentencePrompts` 和工具引用 `utilityModel`，`profiles` 保存服务商配置。    |
| Storage 键 `vadu.secret.<profileId>` | [凭据管理](../src/feature/settings/providers/commands.ts) 将规范化地址和 API Key 明文保存在 `storage.json` 中。仅地址匹配时读取对应密钥。                                              |
| 应用数据目录 `ocr-models/rusto/`     | 首次启动后台下载的基础模型和日韩识别文件，供后续本地识别复用。                                                                                                                         |
| 应用数据目录 `speech/`               | [音频播放](../src/feature/speech/audio-playback.ts) 使用的临时文件，使用后尝试删除。                                                                                                   |
| 用户选择的 JSON 文件                 | [备份保存模块](../ext/vadu-backup/src/lib.rs) 使用 NSH `FileDialog::save_file`，默认定位到文稿目录。JS 不能指定路径。仅在确认后写同目录临时文件并重命名。导入使用 `Picker.pickFiles`。 |

应用 ID 决定数据目录。登录启动状态从系统登录项读取。macOS 程序坞图标由 `general.showDockIcon` 控制，默认显示。应用启动时恢复偏好，修改保存后立即切换 AppKit 激活策略。隐藏图标时，若应用在前台且有窗口持有键盘焦点，原生模块立即请求恢复激活，避免短暂失焦触发设置窗口自动隐藏。日志和错误报告应排除密钥、授权头、原文、译文和上游响应正文。磁盘恢复与网络断连的验证步骤见[开发指南](README.md)。

## 应用更新

`src/app/updater.ts` 统一调度打包环境的更新检查。应用启动和设置窗口获得焦点时立即检查。后台定时器每分钟判断是否达到配置间隔。打开翻译浮窗不会触发检查。关闭自动检查会禁用这些入口。手动检查绕过时间限制，所有入口共享检查结果和并发限制。

`vadu.updater.schedule` 保存最近成功时间、最近尝试时间和连续失败次数。检查失败后，后台定时器依次等待 5、15、30、60 分钟，之后每小时重试，成功后恢复正常间隔。下载失败不计入检查失败。翻译浮窗顶部的圆形向上箭头图标打开「关于」。发现更新和下载完成时均不弹出通知。

检查间隔、开关和跳过的版本存于 `vadu.config` 的 `settings.updater`。翻译浮窗、托盘和「关于」共享 `src/feature/updater` 的应用级状态。NSH 根据最近一次检查的结果下载和安装，下载、待安装和已安排退出安装时禁止重新检查。跳过仅影响自动检查，手动检查仍可找回该版本。

`nsh.json` 固定 GitHub 仓库与更新清单公钥。整包通过 `nsh/updater` 校验和替换，下载完成后由用户在「关于」点击「立即重启并更新」触发安装。设置窗隐藏和切换页面不影响下载。安装位置不可写时引导用户从发布页手动安装。

「关于 → 更新内容」打开时取一次快照。若已发现更新，`src/feature/updater/changelog.ts` 从已验证的 `AppUpdate.notes` 中读取 `releases`，按三段数字版本号保留严格高于安装版、不高于目标版的全部稳定版。按变更类型和功能模块分组，每个模块内新版本优先。跳过提醒和下载都不会改变实际安装版本。未发现更新时使用随包的 `changelog/current.json`。记录无效时提示查看发布页，不影响安装操作。弹窗只渲染文本，不请求 GitHub API。
