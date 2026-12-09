---
"@luca/engine": patch
---

Extend the leftover scan so `leftover_allow` applies to unimported code files as well as markdown (#896), recognize UI-kit and Alchemy convention files (`entry-server.*`, `entry-client.*`, `alchemy.run.*`, `*.services.ts`, `*.component.tsx`, `*.task.lazy.ts`, `*-island.lazy.tsx`, `*.worker.*`, `*.probe.ts(x)`, `src/{site,sitemap-sources,resources,security,browser-tasks}.ts`, `src/document.tsx`, and `worker/{server-app,objects,live}.ts`) as loaded by name (#897), and treat new code files under `fixtures/` and `*.check.ts(x)` type proofs as used (#886).
