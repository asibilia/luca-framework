---
"@alecsibilia/ui-kit": patch
---

An R2 or D1 binding with an underscore (`DEVICE_FILES`) now gets a valid resource name: one function, `resourceNamePart`, lowercases the binding and turns each `_` into `-` for every local and per-stage bucket and D1 name (`<app>-device-files-local`, `<app>-device-files-<stage>`); a binding with no underscore keeps its old name. The declaration check refuses an R2 binding whose bucket name would still be invalid, naming the binding and the rule. `ui-kit prerender` now finds a `vite` hoisted to a Bun workspace's root, through the same lookup `wrangler` uses (`nodeBin`), and every spawn the `ui-kit` command makes prints its error and the path it tried when it can't start.
