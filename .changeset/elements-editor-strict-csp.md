---
'@alecsibilia/ui-kit': minor
'@alecsibilia/oxlint-plugin-ui-kit': minor
---

Consolidate the CodeMirror 6 and Yjs editor surfaces under `@alecsibilia/ui-kit/elements/editor`, move CodeMirror and Yjs to optional peer dependencies, and make the default CSP strict on every page.

- **Breaking (alpha):** Remove `@alecsibilia/ui-kit/ui/code-editor`, `@alecsibilia/ui-kit/ui/collab-text`, and `@alecsibilia/ui-kit/live/collab`. Import `CodeEditorSurface`, `CollabTextSurface`, and `CollabText` from `@alecsibilia/ui-kit/elements/editor` (allowed only in `.lazy` island modules by `ui-kit/layer-imports`).
- **Optional editor peer dependencies:** Move all 10 CodeMirror and Yjs packages out of `dependencies` into optional `peerDependencies` (`peerDependenciesMeta` `optional: true`). Core subpaths — including `/test` and `/live/server` — load cleanly without CodeMirror or Yjs installed.
- **Strict default CSP everywhere:** Prerendered pages now default to `style-src 'self'` with no `'unsafe-inline'` anywhere. Apps that mount an inline-style-injecting island (such as `@alecsibilia/ui-kit/elements/editor`) on a prerendered page opt in explicitly with `defineSecurity({ prerenderedInlineStyles: true })` in `src/security.ts`; SSR pages always use a per-request nonce and never emit `'unsafe-inline'`.
