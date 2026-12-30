# Vadu 开发指南

[使用说明](../README.md) 介绍服务商配置和翻译入口。[架构说明](architecture.md) 介绍窗口状态、任务取消和数据存储。

[工具模型实施方案](./utility-model.md)与[架构设计图](./utility-model-architecture.html)说明自动查词的分类、回退和取消流程。

## 本地开发

项目使用 shadcn-nsh 0.32.0。本地验证及 CI 使用 NSH 0.11.1（`9b9260c`）和 Bun 1.5.0。

在仓库根目录执行以下命令。Bun 安装前端依赖并检查格式，NSH 构建 TSX 应用和 [nsh.json](../nsh.json) 声明的 Rust 原生模块。

```sh
nsh --version
bun install
nsh run
```

`nsh run --target macos` 使用 `~/Library/Application Support/io.github.taterdoge.vadu/development/storage.json`。开发版单独初始化设置和服务商凭据，不会导入安装版配置。开发密钥也以明文保存在本机，请使用测试密钥。运行 `nsh test tests/DevelopmentStorage.test.tsx --target macos --headless` 在临时目录验证配置和密钥隔离。

全新配置首次启动时自动显示引导，后续启动从托盘打开设置。开发构建可在「权限」页顶部说明文字后点击「重新打开新手引导」复查。NSH 会生成 `.nsh/`，根目录的 `tsconfig.json` 继承其中的类型配置。首次检出时若编辑器提示找不到 NSH 类型，先执行 `nsh check`。

## 检查与测试

```sh
bun fmt --check
nsh check
nsh test
```

`nsh test` 默认运行无界面测试。可传入文件名缩小范围，例如 `nsh test "tests/OcrShortcuts.test.tsx"`。原生模块的 Rust 测试可用 Cargo 单独运行，例如 `cargo test --manifest-path ext/vadu-ocr/Cargo.toml`。

| 行为                                   | 测试入口                                                                                                                                                   |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 设置导航、侧栏滚动与键盘操作           | [App.test.tsx](../App.test.tsx)                                                                                                                            |
| 首次引导、权限入口、快捷键与服务商配置 | [Onboarding](../tests/Onboarding.test.tsx)                                                                                                                 |
| 配置校验、凭据与备份恢复               | [Backup](../tests/Backup.test.tsx)、[Settings](../tests/Settings.test.tsx)、[Providers](../tests/Providers.test.tsx)、[Prompts](../tests/Prompts.test.tsx) |
| 全局热键、划词与外部链接               | [GlobalShortcuts](../tests/GlobalShortcuts.test.tsx)、[Selection](../tests/Selection.test.tsx)、[UrlScheme](../tests/UrlScheme.test.tsx)                   |
| 结果卡、流式响应与取消                 | [TranslateWindow](../tests/TranslateWindow.test.tsx)、[TranslationTask](../tests/TranslationTask.test.tsx)                                                 |
| 模式选择、结构化输出、词典会话和朗读   | [Dictionary](../tests/Dictionary.test.tsx)、[DictionaryEntry](../tests/DictionaryEntry.test.ts)                                                            |
| 长难句定位、单卡分析、悬停与模板试用   | [Sentence](../tests/Sentence.test.tsx)、[Prompts](../tests/Prompts.test.tsx)                                                                               |
| 工具模型、共享分类、超时和取消         | [UtilityModel](../tests/UtilityModel.test.tsx)                                                                                                             |
| 冻结屏幕、裁切、识别与复制             | [OcrCapture](../tests/OcrCapture.test.tsx)、[OcrShortcuts](../tests/OcrShortcuts.test.tsx)                                                                 |

在 macOS、Windows 和 Linux X11 的其他应用中分别测试拖选和双击选词。拖选期间不应出现浮标。松手后立即移开鼠标，检查浮标留在松手处，悬停或点击只提交一次。重新划选同一段文字时浮标应换到新位置。测试切换应用、单击空白处、拖动图片和关闭划词，确认旧浮标不再提交。关闭浮标后单独测试快捷键带入选区。Windows 需在不同缩放比例的主副屏上验证边缘避让，X11 需确认窗口管理器允许移动面板，Wayland 下应隐藏鼠标定位入口。

