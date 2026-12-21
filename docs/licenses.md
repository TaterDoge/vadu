# 分发许可核对

Vadu 原创代码采用 [MIT](../LICENSE)。第三方代码、模型和图标保留其原有条件。见 [NOTICE](../NOTICE) 与[许可原文](../assets/licenses/)。以下是首版主要组件核查记录，范围不含完整传递依赖审计。

| 组件                                       | 许可与依据                                                                                                                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NSH、nsh-core、改编的 NSH 控件             | Apache-2.0，保留改编说明与原版权声明                                                                                                                                            |
| shadcn-nsh、Rig、修改后的 readmouse、RustO | MIT，各自许可原文随包提供                                                                                                                                                       |
| Lucide、Feather 及其他图标                 | Lucide 的 ISC 与 Feather 的 MIT 声明见许可目录，其他图标按各自许可使用                                                                                                          |
| Lingua 及语言模型、xcap                    | Cargo 包元数据声明 Apache-2.0                                                                                                                                                   |
| OCR 权重                                   | [RustO 0.4.1](https://docs.rs/crate/rusto-rs/0.4.1/source/README.md) 标明 PaddleOCR 权重为 Apache-2.0。首次使用时下载，未把模型权重打入安装包。替换模型或改为预装时需重新核对。 |

发版前检查macOS 的 `vadu.app/Contents/Resources/` 和 Windows ZIP 根目录中的 `LICENSE`、`NOTICE`、`assets/licenses/`，保留应用包内已有声明。针对各平台实际解析的 `.nsh/rust/Cargo.lock`、`bun.lock` 和运行时二进制另行核查传递依赖、字体及图标授权。不能从应用的 MIT 许可推断第三方素材可任意分发。

打包时 `scripts/package-notices.py` 针对 `.nsh/rust-describe` 中对应平台的应用执行 `cargo tree --locked`，将默认特性的常规依赖、来源链接和可用的包根目录许可文件汇总为安装包内的 `assets/licenses/Rust-dependencies.txt`。实际启用的特性可能不同，清单不能替代人工核查。macOS 核查发现未修改的 `option-ext 0.2.0` 使用 MPL-2.0，[对应源码](https://crates.io/api/v1/crates/option-ext/0.2.0/download)及许可入口已列入 NOTICE。
