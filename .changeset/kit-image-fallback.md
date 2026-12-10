---
"@alecsibilia/ui-kit": patch
---

#957: `Image` takes a `fallback` label. A missing picture then draws as a panel of the image's own size with the label, never a broken-image icon: with JS off, CSS covers a broken picture in Chromium and Firefox (WebKit still shows its own broken image there); with JS, the island client marks the failed frame (`data-ui-image="failed"`, cleared on a later `load`) in every engine, including pictures that failed before it started. With `fallback` and no `src`, `Image` draws only the panel (a sized `<svg>` named by `alt`), with no request; `src` is required unless `fallback` is given. New tokens `--ui-image-fallback-bg`, `--ui-image-fallback-text`, `--ui-image-fallback-radius` and `--ui-image-fallback-font-size`. Without `fallback` the markup is the same bare `<img>`.
