---
"@alecsibilia/ui-kit": patch
---

`uiKitWorker` (and `uiKitApp`) now accepts an optional `placement?: Cloudflare.WorkerPlacement | 'none'` prop and defaults to Cloudflare Smart Placement (`{ mode: 'smart' }`) whenever the Worker binds a D1 database (declared in `resources.d1` or passed in `use`), avoiding cross-region round-trips per sequential D1 query. Pass `placement: 'none'` to omit `placement`, or pass an explicit `Cloudflare.WorkerPlacement` object to override.
