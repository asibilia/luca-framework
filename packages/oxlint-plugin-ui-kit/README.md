# @alecsibilia/oxlint-plugin-ui-kit

oxlint rules for apps built on [`@alecsibilia/ui-kit`](../ui-kit): dumb views, pure models, islands as the only code that ships JS, layer-first folders and the imports between them, and `snake_case` schemas. It is an oxlint JS plugin (plain JS, rule ids `ui-kit/<rule>`). The rules come from the kit's `packages/ui-kit/docs/ui-kit-rules.md` ("Enforcement") and `packages/ui-kit/docs/ui-kit-structure.md` (sections 2 to 4).

## Install

```bash
bun add -d oxlint @alecsibilia/oxlint-plugin-ui-kit
```

It needs oxlint 1.94 or later (it is tested with 1.95.0).

## Use

An app's `.oxlintrc.json` extends the preset. It scopes every rule by folder (`**/src/models/**`, `**/src/islands/**`, `**/src/server/**`, `**/worker/**`, ...) and leaves tests out where they don't apply:

```json
{
    "extends": [
        "./node_modules/@alecsibilia/oxlint-plugin-ui-kit/recommended.json"
    ],
    "settings": {
        "ui-kit": { "features": ["account", "planner", "shell"] }
    }
}
```

- **`settings["ui-kit"].features`** is the app's feature list, the base names its files start with (`planner.model.ts`, `planner-island.tsx`). `feature-name` reads it. Without it, `feature-name` reports nothing.
- **Rule options go in an override.** A rule the preset turns on in an override can't be changed from the app's root `rules`: oxlint applies the override after them. To pass options or change a severity, add an override with the same files, for example `{ "files": ["**/src/**/*.ts", "**/src/**/*.tsx"], "rules": { "ui-kit/feature-name": ["warn", { "features": ["planner"] }] } }`.
- `ignorePatterns` are not inherited through `extends`, so the preset's overrides leave out `**/node_modules/**` themselves.
- `all.json` turns on every rule as an error, unscoped. It is for checking the plugin, not for apps.

Other options, all optional: `client-only-dynamic-import` `lazyModules` (more lazy-module regexes; `.lazy` modules are built in), `interactive-only-in-islands` `islandFiles` and `islandTable` (default: the nearest `src/islands.ts`), `no-raw-cookies` `allow`, `no-hardcoded-route-strings` `routesFile`, `persist-in-client-section` `routeTable`, `live-room-authorize` `factories` and `hookTypes`, `no-public-cache-with-session` `publicHelpers` and `readRunners`, `use-server-decodes-input` `decoders` and `delegates`, `model-imports-pure` `banned`.

**App components** are an app's own styled view parts in `src/components/<name>.component.tsx`, on the kit's `/ui/html` JSX source. The preset knows the folder: `layer-placement` wants the `.component.tsx` suffix, `layer-imports` lets them import `lib/`, type-only `schemas/`, other components, `/ui`, `/logic`, and only `For` and `Match` from `/view` (and lets only views, islands and pages import them), and every dumb-JSX rule applies to them.

Rules that need to know the app's layout find `src/` from the file's path (the nearest `/src/` segment), so they work in any repo layout.

## Rules

