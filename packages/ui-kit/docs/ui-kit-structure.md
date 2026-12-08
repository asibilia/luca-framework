# UI kit: directory structure

Where the kit's files go, how an app built on it is laid out, which folder may import which, and what checks it. The rules this follows are in [ui-kit-rules.md](ui-kit-rules.md) ("Structure and standards", owner, 2026-12-05):

1. App code is **layer-first**: top-level folders by file kind, and lint checks which folder may import which.
2. Tests sit **next to the code** they test. An app's `tests/` holds only end-to-end and build checks.
3. Generic app plumbing (Worker entry, Vite setup, build steps, sessions, cookies, read cache, rate limits) lives **in the kit**.
4. Luca's standards apply: oxfmt with luca's options, luca's lint rules on oxlint, `snake_case` keys on the wire and in the database.

## Packages

| Folder | Package | Published |
| --- | --- | --- |
| `packages/ui-kit/` | `@alecsibilia/ui-kit`: the kit and its closed UI set, one package with subpaths | yes |
| `packages/oxlint-plugin-ui-kit/` | `@alecsibilia/oxlint-plugin-ui-kit`: the lint rules, ids `ui-kit/*` ([README](../../oxlint-plugin-ui-kit/README.md)) | yes |
| `packages/ui-kit-demo/` | `@luca/ui-kit-demo`: the demo app ([README](../../ui-kit-demo/README.md)) | no |

### Subpaths