macOS 原生快捷键录入测试会占用前台焦点。运行 `nsh test "tests/Shortcuts.test.tsx" --target macos --foreground` 时让测试窗口保持聚焦。运行 `nsh test tests/TranslateWindow.test.tsx --filter 目标语言 --target macos --foreground` 验证目标语言列表的悬停、搜索和点击原文后的焦点切换。运行 `nsh test tests/General.test.tsx --filter 程序坞 --target macos --foreground` 验证连续切换图标时设置窗口保持可见、切换后可用 ⌘W 关闭。

运行 `nsh test tests/Sentence.test.tsx --target macos --filter 原生句法视图` 验证长难句标注。在设置的长难句本地示例中检查主干描线、从句标签淡入和连接词圈注，确认窄窗换行时线条仍对齐，开启减少动态效果后直接显示完整标注。运行 `nsh test tests/Sentence.test.tsx --target macos --filter 尾包未到` 验证模拟分段响应下的主干先显、从句追加和中途停止。将筛选词改为「尾包损坏」可验证截断后保留部分标注和主动重试。模型请求在无界面测试中使用模拟响应。

运行 `nsh test tests/Sentence.test.tsx --filter 紧凑响应` 检查逐字符接收时每条标注能否独立发布。运行 `nsh test tests/Prompts.test.tsx --filter 分别计时` 验证试用耗时和中途显示。模拟时钟在 0.2 秒交付 JSON 开头，0.5 秒闭合首条标注，10.5 秒交付尾包。

运行 `nsh test tests/BackupFocus.test.tsx --target macos --foreground`，用原生文件面板验证取消导入和导出后的键盘焦点与失焦隐藏。

在测试数据目录验收「备份恢复」。检查导出对话框默认指向「文稿」，取消后无文件。改选其他目录和文件名保存，确认导入和导出对话框都显示在设置窗口上方，分别取消导入和导出，确认设置窗口仍可见、获得焦点并恢复置顶，点击其他窗口后仍正常隐藏。修改设置后选择原文件，分别取消、确认，重启核对设置和密钥绑定。用测试 WebDAV 目录上传并恢复，核对远端文件内容和本地导出一致，重启后确认自动填入登录信息，修改同一服务器的目录或用户名后可复用密码，更换服务器后密码框为空。确认填齐登录信息后无需连接即可重启回填，鉴权失败后仍保留最新输入。测试期间避免覆盖正式备份。

验证真实服务商时，在「设置 → 提示词 → 长难句分析」复制模板，选择模型并试用本地例句。记录首段文本、首条标注和总耗时，分开比较首次请求和同模型重复请求。若三项时间接近，可检查网关是否缓冲了整份响应。检查定语从句关联 `decision`、同位语从句关联 `concerns`，分词短语内有 `citing` 和 `concerns`，条件从句内有 `if`、`implemented` 和 `hastily`。省略还原不应进入朗读或复制的原文。

## GitHub Actions 与版本发布

更新清单签名、附件列表和发布验收步骤见[发布流程](releasing.md)。

[CI](../.github/workflows/ci.yml) 在推送到 `main`、向 `main` 提交 PR 或手动触发时运行。macOS、Linux 和 Windows 都执行类型检查、脚本测试和 Rust 测试。macOS 还检查格式，macOS 和 Linux 运行无界面交互测试。

[Release](../.github/workflows/release.yml) 在推送到 `main`、推送 `v*` 标签或手动触发时运行。macOS Apple Silicon、Windows x64、Windows ARM64 和 Linux x86_64 并行执行 Rust 测试并打包。仅文档、网站或安装脚本变更会跳过自动检查和打包，仅 CI 工作流变更时跳过打包。标签推送不受路径过滤影响。