| Rule | Preset scope | Checks |
| --- | --- | --- |
| `layer-placement` | `src/**` | every file is a root table or allowed root file, or sits in a layer folder with that folder's suffix; kebab-case; flat folders (one level of feature subfolders) |
| `layer-imports` | `src/**`, `worker/**`, `alchemy.run.ts` | the import matrix: which folder may import which, and which kit subpaths; tests import anything |
| `table-targets` | `src/routes.ts`, `src/islands.ts`, `src/browser-tasks.ts` | route thunks point at `pages/*-page.tsx`; island thunks at `islands/*-island.tsx` (`wake: "load"`) or `*-island.lazy.tsx`; browser task thunks at `browser-tasks/*.task.lazy.ts` |
| `schema-snake-case` | `src/schemas/**` | `Schema.Struct` / `TaggedStruct` / `Class` / `TaggedClass` / `TaggedError` / `TaggedUnion` keys are `snake_case` or `_tag` |
| `feature-name` (warn) | `src/**` | base names and feature subfolders start with a known feature; no importing another feature's views, islands or commands (`lib/` and `components/` are skipped) |
| `feature-wiring` (warn) | `src/**` | each page is routed, each island in the island table (or loaded by an island), each server function used by a registry, each page model read by an island, each browser task in the task table, each task worker (`<name>.worker.ts`) declared in a `workers` map |
| `no-logic-in-jsx`, `component-body-bindings-only`, `jsx-calls-send-or-selector`, `jsx-handler-sends-message`, `no-destructure-props`, `no-show-or-errored`, `for-requires-keyed`, `no-raw-style-props` | `src/**/*.tsx` | dumb views on the closed kit; no `class` or `style` props, except `class` in app components (`src/components/`), which still never take `style` |
| `html-jsx-only-in-components` | `src/**`, `worker/**` | the `/ui/html` JSX source (plain HTML and SVG tags) only in app components: its pragma or an import of it outside `src/components/` is an error |
| oxlint's `jsx-a11y` rules (its plugin, in the default categories) | `src/components/**/*.tsx` | plain tags in app components keep working for screen readers, crawlers and browser agents |
| `interactive-only-in-islands`, `island-props-json`, `island-persist`, `no-model-init-from-query`, `form-mutation-from-registry` | `src/**/*.tsx` | islands are the only code that ships JS; their props are JSON; forms post through a mutation registry |
| `island-state-via-page-model`, `no-late-hydration`, `persist-in-client-section` (warn) | `src/**`, `worker/**` | islands share state only through page models; the kit owns hydration; `persist` only in client-navigation sections |
| `model-imports-pure`, `no-nullable-in-model`, `no-boolean-in-model`, `no-impure-call-in-model` | `src/models/**` | models are pure, with named states |
| `no-solid-imports`, `no-switch-on-tag`, `no-module-level-mutable-state`, `locale-format-in-model`, `no-hardcoded-route-strings`, `no-raw-cookies`, `no-raw-websocket`, `live-room-authorize` | `src/**`, `worker/**` | Solid only through the kit, `matchTag`, no shared state in the isolate, fixed-locale formatting, route tags, kit cookies and sockets, room permissions |
| `use-server-decodes-input`, `writes-only-via-mutations`, `client-only-dynamic-import` | `src/**`, `worker/**` | server functions decode first and are reached only through registries; client-only modules only through `import()` |
| `no-effect-value-import` | `src/**` but `schemas/` and `server/` | no Effect runtime in browser folders; browser tasks (`src/browser-tasks/**`, their own chunks) are exempt |
| `browser-task-no-server` | `src/browser-tasks/**` | browser tasks don't `fetch`, `XMLHttpRequest` or `navigator.sendBeacon` a same-origin or `/_server` URL: server reads and writes are queries and mutations |
| `no-module-scope-impure-call` | `src/server/**`, `worker/**` | no clock or randomness at module scope on workerd |
| `no-public-cache-with-session` | `src/server/**`, `src/queries/**`, `worker/**` | a read that uses `Session` is never shared-cached |
| `route-table-literal-paths`, `route-head-required`, `route-navigation` | `src/routes.ts` | literal paths, a head per public route, navigation sections |

Each rule's file in `src/rules/` explains what it checks and its limits.

## Tests

`bun test packages/oxlint-plugin-ui-kit` (from the repo root) runs the repo's oxlint over `fixtures/<rule>/`. A fixture is `valid*` (no reports) or `invalid*` (each line ending in `// expect` reports once) by the first part of its path, which can be a file or a small app tree (`invalid/src/models/...`).
