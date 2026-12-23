# 发布流程

本文面向维护者。用户安装说明见[安装与更新](installation.md)。

## 发布前准备

1. `nsh.json` 的 `version` 使用三段数字版本号，`build` 每次发布递增，应用 ID 保持 `io.github.taterdoge.vadu`。
2. `updater.github` 指向 `TaterDoge/vadu`，`updater.publicKey` 填写 `nsh keygen` 生成的 `.pub`。公钥可以提交。私钥 `.secret` 需在仓库外安全备份，发布时由 GitHub Actions Secret 提供。
3. 在仓库 Actions Secrets 中新建 `NSH_UPDATE_SECRET`，值为 `.secret` 文件的原始文本，不要增加说明或代码块标记。不要将私钥提交到仓库、写入日志或放进发布附件。
4. 在 `changelog/unreleased.json` 的 `changes` 中追加条目：

   ```json
   {
     "type": "feature",
     "scope": "translation",
     "description": "中文说明"
   }
   ```

   `type` 和 `scope` 必须取 `src/feature/updater/changelog.ts` 中 `types` / `scopes` 已登记的值。`validateRelease` 允许客户端读取未知值以保持向前兼容，但仓库数据和 CI 会拒绝未登记的值。

5. 可选：需要额外说明时，提前编辑 `docs/releases/v<版本>.md`。脚本会把结构化更新内容放在前面，把手写内容放在「额外说明」下。
6. 不要手工编辑 `CHANGELOG.md`、`changelog/current.json` 或已归档的版本记录，它们由发布脚本生成。

## macOS 发布签名

标签发布使用一张固定的自签名代码签名证书，无需付费 Apple 开发者账号。将加密的 `.p12` 文件的 Base64 内容和导出密码分别保存到 Actions Secrets `MACOS_CERTIFICATE_P12_BASE64` 和 `MACOS_CERTIFICATE_PASSWORD`。请分开备份并妥善保管，切勿提交私钥或密码。更新清单仍使用独立的 `NSH_UPDATE_SECRET`。

工作流将证书导入临时钥匙串。`scripts/package-macos.py` 用 `RELEASE_CERTIFICATE` 固定证书指纹，校验应用 ID、签名和指定要求。缺少签名身份或校验失败会停止发布。使用 `codesign -d -r- .nsh/out/vadu.app` 可核对指定要求包含应用 ID 和 `certificate leaf`。证书到期或丢失需换证时，须更新指纹并提醒用户重新授权。不要在每次 CI 构建时生成新证书。

本地正式打包时将同一证书导入专用钥匙串，设置 `MACOS_SIGNING_KEYCHAIN` 为已解锁的钥匙串路径，运行 `MACOS_RELEASE=true python3 scripts/package-macos.py`。无需更改系统证书信任设置。普通手动试打包默认使用临时签名。自签名应用未通过 Apple 公证，首次打开可能受到系统限制。

## 结构化更新日志

- `changelog/unreleased.json`：只有 `changes`，记录下一次发布的条目。
- `changelog/<版本>.json`：完整的 `{ "version": "...", "changes": [...] }`，由 `release.mjs prepare` 归档。
- `changelog/current.json`：与 `nsh.json` 当前版本一致的完整记录，随应用打包；由 prepare 同步并校验。

准备发布时先预览，再执行：

```sh
bun scripts/release.mjs patch --dry-run
bun scripts/release.mjs patch
```

`prepare` 会：

1. 检查版本、构建号、本地标签和工作树是否干净。
2. 校验 `unreleased` 非空、类型和模块已登记、目标版本还没有记录，并核对 `changelog/current.json`。
3. 归档 `changelog/<新版本>.json`，清空 `unreleased`，同步 `changelog/current.json`。
4. 重新生成 `CHANGELOG.md` 和 `docs/releases/v<新版本>.md`。
5. 运行 `nsh check` 和 `nsh test`。任一步失败时只回滚仍保持脚本写入内容的文件，避免覆盖检查期间的其他编辑。

发布前可随时运行：

```sh
bun scripts/changelog.mjs --check
```

它会同时校验 `nsh.json`、`changelog` 最新版本、`current.json`、`unreleased.json`，以及所有条目的类型和模块是否已登记。

## 标签发布

**推送版本标签会自动发布正式版。** Release 独立于 CI，不等待交互测试。先确认目标提交的 CI 已通过，复核更新说明，并验收 `main` 上 Release 生成的安装包。确认本地 HEAD 对应已验收的提交后再创建并推送标签。

```sh
git tag -a v0.2.0 -m 'Vadu 0.2.0'
git push origin v0.2.0
```

推送 `v*` 标签后，[Release 工作流](../.github/workflows/release.yml) 执行以下步骤。

1. macOS Apple Silicon、Windows x64、Windows ARM64 和 Linux x86_64 并行校验标签版本、运行 Rust 测试并打包。macOS 使用固定自签名证书并校验证书指纹及应用 ID。
2. 生成最终安装包和 NSH 更新包。macOS 更新包在写入许可声明、启动台图标并重新签名后重打，包含最终应用的签名和资源；Windows ZIP 通过程序的 PE 文件头核对架构，ARM64 版还要在原生运行器解压并启动 15 秒。Windows 打包脚本修正协议注册项，把许可声明放进 `vadu/` 应用目录，并校验 `vadu/nsh/assets/nsh-updater.json`。
   Linux 将许可声明写入 `vadu/` 后重新归档，解压检查动态库，并在 D-Bus 和 Xvfb 中启动 15 秒。提前退出或日志包含 panic、uncaught 时构建失败。
