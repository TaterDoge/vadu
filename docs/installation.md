# 安装与更新

打开 [Vadu Releases](https://github.com/TaterDoge/vadu/releases)，选择具体版本并展开 **Assets**。首版计划以 **Pre-release** 发布。若页面没有对应附件，该平台暂未提供下载。GitHub 自动生成的 Source code 是源码。请使用可信来源，阅读版本说明和[隐私提示](privacy.md)。

| 平台                | 下载文件                  | 启动方法                                                            |
| ------------------- | ------------------------- | ------------------------------------------------------------------- |
| macOS Apple Silicon | `vadu-macos-arm64.zip`    | 用访达解压，将 `vadu.app` 拖到「应用程序」，双击启动。              |
| Windows x64         | `vadu-windows-x86_64.zip` | 选择「全部解压」，保留目录结构，打开 `vadu` 文件夹中的 `vadu.exe`。 |

macOS 版要求 macOS 14 或更高版本，采用临时签名校验应用包完整性。初期构建未配置 Apple Developer ID 签名、公证或 Windows 代码签名。系统可能警告或阻止启动。来源不明或文件受损时停止安装，勿关闭系统安全防护。

## 核对下载文件

下载同一版本的 `SHA256SUMS.txt`。在下载目录运行对应命令，将结果与文件中同名 ZIP 的哈希逐位比对，字母大小写无关。若不一致，请丢弃 ZIP。校验值可发现传输损坏，不能代替发布者签名。

macOS 终端

```sh
shasum -a 256 vadu-macos-arm64.zip
```

Windows PowerShell

```powershell
Get-FileHash -Algorithm SHA256 .\vadu-windows-x86_64.zip
```

## 首次启动与更新

首次启动按引导添加服务商、选择模型并绑定快捷键。之后默认后台运行，从菜单栏或系统托盘打开设置。macOS 使用划词或截图功能时按需授权。详见[入门说明](../README.md#第一次翻译)。

升级前从「备份恢复」导出 JSON，妥善保存并另行保管密钥。通过托盘退出旧版，解压新版到独立目录，确认可启动和读取配置再移除旧版程序。应用 ID 为 `com.example.vadu` 的开发构建与新版本使用不同数据目录。请在旧版中先导出，再在新版中手动恢复可信备份并重新输入 API Key。恢复会覆盖现有配置。