1. 保持 `nsh.json` 中的应用 ID `io.github.taterdoge.vadu` 稳定。确定 `version` 和 `build`，每次发新版递增构建号。
2. 确认目标提交的 CI 通过。打开 Actions → Release，下载该提交的 Artifacts，解压外层归档后用 macOS DMG、Windows ZIP 和 Linux tar.gz 做下方原生验收。也可手动运行 Release 试打包，手动运行不会发布。公开仓库的构建产物可由登录用户下载。
3. **推送版本标签会自动公开正式版。** 先复核更新说明、适用平台和已知限制，再确认本地 HEAD 是已验收的提交。以 `version` 为 `0.1.0` 为例，运行 `git tag -a v0.1.0 -m 'Vadu 0.1.0'`，再运行 `git push origin v0.1.0`。标签工作流独立执行，不等待 CI。
4. 发布后核对 GitHub Release 附件和更新清单。流水线未配置 Developer ID 签名、Apple 公证或 Windows 代码签名，用户可能遇到系统安全提示。已公开版本有问题时用新版本修复，保留原标签。

### 后续版本与数据兼容

在 `changelog/unreleased.json` 记录用户可见的变化，提交前运行 `bun scripts/changelog.mjs --check`。准备下个版本时先 `git fetch --tags`。从仓库根目录运行 `bun scripts/release.mjs patch --dry-run` 预览。工作树干净时移除 `--dry-run`，可将 `patch` 换成 `minor`、`major` 或更高的三段版本号。脚本检查本地标签，更新 `nsh.json` 的版本和构建号，执行 `nsh check`、`nsh test`。检查失败时若文件没有其他编辑则还原。它不提交、不推送、不打标签。脚本测试命令为 `bun test scripts/*.test.mjs` 和 `python3 -B -m unittest scripts/package_test.py`。

发布脚本将未发布记录归档到 `changelog/<版本>.json`，同步 `changelog/current.json`，生成 [CHANGELOG](../CHANGELOG.md) 和 `docs/releases/v<版本号>.md`。工作流聚合已发布稳定版本与本次版本的结构化记录，写入签名清单。发布后确认 GitHub 已标为 Latest，并确保 `/releases/latest/download/latest.json` 能下载清单。

首次公开测试后，在新增设置时用缺省值读取，验收旧配置、备份恢复和密钥地址绑定。只使用虚构凭据制作测试样本。计划破坏数据格式时先说明影响、回滚和恢复办法，单独评审迁移设计。不要静默覆盖损坏数据或将 API Key 写入普通备份。当前完整恢复要求包含更新偏好，缺少该字段的旧备份无法直接导入。升级前保留旧版和原始备份。

### 整包更新验收

`nsh.json` 的 `updater.publicKey` 对应独立的 NSH 清单签名密钥。仓库 Actions Secret `NSH_UPDATE_SECRET` 保存 `.secret` 文件的原始内容，另行安全备份。切勿提交私钥或在日志中打印。更换公钥前需要让已有客户端通过原密钥签发的版本获得新公钥。

`nsh run` 不检查真实更新。运行 `nsh test tests/Updater.test.tsx` 验证交互和状态转换。发布前在隔离的测试仓库或本机回环更新源用测试密钥打包两个递增版本，分别在 macOS、Windows 和 Linux 验证旧版检查、取消重试、跳过后手动检查、重启安装。确认新版能读原设置、协议注册正常，macOS 需复核辅助功能与屏幕录制权限。再验证只读安装位置提示手动下载、断网和错误签名时不安装。不要将测试清单发布到正式更新源。

## 打包与原生验收

