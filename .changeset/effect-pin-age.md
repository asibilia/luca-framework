---
"@alecsibilia/ui-kit": patch
---

The install check's 7-day pin rule now skips the third-party names the repo's `bunfig.toml` excludes from its release age (today `effect` and `vite`), and its consumer project excludes them too. The README says an app with a 7-day `minimumReleaseAge` must exclude `effect` and `vite` until 2026-12-09.
