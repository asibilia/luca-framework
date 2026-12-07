# UI kit lint

The oxlint plugin for apps built on the UI kit (`packages/oxlint-plugin-ui-kit`, published as `@alecsibilia/oxlint-plugin-ui-kit`, rule ids `ui-kit/<rule>`): its rules, its `recommended.json` preset, and the fixtures that prove each rule. Every rule is tested by running the repo's oxlint over `fixtures/<rule>/`, where a `valid*` fixture reports nothing and each line of an `invalid*` fixture ending in `// expect` reports once.

## Layer-first folders and imports

`layer-placement` checks that every file under an app's `src/` is a root table or allowed root file, or sits in a layer folder with that folder's suffix (kebab-case, flat or one level of feature subfolders). `layer-imports` checks the import matrix: which folder may import which, as a value, type-only or only through `import()`, and which kit subpaths. `table-targets` checks that `routes.ts` thunks point at pages and `islands.ts` thunks at hydrated or lazy island modules, by `wake`.

Reached by: `oxlint` in an app whose `.oxlintrc.json` extends `recommended.json`, and `bun test packages/oxlint-plugin-ui-kit`.

Tests:

- `packages/oxlint-plugin-ui-kit/src/rules.test.ts`
- `packages/oxlint-plugin-ui-kit/src/app-layout.test.ts`

## App components

An app's own styled view parts in `src/components/<name>.component.tsx`: `layer-placement` and `layer-imports` know the folder (it imports `lib`, type-only `schemas`, other components, `/ui`, `/logic`, and `For` and `Match` from `/view`; only views, islands and pages import it), `html-jsx-only-in-components` keeps the `/ui/html` JSX source in that folder, `no-raw-style-props` allows `class` there but never `style`, `feature-name` skips it, and the preset turns on the JSX accessibility rules there.

Reached by: `oxlint` on an app's `src/components/`, with or without the preset.

Tests:

- `packages/oxlint-plugin-ui-kit/src/app-components.test.ts`

## Features across the layers

`feature-name` (a warning) checks that base names and feature subfolders start with a known feature (the rule option `features`, or `settings["ui-kit"].features`) and reports imports of another feature's views, islands or commands. `feature-wiring` (a warning) checks that each page is routed, each island is in the island table or loaded by an island, each server function is used by a registry, and each page model is read by an island.

Reached by: `oxlint` in an app that sets `settings["ui-kit"].features`.

Tests:

- `packages/oxlint-plugin-ui-kit/src/rules.test.ts`
- `packages/oxlint-plugin-ui-kit/src/preset.test.ts`

## Schemas on the wire

`schema-snake-case` checks that the field keys of Effect Schema's `Struct`, `TaggedStruct`, `Class`, `TaggedClass`, `TaggedError` and `TaggedUnion` cases are `snake_case` (or `_tag`), in `src/schemas/`.

Reached by: `oxlint` on an app's `src/schemas/`.

Tests:

- `packages/oxlint-plugin-ui-kit/src/rules.test.ts`

## Dumb views and pure models

The view rules (`no-logic-in-jsx`, `component-body-bindings-only`, `jsx-calls-send-or-selector`, `jsx-handler-sends-message`, `no-destructure-props`, `no-show-or-errored`, `for-requires-keyed`, `no-raw-style-props`, `no-model-init-from-query`, `form-mutation-from-registry`) keep views to binding and JSX on the closed kit. The model rules (`model-imports-pure`, `no-nullable-in-model`, `no-boolean-in-model`, `no-impure-call-in-model`, `locale-format-in-model`, `no-switch-on-tag`) keep models pure, with named states and fixed-locale formatting.

Reached by: `oxlint` on an app's `src/**/*.tsx` and `src/models/`.

Tests:

- `packages/oxlint-plugin-ui-kit/src/rules.test.ts`

## Islands, hydration and navigation

`interactive-only-in-islands`, `island-props-json`, `island-persist`, `island-state-via-page-model`, `no-late-hydration`, `client-only-dynamic-import` and `persist-in-client-section` (a warning) keep interactivity in islands, island props JSON, shared state in page models, hydration in the kit, and client-only modules behind `import()`. The route table rules (`route-table-literal-paths`, `route-head-required`, `route-navigation`, `no-hardcoded-route-strings`) keep paths, heads and navigation sections in `routes.ts`.

Reached by: `oxlint` on an app's `src/`, and its `src/routes.ts`.

Tests:

- `packages/oxlint-plugin-ui-kit/src/rules.test.ts`
- `packages/oxlint-plugin-ui-kit/src/persist-in-client-section.test.ts`
- `packages/oxlint-plugin-ui-kit/src/dialog-in-islands.test.ts` (`<Dialog>` is island-only)
- `packages/oxlint-plugin-ui-kit/src/tooltip-static.test.ts` (`Tooltip` is reported in a static file)
- `packages/oxlint-plugin-ui-kit/src/pointer-drag-rule.test.ts` (`PointerDrag` and `ChartHandle` are island-only)

## Server, data and live rooms

`use-server-decodes-input`, `writes-only-via-mutations`, `no-effect-value-import`, `no-module-scope-impure-call`, `no-module-level-mutable-state`, `no-public-cache-with-session`, `no-raw-cookies`, `no-raw-websocket`, `no-solid-imports` and `live-room-authorize` keep server functions decoding first and behind registries, Effect out of the browser, no shared state in the Worker isolate, session reads out of shared caches, cookies and sockets in the kit, and permissions on every live room.

Reached by: `oxlint` on an app's `src/` and `worker/`.

Tests:

- `packages/oxlint-plugin-ui-kit/src/rules.test.ts`

## Browser tasks

`layer-placement` knows `src/browser-tasks/*.task.lazy.ts` and the root table `src/browser-tasks.ts`; `table-targets` checks the table's thunks point at task files; `feature-wiring` warns about a task file missing from the table; `layer-imports` lets models, commands and page models import the table and task files import only `lib`, `schemas`, `browser-tasks`, `/logic` and `/tasks`; `no-effect-value-import` exempts `src/browser-tasks/**`; and `browser-task-no-server` reports calls to the app's own server from a task file. Tested through the preset on a small app.

Reached by: `oxlint` on an app's `src/browser-tasks.ts` and `src/browser-tasks/`.

Tests:

- `packages/oxlint-plugin-ui-kit/src/browser-tasks.test.ts`

## The preset and the package

`recommended.json` turns on every rule once, scoped by folder globs, so an app's `.oxlintrc.json` only extends it from `node_modules` (oxlint keeps the preset's `jsPlugins` and `overrides` through `extends`). `all.json` turns on every rule. Every rule is documented and has `valid*` and `invalid*` fixtures.

Reached by: `"extends": ["./node_modules/@alecsibilia/oxlint-plugin-ui-kit/recommended.json"]` in an app's `.oxlintrc.json`.

Tests:

- `packages/oxlint-plugin-ui-kit/src/preset.test.ts`
- `packages/oxlint-plugin-ui-kit/src/rules.test.ts`
