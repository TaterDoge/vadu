# Vadu

[简体中文](README.md) · [Releases](https://github.com/TaterDoge/vadu/releases) · [Report an issue](https://github.com/TaterDoge/vadu/issues)

Vadu is a desktop translator built with NSH. Compare streaming translations from multiple providers in one window, look up words, analyse English sentences and translate text from screenshots. Bring your own model provider and API key.

## Install the preview

Vadu builds target Apple Silicon Macs running macOS 15 or later, Windows x64, Windows ARM64 and Linux x86_64. Check Releases for available assets. Verify the downloaded file against `SHA256SUMS.txt` before opening it. Preview builds lack Apple Developer ID signing, notarization and Windows code signing. Your system may block them.

- On macOS, open `vadu-macos-arm64.dmg`, drag `vadu.app` to Applications, then eject the disk image and launch Vadu from Applications.
- On Windows, choose `vadu-windows-x86_64.zip` for x64 or `vadu-windows-aarch64.zip` for ARM64. Extract the entire ZIP and run `vadu/vadu.exe` with its adjacent files intact.
- On Linux x86_64, extract `vadu-linux-x86_64.tar.gz` into a writable directory and run `./vadu/vadu`. Keep the entire extracted folder together. The build targets Ubuntu 24.04.

Check for stable releases in Settings → About or from the tray. New installations check GitHub every six hours and automatically download updates they can install. With automatic checks enabled, Vadu checks immediately on startup and whenever Settings gains focus. The interval applies only to scheduled checks. Opening the translation window does not trigger a check.

When an update is available, click the circled up arrow in the translation toolbar or beside the version number in the Settings sidebar to open Settings → About. Once the download finishes, a notification appears in Settings once per version. You can turn off automatic checks or downloads in Settings → About. After downloading, choose to restart now or install when quitting from the tray. Users on v0.1.0 need to install an update-enabled build manually first.

Open Settings → About → Update details to review every stable release since your installed version, grouped by change type and feature. When no update is pending, the installed release notes are available offline.

## Get started

1. Add a provider using Chat Completions, Responses or Anthropic Messages. Enter a trusted HTTPS endpoint and API key, then select a model.
2. Assign a global shortcut, open the translation window and press Enter to translate. Use Shift+Enter for a new line. Press `⌘C` (`Ctrl+C` on Windows and Linux) to copy the first provider’s translation. Selected text takes precedence. Press `⌘W` on macOS or `Ctrl+W` on Windows to hide the active settings or translation window. Open settings again from the menu bar or tray.
3. On macOS, grant Accessibility access for selection translation or Screen Recording access for screenshots only if needed. Vadu checks its OCR models at startup and when Settings gains focus. It downloads missing or damaged files in the background (about 30 MB for a full install). Track progress or retry at the bottom of the expanded settings sidebar. Recognition runs locally.

On macOS, Windows and Linux X11, drag to select text or double-click a word in another app. The translation icon stays next to the point where you released the mouse. Hover over it or click to translate. The source app must expose the selection. X11 uses PRIMARY and window placement depends on the window manager. Wayland controls window placement and has no selection icon.

**Privacy** · API keys and WebDAV login details (saved as soon as all fields are filled in) are stored in plain text in local `storage.json`. Translation providers receive text and prompts. Dictionary routing may call a separate model. Online speech services receive text to read aloud. Opening a translation link can submit text immediately. Local and WebDAV backups are unencrypted. Each export or upload excludes provider API keys by default. If you include them, anyone with access to the file can read them. Never share storage files. [Report security issues privately](SECURITY.md).

### Model reasoning

By default Vadu sends five common reasoning controls together for translations, dictionary lookups, classification and model checks, including custom model IDs. Some endpoints reject extra fields. In the provider’s advanced settings you can select a single control format, set an effort level, use [models.dev](https://models.dev/) capability matching or skip automatic controls for each model. Matching uses the selected model ID and shows the suggested field or the reason matching was skipped. With ten or more models, you can search by ID. Removing a model clears its override. Manual reasoning parameters in provider options take precedence across all models. Sentence analysis and requests with the global switch off skip Vadu’s presets. The underlying SDK may still supply protocol defaults.

Vadu omits temperature and output schema parameters when all matching catalog entries mark them unsupported. For Anthropic Messages, setting `top_p` or enabling adaptive or extended thinking in provider options also suppresses temperature.

Vadu v0.4.0 requires complete backups. Older exports without `settings.general.thinkingStrategy` cannot be imported directly. Check your local settings and export a fresh backup after upgrading.

## Development

Install Rust, NSH 0.11.1 and Bun 1.5.0. Run `bun install --frozen-lockfile`, then `nsh run`. Check changes with `bun fmt --check`, `nsh check` and `nsh test`. See the [development guide](docs/README.md) and [contribution guide](CONTRIBUTING.md) in Chinese.

Vadu's original code is available under the [MIT License](LICENSE). [Third-party notices](NOTICE) apply separately.
