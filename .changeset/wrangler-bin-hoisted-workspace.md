---
"@alecsibilia/ui-kit": patch
---

`wranglerBin` now walks up from `appDir` to the first existing `node_modules/.bin/wrangler` so `vite dev`, `ui-kit preview`, and `ui-kit measure-cpu` find a `wrangler` binary hoisted to a Bun workspace root while still preferring an app-local binary when present.