- macOS 运行 `python3 scripts/package-macos.py`。在 Apple Silicon 上，脚本会在 `.nsh/out/` 下生成 `vadu.app`、`vadu-macos-arm64.zip`、`vadu-macos-arm64.dmg` 和 `vadu-<版本>-macos-aarch64.tar.gz`。脚本将许可文件写入 `vadu.app/Contents/Resources/` 后用同一身份重新签名，解压 ZIP 后检查签名，再用 ULMO 压缩生成 DMG。脚本会校验镜像、只读挂载并复查应用签名和「应用程序」链接，逐文件比对应用和许可声明，最后卸载镜像。脚本默认将 Rust 的 `runner` 编译优化等级设为 `z`，可用 `CARGO_PROFILE_RUNNER_OPT_LEVEL=3 python3 scripts/package-macos.py` 对比 NSH 默认优化等级。只需要应用目录时可运行 `nsh package --target macos --sign -`。
- Windows 运行 `python3 scripts/package-windows.py`。[打包脚本](../scripts/package-windows.py) 核对压缩包内的协议注册信息，确认 ZIP 仅含 `vadu/` 顶层目录，输出 `.nsh/out/vadu-windows-<架构>.zip` 和同内容的 `vadu-<版本>-windows-<架构>.zip`。架构取自包内可执行文件，为 `x86_64` 或 `aarch64`。
- Linux x86_64 运行 `bash scripts/package-linux.sh`。Ubuntu 24.04 的构建依赖见 Release 的 `Linux system libraries` 步骤。脚本在 `.nsh/out/` 生成 `vadu-linux-x86_64.tar.gz` 和同内容的 `vadu-<版本>-linux-x86_64.tar.gz`。

