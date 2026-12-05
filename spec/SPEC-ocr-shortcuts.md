# OCR 截图识别快捷键

Status: implemented；跨平台原生拖拽、模型首次下载和 Wayland portal 仍待发布宿主验证。

## Objective

提供两个可配置的全局快捷键：

1. **OCR 翻译**：准备本地模型后框选屏幕区域，识别并打开翻译浮窗立即翻译。
2. **OCR 复制**：识别框选区域并写入系统剪贴板，不打开或聚焦 Vadu 普通窗口。

OCR 默认以 **Spatial** 格式输出，尽量让后续 API 翻译保留文本行列位置。用户可关闭「保留 OCR 布局」；关闭后输出逐行 **text**。截图不落盘，不做图片缓存，识别完成后清零内存缓冲。

## Implementation

- Rust nshm：`ext/vadu-ocr` 使用 [xcap](https://github.com/nashaofu/xcap) 提供跨平台显示器截图，并使用 [rusto-rs](https://byrizki.com/rusto-rs/en/how-to/use-rust) 推理。
- OCR 默认模型为 rusto-rs 的 **PP-OCRv6 Tiny FP32**（`ppocrv6-tiny`）；依赖 rusto-rs 首次使用时自动下载。模型仅缓存于 `${dataDir}/ocr-models/rusto/`，不是截图缓存。
- 先准备模型再开启选区，避免模型下载期间保留截图。选区层是透明、非激活、不可聚焦的 overlay，不使用普通窗口激活宿主；xcap 负责截图，但不提供鼠标拖拽选区 UI，因此保留这个最小选择层。
- 鼠标松开后关闭选区层，再调用 xcap 截取选区；不提前截取或保留全屏快照。屏幕图片只在内存中经过 capture → OCR，任务完成后清零。
- `settings.ocr.preserveLayout` 为布尔值，默认 `true`。开启调用 rusto-rs `.as_spatial()`；关闭调用 `.as_lines()` 并返回纯文本。OCR 翻译把格式偏好一路传给翻译 API，Spatial 时要求翻译尽可能维持换行、缩进与列间空白。
- 不提供云端 OCR、用户可选模型或 OCR 图片历史。

### Official API references

- xcap `Monitor::all`, `capture_image`, `capture_region`: <https://github.com/nashaofu/xcap/blob/v0.9.11/src/monitor.rs>
- rusto-rs Rust setup, auto-download default model, `ImageSource`, `.as_spatial()`, `.as_lines()`: <https://byrizki.com/rusto-rs/en/how-to/use-rust>
- rusto-rs crate version and license: <https://crates.io/crates/rusto-rs/0.4.1>

## Configuration

```ts
export type OcrSettings = {
  preserveLayout: boolean;
};

export const defaultOcr: OcrSettings = { preserveLayout: true };
```

Settings page: **设置 → 服务商 → 识别 → 保留 OCR 布局**。

## Tests and validation

```sh
bun fmt --check
nsh check
nsh test "tests/OcrCapture.test.tsx"
nsh test "tests/OcrSettings.test.tsx"
nsh test "tests/OcrShortcuts.test.tsx"
cargo test --manifest-path ext/vadu-ocr/Cargo.toml
```

Headless tests cover selection geometry, cancellation, non-activating overlay options, setting defaults and persistence, Spatial/text translation instructions, screenshot-buffer clearing, late result discard, clipboard, and global shortcut wiring. Headless tests cannot prove platform-level pointer capture or native screen geometry.

Native validation remains required:

- macOS: Screen Recording permission, non-activating drag-selection, Retina coordinates, global shortcut, notification and clipboard.
- Windows: multi-display DPI and global shortcut.
- Linux X11: multi-display capture. Linux Wayland behavior depends on portal/compositor and requires recording supported environments.
- All platforms: first-run model download, offline reuse, model-cache location and application shutdown.

## Boundaries

- Keep API Keys, screenshots and OCR text out of logs and notifications.
- Don't store screenshot files or OCR history.
- No cloud OCR, custom model manager, plugin execution, or image translation in this slice.
- Model binaries are not committed to Git; licensing attribution is in `NOTICE`.
