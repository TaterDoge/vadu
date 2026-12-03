Vendored from `readmouse` 0.2.1 (MIT, see LICENSE). `device_query` 4.0.1 uses this crate on macOS.

`CGEventCreate` can return NULL. Do not query or release a missing event. The legacy tuple API carries `UNAVAILABLE_COORDS` through `device_query`; `vadu-pointer` converts that one pair to `None`. `(0, 0)` and negative display coordinates remain valid. Remove the Cargo patch when the upstream chain exposes a fallible coordinate query.
