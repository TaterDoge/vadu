# OCR 截图识别快捷键

Status: implemented；跨平台原生拖拽、模型首次下载和 Wayland portal 仍待发布宿主验证。

## Objective

提供两个可配置的全局快捷键：

1. **OCR 翻译**：触发快捷键即冻结当前屏幕并框选区域；松开鼠标立即打开翻译浮窗显示识别状态，裁切与模型准备在后台进行，识别成功后自动翻译。隐藏、关闭浮窗或编辑原文会取消本次识别。
2. **OCR 复制**：识别框选区域并写入系统剪贴板，不主动打开翻译窗口。

OCR 以 **Spatial** 格式输出，尽量让后续 API 翻译保留文本行列位置。截图不落盘，不做图片缓存，识别完成后清零内存缓冲。

## Implementation

- Rust nshm：`ext/vadu-ocr` 使用 [xcap](https://github.com/nashaofu/xcap) 提供跨平台显示器截图，并使用 [rusto-rs](https://byrizki.com/rusto-rs/en/how-to/use-rust) 推理。
- OCR 基座模型为 rusto-rs 的 **PP-OCRv6 Tiny FP32**（`ppocrv6-tiny`），识别中、英与拉丁文字；另有韩文（`lang: ko`，PP-OCRv5 Korean）与日文（`lang: ja`，PP-OCRv4 Japan）两个识别器共用同一检测模型。依赖 rusto-rs 首次使用时自动下载，合计约 30 MB。模型仅缓存于 `${dataDir}/ocr-models/rusto/`，不是截图缓存。
- 基座读不出日文、韩文，但会把它们读成汉字。识别先用基座逐行识别：结果没有汉字就直接采用；否则依次用韩文、日文识别器，出现置信度不低于 0.9 的谚文或假名时采用对应识别器，其余仍用基座。只有汉字的日文仍会被基座读成中文。韩文或日文识别器下载失败时退回基座，OCR 仍可用，但这两种文字会被读成汉字。
- 模型准备与屏幕冻结、选区、裁切并行；选区确认后立即开窗，再裁切冻结帧并等待模型准备，截屏只在快捷键触发时发生一次。选区层是透明、非激活、不可聚焦的 overlay，不使用普通窗口激活宿主；xcap 负责截图，但不提供鼠标拖拽选区 UI，因此保留这个最小选择层。
- 打开选区层前隐藏 Vadu 的可见窗口。快捷键触发时冻结所有显示器，选区层显示这张静态画面；鼠标松开后关闭选区层并立即打开翻译浮窗，再裁切冻结像素，不再读取当前屏幕。裁切期间新开的窗口不会进入截图。
- 冻结帧只在内存中经过 freeze → crop → OCR；裁切后原生 RGBA 像素立即释放并清零，取消或失败也会释放。截图成功、取消或失败后，设置窗口保持隐藏；其他窗口仅恢复本次截图所隐藏的窗口。
- 每张截图只检测并裁切一次，三个识别器复用裁图。检测通常使用接近截图原始尺度的输入，只适度放大极小选区、缩小过大的检测图；识别仍使用原始像素裁图。
- 识别结果使用 RustO 的空间排版函数处理已有文字和坐标，始终返回 **Spatial** 文本，不会为排版重新推理。OCR 翻译直接使用该结果，并要求翻译 API 尽可能维持换行、缩进与列间空白。
- 不提供云端 OCR、用户可选模型或 OCR 图片历史。

### Official API references

- xcap `Monitor::all`, `capture_image`: <https://github.com/nashaofu/xcap/blob/v0.9.11/src/monitor.rs>
- rusto-rs Rust setup, auto-download default model, `TextDetector`, `TextRecognizer`: <https://byrizki.com/rusto-rs/en/how-to/use-rust>
- rusto-rs crate version and license: <https://crates.io/crates/rusto-rs/0.4.1>

## Tests and validation

```sh
bun fmt --check
nsh check
nsh test "tests/OcrCapture.test.tsx"
nsh test "tests/OcrShortcuts.test.tsx"
cargo test --manifest-path ext/vadu-ocr/Cargo.toml
```

Headless tests cover frozen-frame display and cropping, selection geometry, cancellation, non-activating overlay options, Spatial translation instructions, screenshot-buffer clearing, progress visible before inference returns, late result discard, clipboard, and global shortcut wiring. Headless tests cannot prove platform-level pointer capture or native screen geometry.

Native validation remains required:

- macOS: Screen Recording permission, non-activating drag-selection, Retina coordinates, global shortcut, notification and clipboard. With Settings and the pinned Translate window visible, confirm both disappear before selection, are absent from the capture, and return after capture or cancellation. With a video or animated page under the overlay, confirm the overlay and OCR both keep the frame captured at the hotkey press.
- Windows: multi-display DPI and global shortcut.
- Linux X11: multi-display capture. Linux Wayland behavior depends on portal/compositor and requires recording supported environments.
- All platforms: first-run model download, offline reuse, model-cache location and application shutdown.

## Boundaries

- Keep API Keys, screenshots and OCR text out of logs and notifications.
- Don't store screenshot files or OCR history.
- No cloud OCR, custom model manager, plugin execution, or image translation in this slice.
- Model binaries are not committed to Git; licensing attribution is in `NOTICE`.
