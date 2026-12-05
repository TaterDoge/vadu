# OCR Refactor Plan

Status: implementation complete; headless suites pass, native platform verification pending.

## Requirements

1. Use `xcap` for selected-region screenshots.
2. Use `rusto-rs` with default PP-OCRv6 Tiny FP32 model.
3. Never persist screenshot images. Prepare model before opening selector; clear PNG/RGB buffers immediately after OCR.
4. Default to Spatial OCR output. `settings.ocr.preserveLayout` defaults to `true`; `false` returns line text and uses ordinary translation prompt.
5. Keep OCR copy independent of translation windows. Use a non-activating, non-focusable overlay only for mouse drag selection.

## Design

- Native Rust nshm owns xcap region capture, rusto-rs engine initialization, OCR and buffer cleanup.
- TypeScript owns settings, selector lifecycle, request cancellation, translation/copy delivery and safe notifications.
- rusto-rs model files may persist under `${dataDir}/ocr-models/rusto/`; screenshot bytes may not.
- xcap provides capture APIs but not drag-selection UI; retain a transparent overlay that does not activate/focus the application.
- Spatial translation request includes an explicit instruction to preserve line breaks and horizontal whitespace.

## Verification

Run `bun fmt --check`, `nsh check`, `nsh test`, and `cargo test --manifest-path ext/vadu-ocr/Cargo.toml`. Then validate pointer capture, native screen coordinates, model download/cache, permissions, clipboard and notifications on macOS / Windows / Linux X11; document Wayland portal constraints.

Official references:

- xcap 0.9.11: <https://github.com/nashaofu/xcap/blob/v0.9.11/src/monitor.rs>
- rusto-rs 0.4.1: <https://byrizki.com/rusto-rs/en/how-to/use-rust>
- Rust crate: <https://crates.io/crates/rusto-rs/0.4.1>