Each subpath is one folder, `packages/ui-kit/src/<subpath>/index.ts(x)`. There is no bare root import, so every import says which layer it uses and lint can judge it from the specifier alone. The subpath table is in the [kit README](../README.md#subpaths).

- `src/runtime/` is internal and has no subpath: the Solid-free page scope and query cache, the subscription runner, the room hub, island wake.
- **Conditions guard the wrong side.** Server-only subpaths (`/render`, `/server`, `/live/server`, `/worker`) map the `browser` condition to a guard module that throws "imported into a browser bundle" (`/server` maps it to a module exporting only `GET`, which `"use server"` stubs need). Browser-only subpaths (`/client`, `/tasks`, `/live/cursors`, `/live/collab`, `/ui/code-editor`, `/ui/collab-text`) map `workerd` to the mirror guard. Node-only subpaths (`/vite`, `/build`, `/alchemy`, `/test`, `/test/solid-preload`) guard both. The guards are in `packages/ui-kit/guards/`.
- **Source in the repo, `dist/` when published.** In this repo every `exports` target points at `src/`, so `bun test`, Vite and `tsc` read the source. `bun scripts/build.ts --pack` (`prepack`) builds `dist/` with TypeScript 7 (Solid JSX kept as `.jsx` for the app's compiler) and points `exports` at it; `postpack` restores the source manifest. Plain Bun can't run the `.jsx`; `/test/solid-preload` compiles it on load. Publishing: [ui-kit-publishing.md](ui-kit-publishing.md).
- Also exported: `/ui/jsx-runtime` and `/ui/jsx-dev-runtime` (the closed JSX), `/ui/html` and its runtimes (app components' JSX), `/ui/styles.css`, `/server/form-actions-setup` (the no-JS form protocol, installed by the Vite plugin) and `/migrations/*` (the kit's SQL).
- **Peer dependencies** and their exact pins: the [kit README](../README.md#install).

### The kit package

```
packages/ui-kit/
  package.json  README.md  LICENSE  tsconfig.json  tsconfig.build.json
  bin/ui-kit.js       the `ui-kit` command (runs src/build/cli.ts, or dist/ once published)
  guards/             browser-only.js, server-only.js, node-only.js
  migrations/         SQL for the one table the kit owns (0001-sessions.sql)
  scripts/            build.ts, check-pack.ts, check-structure.ts (+ tests)
  testing/            test helpers, never shipped
  src/                logic/ view/ runtime/ ui/ client/ render/ server/ live/ worker/ vite/ build/ alchemy/ test/
```

Test files, next to the code they test:

- `<name>.test.ts`: a `bun test` file.
- `<name>.probe.ts`: a browser probe, run by its test under `bun --conditions=browser`.
- `<name>.view.probe.tsx`: a view probe ([testing](ui-kit-testing.md)).
- `<name>.e2e.test.ts`: needs a build or workerd; luca's `slow_test`.
- `<name>.check.tsx`: a type-level check (`tsc` must pass, or fail where marked).
- `fixtures/` beside the test.

None ship: `scripts/check-pack.ts` fails if one does.

## An app on the kit (layer-first)

### Top level

```
<app>/
  package.json  vite.config.ts  alchemy.run.ts  tsconfig.json  .oxlintrc.json
  migrations/NNNN-<what>.sql   the app's tables (the kit adds its sessions migration)
  public/  scripts/            app-only scripts
  worker/                      index.ts (createWorker), server-app.ts (defineServerApp),
                               objects.ts (Durable Object classes, and nothing else),
                               live.ts (the Durable Object routes), the app's own objects
  src/                         below
  tests/                       *.e2e.test.ts build checks, e2e/ browser checks, support/
  .ui-kit/                     generated: local wrangler config, assembled migrations (not committed)
```

There is no `wrangler.jsonc` and no `dev/` folder: the Vite plugin and `ui-kit preview` write `.ui-kit/` from the resource declaration, and the plugin runs the Durable Objects in a side Worker.

### `src/`: one folder per file kind

```
src/
  routes.ts  islands.ts  live-rooms.ts  resources.ts  security.ts  site.ts
  sitemap-sources.ts  browser-tasks.ts                     the tables
  app.tsx  document.tsx                                    the shell
  entry-client.tsx  entry-server.tsx  env.d.ts             the entries
  lib/  schemas/  models/  commands/  page-models/  queries/  mutations/
  components/  views/  islands/  pages/  browser-tasks/
  server/
    functions/  programs/  services/
    layer.ts        AppLayer + createRunner
    room-hooks.ts   the app's authorize / persist per room type
    bindings.ts     bindingsOf(resources): the typed env
```

A folder earns its place when its files run somewhere different, or may import different things, from every other folder:

| Folder | Why it is its own layer |
| --- | --- |
| `lib/` | The bottom layer: pure helpers and constant data that are not models. |
| `schemas/` | Wire shapes, inputs and tagged errors (Effect Schema, `snake_case`). The only browser-reachable folder allowed Effect values; browser folders import it type-only. |
| `models/` | Pure logic, tested with `story()`. The strictest imports: no Solid, Effect values, DOM or `.tsx`. |
| `commands/` | The browser's side effects (`ctx.mutate`, timers), kept apart so models stay pure. |
| `page-models/` | Shared state for islands. Not pure (it binds commands). |
| `queries/`, `mutations/` | Registries: the only importers of `server/functions/`, which is "writes only via mutations" as a folder edge. They ship to the browser. |
| `components/` | App components: the only plain HTML and SVG (`/ui/html`). |
| `views/` | Dumb JSX shared by pages and islands. |
| `islands/` | The only code that ships JS. |
| `pages/` | Server-only static HTML. Only the route table imports a page. |
| `browser-tasks/` | Browser-only chunks listed by `defineBrowserTasks` in `browser-tasks.ts`, and their workers (`workers: { armorySim }` is `armory-sim.worker.ts`). Effect is allowed. |
| `server/functions/` | Public endpoints (`"use server"`): Solid swaps them for RPC stubs in the browser. Each decodes its input first. |
| `server/programs/` | Effect logic, testable with fake Layers and no Solid. |
| `server/services/` | Effect `Context.Service` classes and their Layers: data access over bindings, built once at module level. |

**Suffixes repeat the folder**, so tabs, search, stack traces and imports name the kind: `lib/` plain `.ts` (`.lazy.ts` for a chunk reached only through `import()`); `schemas/` `.schema.ts`; `models/` `.model.ts`; `commands/` `.commands.ts`; `page-models/` `.page-model.ts`; `queries/` `.queries.ts`; `mutations/` `.mutations.ts`; `components/` `.component.tsx`; `views/` plain `.tsx`; `islands/` `-island.tsx` (hydrated) or `-island.lazy.tsx` (client-only); `pages/` `-page.tsx`; `browser-tasks/` `.task.lazy.ts` (workers `.worker.ts`); `server/functions/` `.server.ts`; `server/programs/` `.programs.ts`; `server/services/` `.services.ts`.

**Base names are feature names.** Every file starts with the name of the feature it belongs to: `planner.model.ts`, `planner.queries.ts`, `planner-island.tsx`, `planner-trace.model.ts`. Folders stay flat; a layer with more than about 20 files may group files into feature-named subfolders, using the same names in every layer.

One feature across the layers, the demo's planner (`ui-kit feature planner` lists them):

```
src/schemas/planner.schema.ts            GearPlan, SaveDraftInput, SaveConflict
src/models/planner.model.ts              draft, SaveState, selectors (+ .test.ts)
src/models/planner-trace.model.ts  planner-help-modal.model.ts
src/commands/planner.commands.ts         autosave debounce, ctx.mutate
src/page-models/planner.page-model.ts    definePageModel({ name: 'planner', persist: true, ... })
src/queries/planner.queries.ts  src/mutations/planner.mutations.ts
src/views/planner-workspace.tsx  planner-blocked-panel.tsx
src/islands/planner-island.tsx  planner-trace-island.tsx
src/server/functions/planner.server.ts  programs/planner.programs.ts  services/planner.services.ts
```

**What layer-first costs.** One feature spans up to a dozen folders; nothing structural stops one feature reaching into another. **How it is softened:** one base name per feature in every layer, so `git ls-files '*planner*'` or `ui-kit feature planner` lists the feature; `ui-kit/feature-name` warns on a file whose base name is no known feature (the list is `settings["ui-kit"].features` in the app's `.oxlintrc.json`) and on importing another feature's view, island or command; the feature map in `docs/feature-map/` lists each feature's tests.

**Adding and removing a feature.** `ui-kit feature <name> --add` writes the smallest feature that passes `tsc`, the preset and `ui-kit check`, one file per layer it needs, and wires it in:

```
src/models/<name>.model.ts        Model, Msg, Command, initial model, pure update, a selector
src/models/<name>.model.test.ts   story(update, init) over the Messages
src/views/<name>-panel.tsx        dumb JSX: reads selectors, sends Messages
src/views/<name>-panel.test.ts    renderHtml, and runViewProbe over the probe below
src/views/<name>-panel.view.probe.tsx  renderView: clicks and sent Messages (happy-dom)
src/islands/<name>-island.tsx     owns the model (createModel), renders the panel
src/pages/<name>-page.tsx         static HTML around <Island of={islands.<nameCamel>}>
src/islands.ts                    + <nameCamel>: { wake: 'load', load: () => import(...) }
src/routes.ts                     + <NamePascal>: { path: '/<name>', render: 'ssr', head (noindex), page }
.oxlintrc.json                    + "<name>" in settings["ui-kit"].features
```

Other layers (schemas, commands, page models, queries, mutations, server code) are not scaffolded: each needs app decisions a starter can't make. The registry edits are made only where the tables have the documented shape (`defineIslands({ ... })`, `export const routes = { ... }`, a `"features": [...]` array); otherwise the command prints the entry to add by hand. Nothing is overwritten: an existing starter file or table key refuses the whole add.

`ui-kit feature <name> --remove` is a dry run by default. It lists the feature's files (removing `plan` keeps `plan-detail`), the island and route entries whose thunks import them, and the feature-list change, then every other file that would still import a removed file. `--remove --yes` deletes and edits; the remaining importers are reported for the user to fix, never edited.

**Plumbing stays in the kit.** An app keeps short wiring files: `worker/index.ts` is `createWorker({ app: serverApp, render: handleRequest, live: routeLive })`, `vite.config.ts` is `uiKit({ resources })`, `alchemy.run.ts` is an `Alchemy.Stack` with `uiKitWorker({ resources, appDir, domain })` (`uiKitApp`: previews only). Sessions, cookies, cache headers, rate limits, the runner and binding checks are kit code.

## Import boundaries

What a file in each folder may import, as implemented by `ui-kit/layer-imports` (`packages/oxlint-plugin-ui-kit/src/import-matrix.js`). "type" means `import type` only; "thunk" means only through `() => import(...)`. Anything not listed is forbidden. Tests may import anything.

| From | May import (app) | Kit subpaths |
| --- | --- | --- |
| `lib/` | `lib`, `schemas` (type) | `/logic` |
| `schemas/` | `lib`, `schemas` | `/logic` (and `effect`) |
| `models/` | `lib`, `schemas` (type), `models`, `queries`/`mutations` (type), `routes.ts`, `live-rooms.ts`, `browser-tasks.ts` | `/logic`, `/live` |
| `commands/` | `lib`, `schemas` (type), `models`, `queries`/`mutations`, `routes.ts`, `live-rooms.ts`, `browser-tasks.ts` | `/logic` |
| `page-models/` | `lib`, `schemas` (type), `models`, `commands`, `queries`/`mutations`, `routes.ts`, `live-rooms.ts`, `browser-tasks.ts` | `/logic`, `/live` |
| `browser-tasks/` | `lib`, `schemas`, `browser-tasks` | `/logic`, `/tasks` |
| `queries/`, `mutations/` | `lib`, `schemas` (type), `queries`/`mutations`, `server/functions` | `/logic` |
| `components/` | `lib`, `schemas` (type), `components` | `/ui`, `/ui/chart`, `/logic`, `/ui/html`; `For`, `Match` of `/view` |
| `views/` | `lib`, `schemas` (type), `models`, `page-models`, `queries`/`mutations`, `views`, `components`, `islands.ts` | `/view`, `/ui`, `/ui/chart`, `/logic`, `/live` |
| `islands/` | `lib`, `schemas` (type), `models`, `commands`, `page-models`, `queries`/`mutations`, `views`, `components`, `islands` (`.lazy` thunk) | `/view`, `/ui`, `/ui/chart`, `/logic`, `/live`, `/live/cursors`; a `.lazy` island also `/live/collab`, `/ui/code-editor`, `/ui/collab-text` |
| `pages/` | `lib`, `schemas` (type), `models`, `page-models`, `queries`/`mutations`, `views`, `components`, `islands.ts`, `routes.ts` (type) | `/view`, `/ui`, `/ui/chart`, `/logic` |
| `server/functions/` | `lib`, `schemas`, `server/programs`, `server/layer.ts` | `/server` |
| `server/programs/` | `lib`, `schemas`, `server/programs`, `server/services` | `/server` |
| `server/services/` | `lib`, `schemas`, `server/services`, `server/bindings.ts`, `live-rooms.ts`, `resources.ts` | `/server`, `/live/server` |
| `server/*.ts` (layer, room hooks, bindings) | `lib`, `schemas`, `server/programs`, `server/services`, `server/*.ts`, `live-rooms.ts`, `resources.ts` | `/server`, `/live/server` |
| tables | `lib`, other tables, `islands`, `pages`, `browser-tasks` (thunk) | `/logic`, `/live` |
| `app.tsx`, `document.tsx` | `lib`, `models`, `page-models`, `queries`/`mutations`, `views`, tables | `/view`, `/ui` |
| entries | tables, `app.tsx`, `document.tsx` | `/client`, `/render` |
| `worker/` | `lib`, `schemas`, `server/**`, tables | `/worker`, `/server`, `/live/server`, `/render` |
| `alchemy.run.ts` | `live-rooms.ts`, `resources.ts` | `/alchemy` |

**Deviations from the spike's plan**, each needed by real code:

- `models/`, `commands/` and `page-models/` may read the `routes.ts` and `live-rooms.ts` tables (pure data).
- `lib/` may import `schemas/` type-only (a helper parses a wire shape it names).
- `server/services/` may read `resources.ts` and `server/bindings.ts` (typed bindings from the declaration).
- A row for `src/server/*.ts` (`layer.ts` merges the services; `room-hooks.ts` holds room policy; `bindings.ts`).
- `src/security.ts` is the app's optional CSP table (`defineSecurity` from `/logic`), passed to `defineServerApp({ security })` and read by `ui-kit prerender` for the same policy.
- The entries may import the shell (`entry-server.tsx` renders `app.tsx` inside `document.tsx`); `alchemy.run.ts` may read `resources.ts`.

Across the matrix: Effect values only in `schemas/`, `server/**`, `worker/` and `browser-tasks/` (`ui-kit/no-effect-value-import`); no `solid-js` or `@solidjs/*` in app code; no raw `WebSocket` and no raw cookies (the kit's `Session` and `ResponseCookies` own them).

## Lint and structure checks

**Per file (oxlint).** The plugin's `recommended.json` scopes every rule by folder, so an app's `.oxlintrc.json` extends luca's root config and the preset. Structure rules: `layer-placement` (known folder, suffix matches, kebab-case, flat), `layer-imports` (the matrix), `table-targets` (route thunks point into `pages/`, island thunks match their `wake`), `html-jsx-only-in-components`, `schema-snake-case`, `feature-name` and `feature-wiring` (warnings). All rules are in the [plugin README](../../oxlint-plugin-ui-kit/README.md); the feature map page is `docs/feature-map/ui-kit-lint.md`.

**Whole graph (`ui-kit check`, run in an app).** Lint sees one file; the kit's `src/build/check.ts` walks the import graph with `Bun.Transpiler.scanImports`:

1. no Effect and no server-only kit subpath is reachable from a browser folder or file;
2. a model reaches nothing impure (no Solid, Effect or `.tsx`; only `/logic` and `/live`);
3. migrations use `snake_case` table and column names;
4. an absolute-URL `Image` `src` literal is on an `img` host in `src/security.ts` (CSP covers the rest);
5. `src/security.ts` is reached from `worker/` (`defineServerApp({ security })`) for SSR pages.

The demo's `tests/client-bundle.e2e.test.ts` guards the bundle.

**The kit itself (`packages/ui-kit/scripts/check-structure.ts`, part of `bun run lint`):**

1. every `exports` target sits in `src/<its first segment>/`, and every `src/` folder is a subpath or `runtime/`;
2. the kit's own layers over the whole value-import graph (`logic/` and `live/` reach no Solid, Effect or DOM; `runtime/` only those two; `server/` only `logic/` and Effect; `worker/` sits on `server/`, `render/` and `live/server/`; `vite/`, `build/` and `alchemy/` are Node-only and never reached from a runtime folder);
3. Effect is unreachable from every browser or both-sides subpath;
4. names are kebab-case, and a test sits next to the code it tests or in `fixtures/`;
5. every plugin rule has `valid*` and `invalid*` fixtures and is listed in `all.json`;
6. the kit's migrations use `snake_case` names.

**The pack (`packages/ui-kit/scripts/check-pack.ts`, a gate step):** packs the kit and the plugin, checks that every export target ships, that no test, probe, type check, fixture or `testing/` file ships, that the kit ships no `src/`, and that no `catalog:` or `workspace:` range is left.

## Formatting and lint config

- **oxfmt** (owner, 2026-12-05) with luca's options from `.oxfmtrc.json`: no semicolons, single quotes, ES5 trailing commas, LF, width 80, 4-space indents. Its `sortImports` keeps the import order ESLint's `import/order` gave luca (grouped, A to Z inside). The owner chose it over Prettier for one fast tool that also sorts imports.
- **oxlint** with luca's rules ported from ESLint (root `.oxlintrc.json`: the `typescript` plugin only, `correctness` as errors, the rules ESLint ran turned on by name), plus the plugin preset per app.

## `snake_case` on the wire

**Every schema key is `snake_case`, and the TypeScript types use the same keys, with no transform.** The browser runs no Effect, so it can't decode a Schema transform: it reads the JSON as-is, typed by the schema. A transform would make the server's types and the browser's data disagree, and decoding costs Worker CPU.

- `snake_case`: schemas, query values, mutation inputs, tagged errors (`field_errors`, `retry_after_sec`, `expected_version`), live frames, R2 JSON, D1 tables and columns.
- `camelCase`: variables, functions, component props and model fields the app invents (`saveState`, `draft`). A selector reads `plan.saved_at` and returns view text.
- Unchanged: `_tag`, `message`, and third-party contracts (WebMCP's `inputSchema`, head options such as `ogType`, Cloudflare APIs).
- Enforced by `ui-kit/schema-snake-case` on `src/schemas/` (pattern `^(_tag|[a-z][a-z0-9]*(_[a-z0-9]+)*)$`), and by `ui-kit check` and `check-structure.ts` on migrations. Keys built by hand in `server/**` are caught by the type checker, since programs return schema-typed values.