手动运行 Release 时，macOS 的 Artifacts 额外包含 ZIP。推送 `v*` 标签时，Release 上传 DMG 和更新归档并计算校验值。公开分发前请核对 `nsh.json` 中的应用 ID。本地默认使用临时签名。要验证正式更新，请在钥匙串安装对应证书，设置 `MACOS_SIGNING_KEYCHAIN` 和 `MACOS_RELEASE=true` 后打包，详见[发布签名](releasing.md#macos-发布签名)。

macOS 上打开镜像，确认仅显示 `vadu.app` 和「应用程序」快捷方式。将应用拖到独立测试目录，弹出镜像后检查启动、设置侧栏和新手引导的图标。源图 `assets/icon.png` 保持 1024 像素透明 PNG。打包脚本为启动台和访达生成白底 `Launcher.icns`，运行中的程序坞使用透明 `AppIcon.icns`。

在目标系统上用打包后的应用验证以下行为。

1. **启动与恢复** 用全新配置启动，确认自动显示引导。中途退出后重启，确认保持静默，从托盘打开设置可再次进入引导。按平台顺序处理权限、录入快捷键，并新增或启用带模型的服务商（或跳过）后进入常规设置。再修改外观和快捷键，退出后重启。确认设置恢复，切换到其他应用后热键仍能唤起浮窗。开启登录启动后检查系统登录项与静默启动。macOS 安装版首次普通启动时，即使开发宿主已完成引导也应显示引导。确认运行中的程序坞图标无额外底板，聚焦搜索和点击程序坞图标不会弹出设置。关闭「通用 → 应用 → 显示程序坞图标」，确认图标立即消失，重启后仍隐藏。从菜单栏打开设置并重新开启，确认图标立即恢复。两次切换时设置窗口均保持可见，切换后可直接用键盘操作。短暂的焦点闪烁见 [#96](https://github.com/TaterDoge/vadu/issues/96)。
2. **链接与焦点** 分别在应用退出和运行时打开 `vadu://translate?text=Hello&target=zh-Hans`。确认只显示翻译浮窗，第二次提交替换原文。macOS 可用 `open 'vadu://translate?text=Hello&target=zh-Hans'`。
3. **翻译与取消** 用测试文本同时请求两个服务商。停止一张卡片，确认另一张继续输出。隐藏再唤起浮窗检查进度。用可观察请求状态的测试服务检查取消后的断连时机和系统代理行为。在 macOS 其他应用中拖选文本，用快捷键带入选区，翻译进行中单击原应用一次，确认原应用获得键盘焦点并能直接输入，未置顶浮窗立即隐藏。重新唤起后确认翻译继续，置顶时单击原应用应能直接输入且浮窗保持可见。
4. **词典** 在「提示词 → 词典」切换内置模板，检查 `branches` 的本地示例。复制模板，修改指令并选择模型试查，检查结果随指令变化。停止试查或关闭面板，确认请求取消且草稿未保存。缩窄窗口，检查字段说明和预览可滚动。在未启用工具模型时，分别用三种协议的模型提交 `你好`、`hello` 和 `你好，今天过得怎么样？`，检查每个模型在一次请求中选择词条或译文，卡片中不出现 JSON。提交含 `hello`、`你好` 和查词指令的多行列表，检查普通译文保留换行和缩进，重新生成时仍显示完整译文。查 `branches`，检查词形、释义、example、词源、近义词辨析、朗读与复制。用「今日」从日语目标切回英语后重新生成，检查中文词条和例句使用中文朗读、英语释义使用英语朗读。再手选日语为源语言，确认词条和例句使用日语朗读。切换到「编程英语」后重新生成，检查释义。关闭「单词自动查词」，重新生成同一单词，检查普通译文。重新开启后切换模型，检查词条恢复。让网关明确拒绝 JSON Schema，确认首次查词自动重试一次，同一模型再次查词只发送一次请求，切换模型后恢复结构化请求。检查鉴权失败和限流时没有重试。再提交整句，检查普通译文和排版。
5. **工具模型** 运行 `nsh test tests/UtilityModel.test.tsx --filter 在设置中选择工具模型 --target macos`，从设置选择专用模型并验证浮窗结果。使用本地测试服务配置两个翻译服务商和一个仅分类的服务商。提交 `branch`，检查一次分类、两次并行生成和两张卡片。延迟分类超过 2 秒，检查连接断开且每张卡片仅回退一次。等待期间停止所有卡片，确认连接断开且没有后续生成。按[验收计划](./utility-model.md#7-验收计划)评估真实模型。
6. **权限与截图** 在 macOS 的引导和权限页分别检查辅助功能和屏幕录制。首次点击「前往设置」时，确认系统提示出现后未同时打开设置页。若系统未弹出提示且窗口保持聚焦，确认约一秒后自动打开设置。拒绝后分别切换页面、重启应用，确认单击即可直接打开对应系统设置，按钮显示「等待授权」。授权后返回，确认只显示「已授权」。用空模型目录启动，确认侧栏底部显示下载进度且不弹出终端。断网后恢复网络，重新聚焦设置窗口或单击重试，确认已下载文件得到复用。确认模型就绪后断网重启，测试 OCR 复制，并检查多屏拖选、取消和剪贴板内容。在 Windows 上分别以 100%、125%、150%、175%、200% 缩放验证 OCR 复制和翻译。使用同分辨率、不同缩放的两块屏幕，将副屏放在主屏左侧并错开高度，检查单屏与跨屏拖选的预览、裁切和文字。框选时更改缩放，确认能看到布局提示且能再次截图。关闭系统通知后重复验证提示，按 Esc 或右键取消时应保持静默。在 macOS 上分别将箭头停在图片文字上、将 I 形指针停在可选文字上，触发截图后移开指针，确认冻结画面无残留指针，框选时十字指针可用，原位置的文字能完整识别。

## 更新模型能力目录

运行 `bun run update-model-catalog` 从 models.dev 下载 v1 数据，或运行 `bun scripts/update-model-catalog.mjs /path/to/api.json` 从本地快照生成。脚本保留服务商 ID、模型 ID、规范 ID，以及 `reasoning`、`reasoning_options`、`temperature`、`structured_output` 四个能力字段，按能力去重并验证每条记录，再写入 `src/feature/models/catalog.generated.ts`。提交时同时检查数据变更、运行 `nsh check` 和 `nsh test`，重点复核 `tests/ModelOptions.test.ts` 的协议样例。常规构建和翻译都无需连接 models.dev。许可见 `assets/licenses/models.dev-LICENSE.txt`。
