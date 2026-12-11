# @alecsibilia/oxlint-plugin-ui-kit

## 0.1.0-alpha.19

No changes in this release.

## 0.1.0-alpha.18

No changes in this release.

## 0.1.0-alpha.17

No changes in this release.

## 0.1.0-alpha.16

No changes in this release.

## 0.1.0-alpha.15

No changes in this release.

## 0.1.0-alpha.14

No changes in this release.

## 0.1.0-alpha.13

No changes in this release.

## 0.1.0-alpha.12

No changes in this release.

## 0.1.0-alpha.11

No changes in this release.

## 0.1.0-alpha.10

No changes in this release.

## 0.1.0-alpha.9

No changes in this release.

## 0.1.0-alpha.8

No changes in this release.

## 0.1.0-alpha.7

### Minor Changes

- 0f698b3: Consolidate the CodeMirror 6 and Yjs editor surfaces under `@alecsibilia/ui-kit/elements/editor`, move CodeMirror and Yjs to optional peer dependencies, and make the default CSP strict on every page.
  
  - **Breaking (alpha):** Remove `@alecsibilia/ui-kit/ui/code-editor`, `@alecsibilia/ui-kit/ui/collab-text`, and `@alecsibilia/ui-kit/live/collab`. Import `CodeEditorSurface`, `CollabTextSurface`, and `CollabText` from `@alecsibilia/ui-kit/elements/editor` (allowed only in `.lazy` island modules by `ui-kit/layer-imports`).
  - **Optional editor peer dependencies:** Move all 10 CodeMirror and Yjs packages out of `dependencies` into optional `peerDependencies` (`peerDependenciesMeta` `optional: true`). Core subpaths — including `/test` and `/live/server` — load cleanly without CodeMirror or Yjs installed.
  - **Strict default CSP everywhere:** Prerendered pages now default to `style-src 'self'` with no `'unsafe-inline'` anywhere. Apps that mount an inline-style-injecting island (such as `@alecsibilia/ui-kit/elements/editor`) on a prerendered page opt in explicitly with `defineSecurity({ prerenderedInlineStyles: true })` in `src/security.ts`; SSR pages always use a per-request nonce and never emit `'unsafe-inline'`.

## 0.1.0-alpha.6

No changes in this release.

## 0.1.0-alpha.5

### Patch Changes

- 154e0e6: Spec: UI kit gaps for the HeartGold website ([#873](https://github.com/asibilia/luca-framework/issues/873))

## 0.1.0-alpha.4

### Patch Changes

- ade4feb: Spec: UI kit gaps for the armory move ([#852](https://github.com/asibilia/luca-framework/issues/852))
- 876ad16: Fix the final review's nits from spec [#852](https://github.com/asibilia/luca-framework/issues/852): `ui-kit prerender` rejects an app `_headers` that detaches the CSP (`! Content-Security-Policy`) and finds worker scripts only in `src/browser-tasks/`; the `_headers` checks move out of `/worker` into the build step; `Disclosure` takes a `focusId`; `happy-dom` moves to 20.0.11; `interactive-only-in-islands` gives `<Dialog>` its own message; plus small dedupes and doc fixes.

## 0.1.0-alpha.3

### Patch Changes

- 80ad5f7: The kit's guides now ship in the package, in `docs/` (they moved from the repo's `docs/guides/` to `packages/ui-kit/docs/`), with the UI kit advocate: a Claude Code subagent (`agents/ui-kit-advocate.md`) that reviews a plan against the kit and says what to do instead, reading the README and guides fresh from `node_modules/@alecsibilia/ui-kit/` each run. `ui-kit advocate install [--force]` copies it into the app's `.claude/agents/`.

## 0.1.0-alpha.2

No changes in this release.

## 0.1.0-alpha.1

### Minor Changes

- b994db9: The UI kit's public functions now take one object argument instead of positional arguments (luca's coding standard), for example `hrefFor({ table, route })`, `navigate({ href, replace })`, `createQueryRegistry({ id, queries })`, `ctx.mutate({ mutation, input, toMessage })` and `runRead({ policy, program })`. Key names are the old parameter names. Kept positional on purpose: `update`-shaped functions (`updateRouter(model, msg)`), `story(update, init)`, `matchTag(value, handlers)`, callbacks whose shape a platform fixes (Solid's `handleNoJS`, the Worker route), and single-argument functions. The lint plugin's `no-public-cache-with-session`, `live-room-authorize` and `no-hardcoded-route-strings` rules read the new call shapes.
  
  Migration: wrap the arguments in an object named after the parameters, e.g. `roomRef(LIVE_ROOMS, 'plan', id)` becomes `roomRef({ decl: LIVE_ROOMS, type: 'plan', key: id })`, and `every(1000, toMessage, { key })` becomes `every({ ms: 1000, toMessage, key })` (trailing option objects are spread into the one object). The PR lists every changed signature.

### Patch Changes

- bd22a9f: Publish the UI kit and its lint plugin to npm from the release workflow, with the same trusted publishing as `@alecsibilia/luca`. Add `@alecsibilia/ui-kit/test/solid-preload`, a Bun preload that compiles the kit's Solid JSX, so plain Bun (such as `bun test`) can import the view subpaths from the published package.

## 0.1.0-alpha.0

### Minor Changes

- 7def564: Bring in the UI kit (`@alecsibilia/ui-kit`: Foldkit-style models, islands, live rooms, and the Worker, Vite, build and Alchemy plumbing for Cloudflare Workers apps on Solid 2 and Effect 4) and its lint plugin (`@alecsibilia/oxlint-plugin-ui-kit`), from the spike. Not published yet.