3. 四个打包任务成功后聚合更新记录。工作流用 `gh api repos/<仓库>/releases --paginate` 分页读取已发布的 Release，排除草稿、预发布和未来版本，加上当前版本，生成 `{ "releases": [...] }` JSON。已发布稳定版缺少 `changelog/<版本>.json`、本地历史记录找不到对应的 GitHub Release、版本重复或当前版本已作为稳定版发布时，步骤直接失败，避免分页不全导致静默漏版。该 JSON 作为 `nsh update-manifest --notes dist/update-notes.json` 的输入写入签名清单，应用内筛选所有高于安装版本且不高于目标版本的记录，按变更类型和功能模块汇总。
4. 由当前版本记录生成 `dist/release-notes.md`，并把 `docs/releases/v<版本>.md` 的手写内容作为额外说明。使用 `NSH_UPDATE_SECRET` 调用 `nsh update-manifest`，以 `https://github.com/TaterDoge/vadu/releases/download/<标签>` 为 `--base-url`，生成 `latest.json` 和 `latest.json.sig`。私钥仅写入运行器临时目录的 `0600` 文件，步骤结束时删除，不会出现在命令行参数或日志中；`nsh update-manifest` 会先核对私钥与 `nsh.json` 的 `updater.publicKey`。
5. 校验清单签名、四个架构的下载地址、SHA-256、文件大小和更新说明，然后生成 `SHA256SUMS.txt`。
6. 用 `dist/release-notes.md` 作为 Release body 创建 **draft**（草稿）GitHub Release，上传安装包、更新包、清单、签名和校验和，并核对上传后的附件列表。附件齐全后自动将草稿公开为正式版。若附件校验失败，工作流停止，草稿保持未发布。

## 附件

| 文件                               | 用途                                               |
| ---------------------------------- | -------------------------------------------------- |
| `vadu-macos-arm64.dmg`             | macOS 手动下载与安装，保持原地址                   |
| `vadu-windows-x86_64.zip`          | Windows 手动下载与安装，保持原地址                 |
| `vadu-windows-aarch64.zip`         | Windows ARM64 手动下载与安装                       |
| `vadu-<版本>-macos-aarch64.tar.gz` | macOS 应用内更新包                                 |
| `vadu-<版本>-windows-x86_64.zip`   | Windows 应用内更新包，与手动 ZIP 内容一致          |
| `vadu-<版本>-windows-aarch64.zip`  | Windows ARM64 应用内更新包，与手动 ZIP 内容一致    |
| `vadu-linux-x86_64.tar.gz`         | Linux 手动下载与安装                               |
| `vadu-<版本>-linux-x86_64.tar.gz`  | Linux 应用内更新包，与手动下载包内容一致           |
| `latest.json`                      | 签名更新清单，`nsh/updater` 从 Latest Release 读取 |
| `latest.json.sig`                  | 清单的 Ed25519 签名                                |
| `SHA256SUMS.txt`                   | 所有附件的 SHA-256                                 |

## 发布后验收

1. 确认 Releases 页面显示 **Latest**，检查标签、标题、更新说明、附件和 `SHA256SUMS.txt`，下载并复验 DMG、Windows ZIP 和 Linux tar.gz。
2. 确认 `releases/latest/download/latest.json` 可访问。`nsh/updater` 只读取已发布、非预发布的 Latest Release。
3. 在干净的用户环境安装上一版，使用「关于」页面检查更新，分别验证下载、立即重启和退出时安装。macOS 从临时签名切换到固定自签名证书时需测试重新授权。再用同一证书签名的两个递增版本测试，旧版开启屏幕录制与辅助功能，升级后确认权限页仍显示已授权，并实际执行截图和划词。
4. 已公开版本有问题时发布新版本修复，不要移动或覆盖已发布标签，也不要手工修改已发布的签名清单。

## 本地打包与测试

```sh
bun scripts/changelog.mjs --check
bun fmt --check
bun test scripts/*.test.mjs
python3 -m unittest scripts/package_test.py
python3 scripts/package-macos.py
python3 scripts/package-windows.py
bash scripts/package-linux.sh
```

macOS 脚本输出 `.nsh/out/vadu-macos-arm64.dmg`、`.nsh/out/vadu-macos-arm64.zip` 和 `.nsh/out/vadu-<版本>-macos-aarch64.tar.gz`。Windows 脚本输出 `.nsh/out/vadu-windows-<架构>.zip` 和 `.nsh/out/vadu-<版本>-windows-x86_64.zip`。Linux 脚本输出 `.nsh/out/vadu-linux-x86_64.tar.gz` 和同内容的 `vadu-<版本>-linux-x86_64.tar.gz`。在对应平台运行各自的打包脚本。Release 打包前运行 Rust 测试，类型检查与无界面测试由 CI 执行。生成的 JSON 和 Markdown 按 `bun fmt` 的格式输出，提交前应通过 `bun fmt --check`。

`nsh update-manifest --help` 列出清单参数。不要把 `--base-url` 省略为相对地址：GitHub 的 `releases/latest/download/` 会随版本移动，已发出的旧清单可能下载失败。本仓库的 `--notes` 传入聚合后的 JSON，供应用内更新历史解析；GitHub Release 正文由 `--notes-file dist/release-notes.md` 单独提供。

## 发布构建缓存

推送应用代码到 `main` 会并行触发 CI 和 Release。PR 只触发 CI。两条工作流分别使用 `native-shell/setup-nsh` 安装 NSH、使用 `Swatinem/rust-cache` 恢复 Rust 依赖。只有 `main` 写入 Rust 缓存，CI 失败时也会尝试保存。PR 和标签可以读取 `main` 的对应缓存。

升级工具链或修改依赖后，等 `main` 上的 Release 打包完成再推送版本标签，便于复用新缓存。也可手动运行 Release 预热。新提交会取消同一分支上正在运行的旧打包任务，同一 PR 的旧 CI 也会取消。标签发布不会被新提交取消。
