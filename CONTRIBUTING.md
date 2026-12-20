# 参与 Vadu

先查阅 [Issue](https://github.com/TaterDoge/vadu/issues) 与[开发指南](docs/README.md)。较大改动建议先讨论平台范围和验收方式。安全问题请[私下报告](SECURITY.md)。

1. Fork 仓库，从最新 `main` 创建 `feat/`、`fix/` 或 `docs/` 分支。安装 Bun、Rust 和 NSH，执行 `bun install --frozen-lockfile`。
2. 一个 PR 聚焦一个问题，为行为变更添加回归用例。执行 `bun fmt --check`、`nsh check`、`nsh test`。涉及原生功能时补充实机结果。
3. 用 `fix(ocr): 修复多屏截图偏移` 这样的标题说明影响。提交到自己的分支，向 `main` 发起 PR，列出已验证和未验证的平台。用虚构内容演示，勿提交凭据、个人配置或 `.nsh/`。
4. 更新相关说明。新增依赖或改编外部代码时注明来源和许可，并核查再分发条件。原创贡献按本项目 [MIT 许可](LICENSE) 提交，第三方材料保留各自许可。

维护者按 PR 内容选择 `feature`、`bug`、`performance`、`enhancement`、`documentation` 或 `dependencies`。涉及不兼容变更时优先标记 `breaking-change`，补充升级说明。
