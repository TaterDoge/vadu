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

标签发布和补建草稿复用一张固定的自签名代码签名证书，无需付费 Apple 开发者账号。将加密的 `.p12` 文件的 Base64 内容和导出密码分别保存到 Actions Secrets `MACOS_CERTIFICATE_P12_BASE64` 和 `MACOS_CERTIFICATE_PASSWORD`。请分开备份并妥善保管，切勿提交私钥或密码。更新清单仍使用独立的 `NSH_UPDATE_SECRET`。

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

确认本地 HEAD 是已验收的提交后创建并推送标签：

```sh
git tag -a v0.2.0 -m 'Vadu 0.2.0'
git push origin v0.2.0
```

推送 `v*` 标签后，Vadu 工作流会：

1. 在 macOS Apple Silicon 和 Windows x64 上运行检查、测试和打包。macOS 使用固定自签名证书并校验证书指纹及应用 ID。
2. 生成最终安装包和 NSH 更新包。macOS 更新包在写入许可声明、启动台图标并重新签名后重打，包含最终应用的签名和资源；Windows ZIP 修正协议注册项，把许可声明放进 `vadu/` 应用目录，并校验 `vadu/nsh/assets/nsh-updater.json`。
3. 聚合更新记录。工作流用 `gh api repos/<仓库>/releases --paginate` 分页读取已发布的 Release，排除草稿、预发布和未来版本，加上当前版本，生成 `{ "releases": [...] }` JSON。已发布稳定版缺少 `changelog/<版本>.json`、本地历史记录找不到对应的 GitHub Release、版本重复或当前版本已作为稳定版发布时，步骤直接失败，避免分页不全导致静默漏版。该 JSON 作为 `nsh update-manifest --notes dist/update-notes.json` 的输入写入签名清单，应用内筛选所有高于安装版本且不高于目标版本的记录，按变更类型和功能模块汇总。
4. 由当前版本记录生成 `dist/release-notes.md`，并把 `docs/releases/v<版本>.md` 的手写内容作为额外说明。使用 `NSH_UPDATE_SECRET` 调用 `nsh update-manifest`，以 `https://github.com/TaterDoge/vadu/releases/download/<标签>` 为 `--base-url`，生成 `latest.json` 和 `latest.json.sig`。私钥仅写入运行器临时目录的 `0600` 文件，步骤结束时删除，不会出现在命令行参数或日志中；`nsh update-manifest` 会先核对私钥与 `nsh.json` 的 `updater.publicKey`。
5. 校验清单签名、两个平台的下载地址、SHA-256、文件大小和更新说明，然后生成 `SHA256SUMS.txt`。
6. 用 `dist/release-notes.md` 作为 Release body 创建 **draft**（草稿）GitHub Release，上传安装包、更新包、清单、签名和校验和，并核对上传后的附件列表。工作流不会自动发布，也不会创建 Latest。

## 附件

| 文件                               | 用途                                               |
| ---------------------------------- | -------------------------------------------------- |
| `vadu-macos-arm64.dmg`             | macOS 手动下载与安装，保持原地址                   |
| `vadu-windows-x86_64.zip`          | Windows 手动下载与安装，保持原地址                 |
| `vadu-<版本>-macos-aarch64.tar.gz` | macOS 应用内更新包                                 |
| `vadu-<版本>-windows-x86_64.zip`   | Windows 应用内更新包，与手动 ZIP 内容一致          |
| `latest.json`                      | 签名更新清单，`nsh/updater` 从 Latest Release 读取 |
| `latest.json.sig`                  | 清单的 Ed25519 签名                                |
| `SHA256SUMS.txt`                   | 所有附件的 SHA-256                                 |

草稿不会提供给应用内更新。发布后，`nsh/updater` 只读取已发布、非预发布的 Latest Release；因此正式版发布时不要勾选 **Set as a pre-release**。GitHub 会把最新的正式发布标为 Latest。

## 审核与发布

1. 打开草稿，确认标签、标题、附件、`SHA256SUMS.txt` 和生成的 Release body 完整。下载并复验 DMG 和 Windows ZIP。
2. 确认 body 中的结构化更新内容、升级影响和额外说明准确；需要补充时在草稿页面编辑。
3. 在干净的用户环境安装上一版，使用「关于」页面检查更新，分别验证下载、立即重启和退出时安装。macOS 从临时签名切换到固定自签名证书时需测试重新授权。再用同一证书签名的两个递增版本测试，旧版开启屏幕录制与辅助功能，升级后确认权限页仍显示已授权，并实际执行截图和划词。
4. 确认无误后点击 **Publish release**。正式版不要勾选预发布；发布后确认 Releases 页面显示 **Latest**，并确认 `releases/latest/download/latest.json` 可访问。
5. 已公开的版本有问题时发布新版本修复，不要移动或覆盖已发布标签。草稿附件有误可以删除重建草稿；已发布的签名清单不要手工修改。

## 本地打包与测试

```sh
bun scripts/changelog.mjs --check
bun fmt --check
bun test scripts/*.test.mjs
python3 -m unittest scripts/package_test.py
python3 scripts/package-macos.py
python3 scripts/package-windows.py
```

macOS 脚本输出 `.nsh/out/vadu-macos-arm64.dmg`、`.nsh/out/vadu-macos-arm64.zip` 和 `.nsh/out/vadu-<版本>-macos-aarch64.tar.gz`。Windows 脚本输出 `.nsh/out/vadu-windows.zip` 和 `.nsh/out/vadu-<版本>-windows-x86_64.zip`。工作流会在打包前运行 `nsh check` 和 `nsh test`，并由工作流在两个平台生成最终附件。生成的 JSON 和 Markdown 按 `bun fmt` 的格式输出，提交前应通过 `bun fmt --check`。

`nsh update-manifest --help` 列出清单参数。不要把 `--base-url` 省略为相对地址：GitHub 的 `releases/latest/download/` 会随版本移动，已发出的旧清单可能下载失败。本仓库的 `--notes` 传入聚合后的 JSON，供应用内更新历史解析；GitHub Release 正文由 `--notes-file dist/release-notes.md` 单独提供。

## 发布构建缓存

两个打包工作流共用 `.github/actions/nsh-package`。测试结束后才恢复 Cargo 的 `runner` 目录，打包并校验成功后保存。缓存按平台、架构、NSH 和 Rust 工具链隔离。依赖清单、锁文件或打包脚本变更时，可复用相同工具链的旧依赖，由 Cargo 判断重编范围。每次仍会执行打包脚本和产物校验。

GitHub Actions 的标签缓存仅对同一标签可见。首次启用缓存或升级工具链后，可以在 `main` 上手动运行 **Vadu**，保持 `retry_draft` 关闭。成功后，后续标签可读取默认分支的缓存。分支推送和 PR 均不会自动触发构建或测试。可在 `Package` 步骤中查看缓存命中情况和 `Built the release runner` 耗时。
