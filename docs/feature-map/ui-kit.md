# UI kit

The UI kit (`packages/ui-kit`, published as `@alecsibilia/ui-kit`): Foldkit-style models on Solid 2 and Effect 4, queries and mutations, islands, client navigation, forms, live rooms, and the server, Worker, Vite, build and Alchemy plumbing an app runs on. Its tests sit beside the code they test, with small fixture tables (routes, islands, live rooms) in `fixtures/` folders and shared test helpers in `packages/ui-kit/testing/`. Checks that need Solid's client reactive graph spawn a `*.probe.ts` beside the test under `bun --conditions=browser`.

## Models and commands

A model's `update` returns its next state and its Commands; the command runner runs them (queries, mutations, timers, subscriptions with jittered reconnects) and commits their messages back in order. `<Match>` renders one case per tag and updates its bindings in place.

Reached by: `@alecsibilia/ui-kit/logic` and `@alecsibilia/ui-kit/view` (`createModel`, `Match`), and `bun test packages/ui-kit/`.

Tests:

- `packages/ui-kit/src/view/command-runner.test.ts`
- `packages/ui-kit/src/view/command-runner-clipboard.test.ts` (the `writeClipboard` and `focus` Commands, and the parts' `focusId`; `focus` runs from a real model on happy-dom in the view probe `packages/ui-kit/testing/view-probe/focus.view.probe.tsx`)
- `packages/ui-kit/src/view/match.test.ts`
- `packages/ui-kit/src/logic/draft-rebase.test.ts`
- `packages/ui-kit/src/logic/chart-geometry.test.ts`
- `packages/ui-kit/src/view/file-commands.test.ts` (the file Commands `readFile` and `openFilePicker`, and the page-wide `fileDrop` subscription, through `packages/ui-kit/testing/file-commands.probe.ts`)
- `packages/ui-kit/src/view/upload-file.test.ts` (the `uploadFile` Command: its argument checks, the browser's type, size and missing-file refusals and `readFile`'s shared `FileTooLarge`, through `packages/ui-kit/testing/upload-file.probe.ts`; a file dropped on `DropZone` and uploaded, through the view probe `packages/ui-kit/testing/view-probe/upload.view.probe.tsx`; and the README and rules guide text on uploads)

## Kit static parts

The kit's static UI parts, which work at zero JS: `Disclosure` (native `<details>`), `Progress` (native `<progress>`), `Image` (required width, height and alt) and `Icon` (twelve bundled inline SVGs). `ui-kit check` fails an `Image` whose `src` literal is on a host outside the app's `img` hosts. The type probe `testing/static-parts.check.tsx` (a missing `width`, `height` or `alt` on `Image`, or an unknown `Icon` name, is a type error) is checked by the types gate, `tsc -p packages/ui-kit`, which includes `testing/`.

Reached by: `@alecsibilia/ui-kit/ui` and `ui-kit check`.

Tests:

- `packages/ui-kit/src/ui/static-parts.test.ts`
- `packages/ui-kit/src/build/check.test.ts` (the Image host check)

## Queries and mutations

The kit scope: the shared query cache, outcome channel and invalidations, `listen` and `refetch`. A query read is shared between views, `QueryOk` updates in place on the client and renders on the server, and query reads keep stable hydration ids.

Reached by: `@alecsibilia/ui-kit/view` (`Query`, `QueryOk`) and the kit scope an app's views run in.

Tests:

- `packages/ui-kit/src/runtime/query-scope.test.ts`
- `packages/ui-kit/src/view/query-hydration-ids.test.ts`
- `packages/ui-kit/src/view/query-ok-in-place.test.ts`
- `packages/ui-kit/src/view/query-ok-ssr.test.ts`
- `packages/ui-kit/src/view/query-shared-read.test.ts`

## Islands and hydration

An app's island table (`defineIslands`), server rendering of island roots, the hydration pass that wakes each island on the client, stable hydration ids, and the pinned Solid versions the hydration reset relies on. `island-api.check.tsx` type-checks the island props and live room refs against a fixture table.

Reached by: `@alecsibilia/ui-kit/client` (the hydration pass), `@alecsibilia/ui-kit/render`, and an app's `islands.ts`.

Tests:

- `packages/ui-kit/src/client/hydration-pass.test.ts`
- `packages/ui-kit/src/client/hydration-reset.test.ts`
- `packages/ui-kit/src/render/index.test.ts`
- `packages/ui-kit/src/view/island-hydration-ids.test.ts`

## Client navigation and routes

Route tables, page routes and the paths they match (`pageRoute`, `classifyPath`, render modes), and where a signed-out visitor is sent (`signInLocation`).

Reached by: an app's `routes.ts` and `@alecsibilia/ui-kit/client` navigation.

Tests:

- `packages/ui-kit/src/worker/page-routes.test.ts`
- `packages/ui-kit/src/view/route-pages-css.test.ts` (a route page's CSS in its `<head>`)

## Head, SEO and agents

Head tags from a route's head and the site settings, the sitemap and robots files, and agent actions: their tool descriptors and the checks before an action sends a message.

Reached by: `@alecsibilia/ui-kit/logic` (`head`, `seo`, agent actions) and `ui-kit build` writing the SEO files.

Tests:

- `packages/ui-kit/src/logic/head.test.ts`
- `packages/ui-kit/src/logic/seo.test.ts`
- `packages/ui-kit/src/logic/agent-actions.test.ts`
- `packages/ui-kit/src/build/seo-files.test.ts`

## Forms

Form state as data (`FormStatus`, `field_errors` from `ValidationFailed`), decoding inputs (`decodeInput`, `formInput`, `NoInput`, `IdInput`), the no-JS form protocol (`formActionHandler`), and the kit's form controls (`Select`, `SegmentedControl`, `Slider`, `NumberField`, `FileInput`, `DropZone`).

Reached by: `@alecsibilia/ui-kit/view` (`Form`), `@alecsibilia/ui-kit/ui` (the controls) and `@alecsibilia/ui-kit/server` (`formActionHandler`, inputs).

Tests:

- `packages/ui-kit/src/logic/form-state.test.ts`
- `packages/ui-kit/src/server/inputs.test.ts`
- `packages/ui-kit/src/server/form-actions.test.ts`
- `packages/ui-kit/src/ui/form-controls.test.ts` (the native form controls `Select`, `SegmentedControl`, `Slider` and `NumberField`: `renderHtml` roles and names, JS-off form values, and a view probe for change Messages and slider arrow keys)
- `packages/ui-kit/src/ui/file-input.test.ts` (the `FileInput` and `DropZone` parts)

## Browser tasks

Heavy, app-specific browser work as browser tasks: files in `src/browser-tasks/<name>.task.lazy.ts` that default-export `defineBrowserTask`, listed in one `src/browser-tasks.ts` table (`defineBrowserTasks`: `load`, optional `workers` with `wasm`, optional `once: 'document'`). A one-shot task runs from `update` as the `runTask` kit Command; its `Result` (the task's tagged error, `Unexpected` or `TaskUnavailable`) comes back as a Message, and a reused key aborts the older run. The Worker build stubs task files out of the server bundle. The runner checks spawn `testing/browser-tasks.probe.ts` under `bun --conditions=browser`.

Reached by: `@alecsibilia/ui-kit/logic` (`defineBrowserTasks`, `runTask`, `TaskUnavailable`) and `@alecsibilia/ui-kit/tasks` (`defineBrowserTask`, browser only).

Tests:

- `packages/ui-kit/src/logic/browser-tasks.test.ts`
- `packages/ui-kit/src/runtime/subscription-runner.test.ts`
- `packages/ui-kit/src/vite/worker-build.test.ts`

## Live rooms

A live room declaration and its typed refs and wire protocol; the client room hub, the `presence` and `roomSaved` subscriptions, the collaborative doc provider and its status, and the LiveCursors engine; the server side: the Worker route, the room's presence and cursors, collaborative docs, and the startup checks.

Reached by: `@alecsibilia/ui-kit/live`, `/live/server`, `/live/cursors` and `/elements/editor`.

Tests:

- `packages/ui-kit/src/live/declaration.test.ts`
- `packages/ui-kit/src/live/protocol.test.ts`
- `packages/ui-kit/src/runtime/room-hub.test.ts`
- `packages/ui-kit/src/logic/subscriptions.test.ts`
- `packages/ui-kit/src/elements/editor/doc-provider.test.ts`
- `packages/ui-kit/src/live/collab-status.test.ts`
- `packages/ui-kit/src/live/cursors/cursor-engine.test.ts`
- `packages/ui-kit/src/live/cursors/index.test.ts` (renders `<LiveCursors>` as an SVG overlay with presentation attributes and no `style` attribute, through `packages/ui-kit/testing/view-probe/live-cursors.view.probe.tsx`)
- `packages/ui-kit/src/live/server/index.test.ts`
- `packages/ui-kit/src/live/server/route.test.ts`
- `packages/ui-kit/src/live/server/room-presence.test.ts`
- `packages/ui-kit/src/live/server/room.test.ts`

## Server runner and sessions

The app's resources and the bindings checked against them (`defineResources`, `bindingSpecsOf`, `resourceProblems`, `bindingsOf`), the runner (`runApp`, `runRead` cache headers, `runWithEnv`), read caching, rate limits, kit errors, and sessions over the kit's `sessions` table (sign in, lazy resolve, sign out, `purgeExpired`).

Reached by: `@alecsibilia/ui-kit/server` (`createRunner`, `createSessions`) and an app's server functions.

Tests:

- `packages/ui-kit/src/logic/resources.test.ts`
- `packages/ui-kit/src/server/bindings.test.ts`
- `packages/ui-kit/src/server/run.test.ts`
- `packages/ui-kit/src/server/read-cache.test.ts`
- `packages/ui-kit/src/server/rate-limit.test.ts`
- `packages/ui-kit/src/server/errors.test.ts`
- `packages/ui-kit/src/server/session.test.ts` (also `fakeD1`'s `sessionsSchema: 'app'`)
- `packages/ui-kit/src/server/one-time.test.ts`
- `packages/ui-kit/src/server/upload.test.ts` (`decodeUpload`: an uploaded file's suffix and size checked before its bytes are read, the bytes as a `Uint8Array`)
- `packages/ui-kit/src/alchemy/migrations.test.ts` (an app-owned `sessions` table: `sessions.schema: 'app'` and `sessionsSchemaProblems`)
- `packages/ui-kit/scripts/sessions-schema-guides.test.ts` (the README, guides and `0001-sessions.sql` header on an app-owned `sessions` table)
- `packages/ui-kit/src/server/mailer.test.ts` (`Mailer`: sends through the `send_email` binding on `prod`, logs each email where the binding is absent, `EmailNotSent`; and `fakeMailer`)
- `packages/ui-kit/scripts/email-guides.test.ts` (the architecture guide's Email section, and the README, rules and testing guides naming `Mailer`, `EmailNotSent` and `fakeMailer`)

## The Worker

`createWorker` and `prepareAppRequest`: the request prelude and route guard, the 404 split and page status probe, the auth redirect, the prerender path, the security headers (CSP nonce or hashes, immutable assets, Server-Timing stripped), and `runScheduled` cleaning up sessions on its cron.

Reached by: `@alecsibilia/ui-kit/worker` in an app's Worker entry.

Tests:

- `packages/ui-kit/src/worker/create-worker.test.ts`
- `packages/ui-kit/src/worker/create-worker-body-bounds.test.ts` (a `/_server` POST body over 1 MiB is a 413 unless it is Solid's one-file upload, with or without a `Content-Length`)
- `packages/ui-kit/src/worker/server-app.test.ts`
- `packages/ui-kit/src/worker/request-prelude.test.ts`
- `packages/ui-kit/src/worker/security.test.ts`
- `packages/ui-kit/src/worker/guard.test.ts` (`guardOutcome`, the pure decision from a guard answer and the route)
- `packages/ui-kit/src/server/guard.test.ts` (the `Guard` answers, the redirect target check, the `GuardInput` type and the README row)
- `packages/ui-kit/src/view/router.test.ts` (a guard's NotFound answer for a matched path: `currentUrl` resolves the NotFound route, `DocumentShell` writes `data-ui-not-found`, `PageNavigation` emits no section data, a `Form`'s `_return` keeps the asked path)

## Local tooling, build and Alchemy

`ui-kit check` (`checkApp`: the import graph rules for browser folders and models, snake_case migrations, and that a file under `worker/` imports the app's `src/security.ts` when it has one), feature folders, the local Vite config, the wrangler config and migrations an app deploys with, Alchemy stage names, and the kit's own pack and structure checks.

Reached by: `ui-kit check`, `@alecsibilia/ui-kit/vite`, `/build` and `/alchemy`, and `bun packages/ui-kit/scripts/check-structure.ts`.

Tests:

- `packages/ui-kit/src/build/check.test.ts`
- `packages/ui-kit/src/build/prerender.test.ts`
- `packages/ui-kit/src/build/feature.test.ts`
- `packages/ui-kit/src/build/feature-registry.test.ts`
- `packages/ui-kit/src/build/feature-scaffold.test.ts`
- `packages/ui-kit/src/build/feature-scaffold.e2e.test.ts` (builds a practice app, scaffolds a feature, and runs its scaffolded view test and view probe with `bun test`)
- `packages/ui-kit/src/vite/local-config.test.ts` (also `wranglerBin` hoisted-workspace resolution, and `localD1Files` and `migrateLocalD1` for a given local D1 file, `UI_KIT_D1_FILE_<binding>`)
- `packages/ui-kit/src/vite/index.test.ts` (the Vite plugin's dev config module: the bindings `vite dev` waits for)
- `packages/ui-kit/src/vite/kit-optimize-deps.test.ts` (`vite dev` never pre-bundles the kit's `.jsx`)
- `packages/ui-kit/src/vite/dev-platform.test.ts` (a given sqlite file as a Worker sees it: `withLocalD1` from the tooling-only `src/vite/local-d1-client.ts`, which the generated `vite dev` and `ui-kit preview` entries wrap envs with, over `serveLocalD1`; the request encoding; blobs round-trip)
- `packages/ui-kit/src/vite/dev-platform.e2e.test.ts` (`vite dev` and `ui-kit preview` over a given sqlite file, starting the real local platform: the `sessions` table check, reads and writes, WAL left alone)
- `packages/ui-kit/scripts/local-d1-file-docs.test.ts` (`UI_KIT_D1_FILE_` in the rules guide and the README)
- `packages/ui-kit/src/alchemy/wrangler-config.test.ts`
- `packages/ui-kit/src/alchemy/migrations.test.ts`
- `packages/ui-kit/src/alchemy/stage.test.ts`
- `packages/ui-kit/src/logic/resource-names.test.ts` (`resourceNamePart`, a binding as part of a D1 or R2 name, `_` to `-`; and `bucketNameProblem`, Cloudflare's bucket name rule)
- `packages/ui-kit/src/vite/node-bin.test.ts` (`nodeBin`: `vite` and `wrangler` hoisted to a workspace root; `ui-kit prerender` runs a hoisted `vite` and prints why, with the path, when it can't)
- `packages/ui-kit/src/alchemy/worker.test.ts`
- `packages/ui-kit/scripts/check-install.test.ts`
- `packages/ui-kit/src/test/solid-jsx.test.ts`
- `packages/ui-kit/src/ui/dialog.test.ts` (`Dialog`'s native `showModal()`, focus trap, Escape and focus return, through `packages/ui-kit/testing/view-probe/dialog.view.probe.tsx`)
- `packages/ui-kit/src/test/view-test.test.ts` (the view test helpers: `renderHtml`, `renderView`, `runViewProbe`, the DOM preload)
- `packages/ui-kit/scripts/check-pack.test.ts`
- `packages/ui-kit/scripts/check-structure.test.ts`
- `packages/ui-kit/scripts/custom-domain-guides.test.ts` (the rules guide, README step 8 and the architecture guide on custom domains)

## Theme

The kit's tokens as a public contract (`src/ui/styles/tokens.css`, listed in the `docs/ui-kit-theme.md` table): a dark and a light scheme following `prefers-color-scheme`, forced by `html[data-theme]`. The visitor's choice is the `ui_theme` cookie: `themeOfCookieHeader` parses it, `DocumentShell` writes it as `data-theme` from the current request, `themeCookie` sets or clears it from a mutation, and the `applyTheme` kit Command updates the open page (`auto` removes `data-theme`). `renderHtml` takes an optional `request`. The `applyTheme` run is checked in the view probe `testing/view-probe/apply-theme.view.probe.ts`. An app's theme is one file, `src/theme.css`, that `ui-kit check` scans with `themeProblems` (only public kit tokens or `--app-*` in `:root`, `data-theme` and `prefers-color-scheme` blocks, `@font-face` on font hosts, `@import` of style hosts); the lint plugin lets only `src/document.tsx` import it.

Reached by: `@alecsibilia/ui-kit/logic` (`themeOfCookieHeader`, `ThemeChoice`, `applyTheme`), `@alecsibilia/ui-kit/server` (`themeCookie`), `@alecsibilia/ui-kit/ui` (`DocumentShell`, the kit's styles) and `@alecsibilia/ui-kit/test` (`renderHtml`'s `request`).

Tests:

- `packages/ui-kit/src/logic/theme.test.ts`
- `packages/ui-kit/src/server/theme.test.ts`
- `packages/ui-kit/src/ui/components/layout.test.ts`
- `packages/ui-kit/src/ui/styles/tokens.test.ts`
- `packages/ui-kit/src/ui/button-shapes.test.ts` (`Button`'s `lg`, `fullWidth`, `edge`)
- `packages/ui-kit/scripts/theme-guides.test.ts` (inputs, tabs, bottom bar on tokens)
- `packages/ui-kit/src/build/theme-check.test.ts` (`themeProblems`)
- `packages/ui-kit/src/build/check.test.ts` (`src/theme.css` in `checkApp`)
- `packages/oxlint-plugin-ui-kit/src/app-layout.test.ts` (who may import `src/theme.css`, and `theme.css` as a root file)

## App components

The `/ui/html` JSX source (`@alecsibilia/ui-kit/ui/html` and its `jsx-runtime`): plain HTML and SVG tags with no `style` prop, for an app's own styled view parts in `src/components/`, while pages, islands and views stay on the closed kit. `ui-kit check` and `ui-kit feature` know the `components/` layer, the install check imports the subpath, and the README and guides define the term.

Reached by: `/** @jsxImportSource @alecsibilia/ui-kit/ui/html */` in an app's `src/components/<name>.component.tsx`.

Tests:

- `packages/ui-kit/scripts/app-components-guides.test.ts`
- `packages/ui-kit/scripts/check-install.test.ts`
- `packages/ui-kit/src/build/feature-scaffold.test.ts`
- `packages/ui-kit/examples/demo/tests/closed-kit-app-components.e2e.test.ts`

## Charts

The `/ui/chart` subpath: `ChartFrame`, `ChartAxis`, `ChartBars`, `ChartLine` and `ChartRule`, SVG parts sized by `viewBox`, keyed by mark `id`, colored by the twelve `--ui-chart-N` series tokens, with the same numbers as a table in a `<details>`. The parts take `/logic`'s chart geometry types, so `stackMarks`, `niceTicks` and `linePath` output feeds them as-is. `BarChart` is drawn as SVG. The architecture guide states the rendering rule.

Reached by: `@alecsibilia/ui-kit/ui/chart`.

Tests:

- `packages/ui-kit/src/ui/chart/chart.test.ts` (with the view probe `packages/ui-kit/testing/chart/chart-marks.view.probe.tsx`)
- `packages/ui-kit/scripts/check-install.test.ts`

## Popover and Tooltip

`Popover` and `Tooltip` on the native `popover` attribute: a trigger linked by `popovertarget` or `aria-describedby`, showing only the app's own content. Their open state stays native (a documented exception to "the model holds all state"). The tooltip's hover, focus and Escape checks run in a view probe, `testing/view-probe/tooltip.view.probe.tsx`.

Reached by: `@alecsibilia/ui-kit/ui` (`Popover`, `Tooltip`).

Tests:

- `packages/ui-kit/src/ui/popover.test.ts`

## Pointer drag part

The kit's `PointerDrag` (`/ui`): keeps pointer state itself, sends Messages only on drag start, drop, cancel and step, and offers an exact-value input.

Reached by: `<PointerDrag>` in an island's view.

Tests:

- `packages/ui-kit/src/ui/pointer-drag.test.ts`
- `packages/oxlint-plugin-ui-kit/src/rules.test.ts` (`PointerDrag` is island-only, by the `interactive-only-in-islands` fixtures)

## Chart handle

`ChartHandle` (`/ui/chart`): a draggable chart point that is an ARIA slider. Pointer positions stay inside the part; Messages go out on start, drop (in viewBox coordinates), cancel and arrow-key step. It is island-only, and sits in a `ChartFrame` set to `interactive`, whose SVG is then a `group` rather than an `img` (an `img` hides its children from the accessibility tree).

Reached by: `<ChartHandle>` in an island's chart.

Tests:

- `packages/ui-kit/src/ui/chart/chart-handle.test.ts` (with the view probe `packages/ui-kit/testing/chart/chart-handle.view.probe.tsx`)
- `packages/oxlint-plugin-ui-kit/src/rules.test.ts` (`ChartHandle` is island-only, by the `interactive-only-in-islands` fixtures)

## The UI kit advocate

The UI kit advocate: a Claude Code subagent (`agents/ui-kit-advocate.md`, shipped in the package with the kit's guides in `docs/`) that reviews a plan against the kit, reading the kit's README and guides fresh each run from the installed kit. `ui-kit advocate install` copies it into the app's `.claude/agents/`, and never overwrites a different copy without `--force`.

Reached by: `ui-kit advocate install [--force]` in an app, then the `ui-kit-advocate` subagent (or `/luca-spec-check` in a repo that depends on the kit).

Tests:

- `packages/ui-kit/src/build/advocate.test.ts`
