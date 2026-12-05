# OCR Refactor TODO

Status: headless implementation and tests complete; native platform verification pending.

- [x] Use rusto-rs default PP-OCRv6 Tiny FP32 and remove obsolete model manifest/download pipeline.
- [x] Use xcap after selection; remove frozen full-screen snapshots and disk screenshot caching.
- [x] Use non-activating, non-focusable selection overlays and close them before capture.
- [x] Add `preserveLayout` setting, default enabled; route Spatial/text choice through translation API.
- [x] Clear captured PNG bytes immediately after native OCR returns.
- [x] Remove cloud OCR and obsolete profile/model-selection UI.
- [x] Update OCR tests, app documentation, native API contract, storage format and NOTICE.
- [x] Run format, type, application and Rust test suites; fix failures.
- [ ] Perform native macOS, Windows and Linux X11 smoke tests; record Wayland portal limits.

The screenshots are memory-only; rusto-rs model files intentionally persist under `${dataDir}/ocr-models/rusto/` for offline use.
