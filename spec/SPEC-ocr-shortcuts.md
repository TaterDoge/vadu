# OCR 截图识别快捷键

Status: implemented；跨平台原生拖拽、模型首次下载和 Wayland portal 仍待发布宿主验证。

## Objective

提供两个可配置的全局快捷键：

1. **OCR 翻译**：准备本地模型后框选屏幕区域，取图后立即打开翻译浮窗，在原文复制按钮旁显示识别状态；识别成功后自动翻译。隐藏、关闭浮窗或编辑原文会取消本次识别。
2. **OCR 复制**：识别框选区域并写入系统剪贴板，不主动打开翻译窗口。

OCR 默认以 **Spatial** 格式输出，尽量让后续 API 翻译保留文本行列位置。用户可关闭「保留 OCR 布局」；关闭后输出逐行 **text**。截图不落盘，不做图片缓存，识别完成后清零内存缓冲。

## Implementation

- Rust nshm：`ext/vadu-ocr` 使用 [xcap](https://github.com/nashaofu/xcap) 提供跨平台显示器截图，并使用 [rusto-rs](https://byrizki.com/rusto-rs/en/how-to/use-rust) 推理。
- OCR 基座模型为 rusto-rs 的 **PP-OCRv6 Tiny FP32**（`ppocrv6-tiny`），识别中、英与拉丁文字；另有韩文（`lang: ko`，PP-OCRv5 Korean）与日文（`lang: ja`，PP-OCRv4 Japan）两个识别器共用同一检测模型。依赖 rusto-rs 首次使用时自动下载，合计约 30 MB。模型仅缓存于 `${dataDir}/ocr-models/rusto/`，不是截图缓存。
- 基座读不出日文、韩文，但会把它们读成汉字。识别先用基座逐行识别：结果没有汉字就直接采用；否则依次用韩文、日文识别器，出现置信度不低于 0.9 的谚文或假名时采用对应识别器，其余仍用基座。只有汉字的日文仍会被基座读成中文。韩文或日文识别器下载失败时退回基座，OCR 仍可用，但这两种文字会被读成汉字。
- 先准备模型再开启选区，避免模型下载期间保留截图。选区层是透明、非激活、不可聚焦的 overlay，不使用普通窗口激活宿主；xcap 负责截图，但不提供鼠标拖拽选区 UI，因此保留这个最小选择层。
- 打开选区层前隐藏 Vadu 的可见窗口，包括设置、翻译和划词浮标。鼠标松开后关闭选区层，再确认所有窗口已隐藏，才调用 xcap 截取选区。
- 截图成功、取消或失败后，设置窗口保持隐藏；其他窗口仅恢复本次截图所隐藏的窗口。屏幕图片只在内存中经过 capture → OCR，任务完成后清零。
- 每张截图只检测并裁切一次，三个识别器复用裁图。检测通常使用接近截图原始尺度的输入，只适度放大极小选区、缩小过大的检测图；识别仍使用原始像素裁图。
- `settings.ocr.preserveLayout` 为布尔值，默认 `true`。开启使用 RustO 的空间排版函数处理已有文字和坐标；关闭时返回逐行 **text**，两种模式都不会为排版重新推理。OCR 翻译把格式偏好一路传给翻译 API，Spatial 时要求翻译尽可能维持换行、缩进与列间空白。
- 不提供云端 OCR、用户可选模型或 OCR 图片历史。

### Official API references

- xcap `Monitor::all`, `capture_image`, `capture_region`: <https://github.com/nashaofu/xcap/blob/v0.9.11/src/monitor.rs>
- rusto-rs Rust setup, auto-download default model, `TextDetector`, `TextRecognizer`: <https://byrizki.com/rusto-rs/en/how-to/use-rust>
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

Headless tests cover selection geometry, cancellation, non-activating overlay options, setting defaults and persistence, Spatial/text translation instructions, screenshot-buffer clearing, progress visible before inference returns, late result discard, clipboard, and global shortcut wiring. Headless tests cannot prove platform-level pointer capture or native screen geometry.

Native validation remains required:

- macOS: Screen Recording permission, non-activating drag-selection, Retina coordinates, global shortcut, notification and clipboard. With Settings and the pinned Translate window visible, confirm both disappear before selection, are absent from the capture, and return after capture or cancellation.
- Windows: multi-display DPI and global shortcut.
- Linux X11: multi-display capture. Linux Wayland behavior depends on portal/compositor and requires recording supported environments.
- All platforms: first-run model download, offline reuse, model-cache location and application shutdown.

## Boundaries

- Keep API Keys, screenshots and OCR text out of logs and notifications.
- Don't store screenshot files or OCR history.
- No cloud OCR, custom model manager, plugin execution, or image translation in this slice.
- Model binaries are not committed to Git; licensing attribution is in `NOTICE`.
