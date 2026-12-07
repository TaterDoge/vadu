# NSH 配置存储与备份恢复

> 当前保存外观、通用、快捷键、朗读服务、OCR 布局偏好、翻译提示词与翻译服务商配置。API Key 保存在 NSH Storage 的独立键中（明文）。整包导出与恢复仍为设计。

## 1. 一条写入路径

```text
外观 / 通用 / 快捷键 / 提示词 / 服务商页提交修改意图
    → src/feature/settings/index.ts 的 Settings
    → 对应模块的命令通过 feature/settings/store.ts 读取最新文档、校验并修改单项
    → NSH Storage["vadu.config"]（完整 JSON）
    → NSH 后台原子替换 storage.json
```

选 NSH 自带存储，不引入数据库、前端 localStorage 封装、通用 KV API 或新的文件线程。所有普通配置共用一个业务文档。后续备份复用该文档，不需要分别收集各页面的 signal。

- **按业务模块管理规则**。`src/feature/settings/` 下的 `appearance/`、`general/`、`shortcuts/`、`speech/`、`ocr/`、`prompts/`、`providers/` 各自提供配置类型、严格校验与修改命令。`store.ts` 负责模块组合、读写队列和快照。`index.ts` 对外提供统一的 Settings 入口。
- **UI 只提交意图**：如修改某个快捷键，不把旧的整包配置传回保存。每次操作读取最新值后更新单项。
- **整段读改写串行**：Storage 只保证单次调用有序，设置模块用 Promise 队列协调同一应用 engine 内的更新，避免两个异步读改写丢失修改；失败不阻塞后续操作。显式调用 `Settings.read()` 时等待此前排队的写入。队列作用域为当前应用 engine。
- **共享配置快照**。`Settings.load()` 合并并发初始化，成功后复用 `Settings.current()` 的值，失败后可重试。应用启动、设置页与翻译窗共用这条加载路径。
- **一包提交**。校验和编码全部成功后，只调用一次 `Storage.setItem`；业务校验失败或存储配额不足，不修改原值。成功读取或保存后更新 `Settings.current()` 响应式快照，供主题、快捷键与翻译窗口观察；失败不发布新值。
- **不分散读写**：后续普通配置仍由对应业务入口提交，不在页面直接调用 Storage。暂不建立通用仓储接口、订阅层或迁移框架。

