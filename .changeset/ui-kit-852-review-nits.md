---
"@alecsibilia/oxlint-plugin-ui-kit": patch
"@alecsibilia/ui-kit": patch
"@luca/ui-kit-demo": patch
---

Fix the final review's nits from spec [#852](https://github.com/asibilia/luca-framework/issues/852): `ui-kit prerender` rejects an app `_headers` that detaches the CSP (`! Content-Security-Policy`) and finds worker scripts only in `src/browser-tasks/`; the `_headers` checks move out of `/worker` into the build step; `Disclosure` takes a `focusId`; `happy-dom` moves to 20.0.11; `interactive-only-in-islands` gives `<Dialog>` its own message; plus small dedupes and doc fixes.
