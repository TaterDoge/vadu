# Vadu

[简体中文](README.md) · [Releases](https://github.com/TaterDoge/vadu/releases) · [Report an issue](https://github.com/TaterDoge/vadu/issues)

Vadu is a desktop translator built with NSH. Compare streaming translations from multiple providers in one window, look up words, analyse English sentences and translate text from screenshots. Bring your own model provider and API key.

## Install the preview

The first preview targets Apple Silicon Macs and Windows x64. Check Releases for available assets. Verify the downloaded file against `SHA256SUMS.txt` before opening it. Preview builds lack Apple Developer ID signing, notarization and Windows code signing. Your system may block them.

- On macOS, open `vadu-macos-arm64.dmg`, drag `vadu.app` to Applications, then eject the disk image and launch Vadu from Applications.
- On Windows, extract all of `vadu-windows-x86_64.zip` and run `vadu/vadu.exe` with its adjacent files intact.

## Get started

1. Add a provider using Chat Completions, Responses or Anthropic Messages. Enter a trusted HTTPS endpoint and API key, then select a model.
2. Assign a global shortcut, open the translation window and press Enter to translate. Use Shift+Enter for a new line. Open settings again from the menu bar or tray.
3. On macOS, grant Accessibility access for selection translation or Screen Recording access for screenshots only if needed. OCR downloads models on first use and recognises text locally.

**Privacy** · API keys are stored in plain text in local `storage.json`. Translation providers receive text and prompts. Dictionary routing may call a separate model. Online speech services receive text to read aloud. Opening a translation link can submit text immediately. Local and WebDAV backups contain unencrypted preferences and prompts but exclude separately stored keys. Never share storage files. [Report security issues privately](SECURITY.md).

## Development

Install Rust, NSH 0.10.1 and Bun 1.5.0. Run `bun install --frozen-lockfile`, then `nsh run`. Check changes with `bun fmt --check`, `nsh check` and `nsh test`. See the [development guide](docs/README.md) and [contribution guide](CONTRIBUTING.md) in Chinese.

Vadu's original code is available under the [MIT License](LICENSE). [Third-party notices](NOTICE) apply separately.