配置与密钥使用 `nsh` 导出的异步 `Storage.getItem`、`Storage.setItem` 和 `Storage.removeItem`，路径及写盘由 [NSH Storage](https://nsh.dev/zh-CN/modules/nsh/#storage) 管理。`JSON.parse` 的结果作为不可信输入逐层校验，不能靠类型断言跳过。NSH 负责本地加载与后台写盘。

## 2. 当前数据格式

NSH 的外层文件是 KV 字典。普通配置使用 `vadu.config`，其字符串值为：

```json
{
  "settings": {
    "appearance": {
      "mode": "system",
      "accent": "neutral",
      "style": "nsh-gallery"
    },
    "general": {
      "translatePosition": "center",
      "defaultTargetLanguage": "zh-Hans",
      "secondTargetLanguage": "en",
      "selectionTranslation": true,
      "selectionExcludedLanguage": "zh-Hans",
      "selectionMinLength": 0,
      "selectionClickOnly": false,
      "selectionShortcutPrefill": true
    },
    "speechProvider": "youdao",
    "ocr": { "preserveLayout": true },
    "translationPrompts": { "activeId": "standard", "custom": [] },
    "shortcuts": [
      { "id": "toggle-translate", "keystroke": null, "enabled": true },
      { "id": "open-settings", "keystroke": "mod+,", "enabled": true },
      { "id": "pin-translate", "keystroke": "mod+p", "enabled": true },
      { "id": "ocr-translate", "keystroke": null, "enabled": true },
      { "id": "ocr-copy", "keystroke": null, "enabled": true }
    ]
  },
  "profiles": []
}
```

- 动作 ID 稳定，组合键存 NSH 语法，不存 `⌘` 等显示文本。`mod` 在 Apple 平台代表 Command，其余平台代表 Ctrl；保存时规范化修饰键顺序。
- 首次读取发现 `vadu.config` 缺失时，在同一队列内保存各模块的默认配置，包括五项快捷键绑定。后续读取沿用已保存的配置。已保存的配置必须包含完整的外观字段。`mode`、`accent`、`style` 只接受应用提供的选项。`style` 接受 `nsh-gallery`、`shadcn`、`solid-glass`、`apple`、`material` 和 `winui`。
- `general.translatePosition` 接受 `center` 或 `pointer`，默认配置采用 `center`。`pointer` 只在 macOS 生效。缺权限时自动居中，不改写 `pointer` 偏好。
- 初始化配置时，`general.selectionTranslation` 默认开启（划词后显示翻译图标）。已保存的开关值保持不变。
- `general` 必须包含全部八个字段。`defaultTargetLanguage` 默认取 NSH `localeSettings().languages[0]` 的 BCP 47 语言代码，映射到应用语言表；无法映射时回退英语。`secondTargetLanguage` 默认英语。两者必须是应用支持的语言代码。OCR 和手动输入提交翻译时，原文语言与第一目标语言一致则使用第二目标语言，否则（含无法识别）使用第一目标语言。手动输入以浮窗所选源语言为准（默认自动检测）；手动选定的目标语言优先于自动选择。`selectionTranslation`、`selectionClickOnly` 和 `selectionShortcutPrefill` 接受布尔值，`selectionExcludedLanguage` 接受识别器支持的语言代码或 `null`（不过滤），`selectionMinLength` 接受 0–50 的整数。
- 快捷键列表必须恰好包含这五个动作，每项恰好含 `id`、`keystroke`、`enabled`。`enabled` 是布尔值，`keystroke` 仅全局项可为 `null`（未绑定）。已启用动作的组合必须互不相同。三个全局动作默认不预设键位。
- `ocr.preserveLayout` 是布尔值，默认 `true`：开启时原生 OCR 返回 rusto-rs 的 Spatial 排版文本，并提示翻译 API 尽量保留行列布局；关闭时返回逐行 text。
- `translationPrompts.activeId` 引用一个内置或自定义提示词，默认 `standard`。`custom` 默认空数组，最多 50 条，每条含唯一 `id` 和 `name`、`systemPrompt`、`prompt`。名称长度为 1–80 个 UTF-16 代码单元，系统指令和用户消息各最多 4,000；保存时去除首尾空白。删除当前项会在同一次写入中将选择切回 `standard`。
- `speechProvider` 接受 `youdao`、`google`、`bing`、`baidu`、`system`，默认 `youdao`。
- `profiles` 按列表顺序存放用户配置，每项记录唯一 ID、API 协议与规范化 Base URL。`temperature` 保存为 0 到 1 之间的 JSON 数字，含两端，默认 `0.3`。未知或非法字段、重复服务商 ID 均拒绝。
- Profile 的 `model` 保存为有序字符串数组，例如 `["model-a", "model-b"]`。首个模型是该服务商的默认模型，设置默认模型即把它移到首位。允许空数组，每个 ID 必须非空、唯一、不含控制字符且最多 300 个 Unicode 码点。
- 缺失、JSON 损坏或不符合当前结构的数据（含未知字段、缺键、非法值）不报错也不保留：读取时直接用默认配置初始化并写回。开发阶段不做历史数据迁移或兼容。重置本地开发配置时，退出应用，只移除 `storage.json` 中的 `vadu.config` 键，重启后使用默认配置。

### OCR 模型缓存（不属于 KV）

rusto-rs 首次使用时下载 PP-OCRv6 Tiny FP32 基座模型，以及韩文（PP-OCRv5 Korean）与日文（PP-OCRv4 Japan）识别模型，合计约 30 MB，缓存在 `${dataDir}/ocr-models/rusto/`；目录由 `nsh.json` 的 `capabilities.fs` 读写授权，不进入 `storage.json`，也不随配置备份。模型数据可复用；屏幕截图只在内存处理，OCR 完成后清零，不写磁盘。

### 存放位置与承诺

NSH 0.6.0 使用应用 ID 作为数据目录：

| 平台    | 默认位置                                                             |
| ------- | -------------------------------------------------------------------- |
| macOS   | `~/Library/Application Support/<app-id>/storage.json`                |
| Windows | `%APPDATA%/<app-id>/storage.json`                                    |
| Linux   | `$XDG_DATA_HOME/<app-id>/storage.json`，未设时使用 `~/.local/share/` |

当前 `nsh.json` 的 ID 为 `com.example.vadu`。正式发布前确定稳定 ID；更改 ID 会改变目录，本实现不会自动迁移旧目录。

NSH Storage 上限为所有 KV 合计 **5 MiB**。`setItem` 接受内存更新后完成 Promise，后台合并写盘并原子替换文件；正常退出会等待后台写入。**调用成功不等于已 fsync**：磁盘权限、空间或底层读写错误没有完整的业务回执，不能向 UI 承诺“已可靠写入磁盘”。Vadu 能识别的是业务键中的坏 JSON；底层整个 `storage.json` 读失败可能由 NSH 降级为内存存储，当前业务入口不能可靠识别。

因此本切片适用于小型偏好与 API Key；密钥以明文存在同一 `storage.json`，不应用它保护需要严格保密或事务保障的数据。不能用直接复制该文件实现备份。正式接入恢复前，必须补齐可报告落盘失败的持久提交能力：优先使用届时 NSH 的确认机制；若仍不支持，再在设置模块后接入可确认的原生存储能力，不改 UI 的业务入口。

## 3. 快捷键录入契约

- 全局项可点击键帽或用键盘进入录入，显示“请按下快捷键…”。每行末尾的开关显示当前配置。两个局内项的键帽和开关均禁用，只有全局项显示恢复按钮。
- 使用 NSH `keymap.bind` 临时捕获支持的组合：字母、数字、常见标点、导航键和 F1–F24。不是浏览器 `keydown`，不把键盘业务放进通用 Kbd 组件。
- 合法值需要 Command / Ctrl / Alt 中至少一个修饰键，或 F1–F24；裸字母和仅 Shift 的普通键不保存。
- TS 设置模块借助 `keymap.label` 校验 NSH 语法，规范化别名后检查组合重复，并按 NSH 0.6.0 的平台规则排除系统保留键；升级 SDK 时同步核对规则。保留键不加入临时表，仍可能执行系统行为；不能把此校验当作所有 OS / 其他应用的快捷键冲突检测。
- 再次点击键帽、Esc、Tab、Shift+Tab、失焦、切页、应用退到后台时退出并清理临时表。再次点击键帽或按 Esc 会释放录入控件的焦点，Tab 和 Shift+Tab 继续正常移焦；新组合提交前取消不写入，已提交的配置更新不因退出录入回滚。
- 录入时校验或配额失败，保留旧配置并允许重试。恢复默认会清空全局键位并保留开关状态。关闭开关释放当前组合，重新开启时校验冲突并注册已保存的组合。
- “唤起翻译浮窗”只在开关开启且有键位时注册。页面区分未绑定、已关闭、正在注册、已启用和注册失败，失败时保留键位。录入期间暂停已有动作，取消后恢复。局内动作仅在配置开启、翻译窗可见且聚焦时绑定。固定状态随翻译窗口关闭而清除。
- 开发宿主的 `mod+r` 是热重载键，不经过普通业务捕获；该键的实际录入行为需发布宿主验证。

## 4. 后续配置如何接入

当前文档保存 `settings` 下的外观、通用、快捷键、朗读、OCR 与翻译提示词偏好，以及 `profiles`。其他集合随对应业务接入。

| 数据                                           | 持久化位置 / 整包备份策略                                                                 |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 应用偏好，如外观与快捷键                       | `settings`；由各领域命令更新，统一导出                                                    |
| 用户服务配置 Profile                           | 文档内独立 `profiles`；仅非密钥字段，严格遵循插件 schema                                  |
| 用户修改的 Preset                              | 单独集合；内置只读模板随版本提供，不复制到用户配置                                        |
| 已安装插件元数据                               | 稳定 ID、版本、来源与选择；不夹带插件代码、任意路径或可直接生效的权限授权                 |
| Secrets                                        | NSH Storage 独立键 `vadu.secret.<profileId>`；与 `vadu.config` 分离，不进入普通配置或备份 |
| 原文 / 译文、缓存、日志、UI 草稿、临时录入状态 | 不属于配置文档，不随配置导出                                                              |

新增配置时，在 `src/feature/settings/<模块>/` 定义类型、默认值、解码校验与修改命令，在 `store.ts` 显式接入文档，再由 `index.ts` 暴露需要的操作。变更文档结构时同步更新校验、测试数据与文档示例。

API Key 以明文存放在 NSH Storage 的 `vadu.secret.<profileId>` 键中，格式为 `{ "base_url": "…", "key": "…" }`，与普通配置同处一个 `storage.json`。每个 Profile 只存一条。读取时在同一队列内核对调用方、已保存配置和密钥记录的完整 Base URL。已有服务商按字段合并最新配置；无关字段的修改不读写密钥。换地址必须提供新密钥，不会把旧密钥发送到新地址。显式清空密钥会报错，不会删除已保存密钥。涉及地址和密钥的修改先校验，再写入新密钥，最后提交普通配置；密钥写入失败不提交配置，配置写入失败则在同一队列内尝试恢复原密钥。两个独立键没有跨键事务，若恢复也失败则单独提示。确认删除服务商会先清除对应密钥，再保存剩余配置。

提示词页单独分享自定义模板，导出为含 `name`、`systemPrompt`、`prompt` 的 JSON 数组。导入通过 NSH 文件选择器选取 JSON 文件，会校验整批模板，生成新 ID 后一次追加，当前选择保持原值。导出使用操作系统返回的默认下载目录；相同文件名已存在时自动改用带序号的新名称，保留已有文件。

## 5. 整包导出 / 导入设计（尚未实现）

### 备份格式

导出设置模块校验过的完整业务文档，用薄 envelope 标记来源。建议 `.vadu.json`，不是 NSH KV 文件：

```json
{
  "format": "vadu-backup",
  "formatVersion": 1,
  "createdAt": "2026-01-01T00:00:00Z",
  "appVersion": "<exporting-app-version>",
  "config": {
    "settings": {
      "appearance": {
        "mode": "system",
        "accent": "neutral",
        "style": "nsh-gallery"
      },
      "speechProvider": "system",
      "translationPrompts": { "activeId": "standard", "custom": [] },
      "shortcuts": [
        { "id": "toggle-translate", "keystroke": null, "enabled": true },
        { "id": "open-settings", "keystroke": "mod+,", "enabled": true },
        { "id": "pin-translate", "keystroke": "mod+p", "enabled": true }
      ]
    },
    "profiles": []
  }
}
```

`formatVersion` 标识备份文件格式，`appVersion` 供诊断。`config` 按当前配置结构校验。用户文件视为不可信输入，不能把整个对象直接塞入 NSH Storage。

导出流程：宿主授权选择目标文件 → 设置模块获取并校验最新快照 → 从明确允许的配置类型编码 → 宿主写临时文件并确认原子替换成功。用户取消不写文件；不接受 UI 任意路径，不把整个 Storage（含 API Key 独立键）或日志打包。尚未接入敏感文件能力，授权与文件写入测试随该功能一起实现。

### 恢复流程

1. **选择、限额读取**：宿主文件选择，先限制备份文件大小，再解析 `format`、版本、字段与引用；上限根据届时存储配额制定，先拒绝超限输入。
2. **预检**　在内存中按当前配置结构校验各模块和跨对象引用。按当前平台检查快捷键；冲突、保留键或插件 schema 不可用时返回问题，不部分恢复、不静默更改。
3. **展示差异并确认**：显示将替换的配置类别 / 数量、需补密钥、缺失插件与快捷键问题。第一版只做整包替换，不自动合并或猜测 ID；明确提示会覆盖当前普通配置。
4. **保留恢复前快照**：用户确认后保存当前有效配置的可恢复副本，确认写成功再继续；失败就中止。当前配置损坏则中止自动恢复，另行确认人工保留与处理，不能静默丢弃。恢复前快照同样不含 `vadu.secret.*`。
5. **一次持久提交**：重新检查确认时的配置快照；确认期间配置改变则重新预览，不能覆盖较新的修改。整包校验通过后一次替换，并等待可靠落盘回执；失败保留原值，不提前宣布恢复成功。
6. **提交后生效**：刷新相关 UI 与实际业务绑定；插件缺失的 Profile 保持不可用、权限重新确认。导入文件绝不能自动安装执行插件或扩大权限。

此流程需要新增有类型的备份业务 API，但当前不声明虚构的生成签名。不把 Storage 调用当作数据库事务，也不承诺“配置文件 + Storage 密钥键 + 插件安装”具备跨系统原子性。

## 6. 验证边界

当前 TS 测试覆盖外观启动恢复、三个模块并发保存、配置往返、非法值 / 保留键 / 别名冲突 / 未知字段、并发读改写及失败后队列恢复、临时键表可绑定与唯一性，以及页面录入、冲突重试、取消 / 切页 / 生命周期、存储快照重开读取、单项重置、配额失败和 macOS / Windows / Linux 模拟平台语义。

macOS 原生前台宿主已验证 TS 录入、快照重开与重置，以及全局组合被占用时的失败提示和换键后系统接纳注册。原生录入测试需要 `--foreground`；默认后台运行会按生命周期规则取消录入。`tests/GlobalShortcuts.test.tsx` 以替身驱动系统回调，覆盖重复唤起、失焦隐藏与草稿恢复、最小化恢复、关闭重开、主窗口隐藏、换绑、录入暂停、注册失败及过期回调清理。

测试注入的 `storage` 是隔离的引擎快照，不能证明真实磁盘断电恢复、跨应用的 OS 全局按键触发或 Windows / Linux 原生键盘事件。备份落地还需专门覆盖不可信文件、格式校验、取消与覆盖确认、并发变更、磁盘满 / 无权限、原子替换失败、恢复前副本和发布构建。默认不兼容 Electron 旧备份；需要时另行确认格式和迁移授权。
