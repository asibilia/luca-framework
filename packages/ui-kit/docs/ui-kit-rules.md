# UI kit rules

The rules every app built on the UI kit (`packages/ui-kit`, `@alecsibilia/ui-kit`) follows, and the rules the kit itself keeps. A review finding is judged against this page: when a finding conflicts with a rule, the rule wins, unless the finding shows the rule breaks rule 1 of the priority order.

**Scope.** The kit is a framework for future apps, not features for one app. Decisions are kit capabilities and hooks; app policy (who may edit a room, what a user is) stays in apps. The demo (`packages/ui-kit-demo`) exists only to prove the kit.

**Where it comes from.** The armory planner moved to the CAFE stack (Cloudflare, Alchemy, Foldkit, Effect 4). The kit swaps Foldkit for Solid 2 but keeps its structure.

Guides: [architecture](ui-kit-architecture.md), [structure](ui-kit-structure.md), [live rooms](ui-kit-live-rooms.md), [page transitions](ui-kit-page-transitions.md). Package docs: [kit README](../README.md), [lint plugin README](../../oxlint-plugin-ui-kit/README.md).

## Stack and hosting

Every decision must work on Cloudflare Workers, not only on Bun.

| Layer | Choice | What it means |
| --- | --- | --- |
| Hosting | Cloudflare Workers, Workers Static Assets for built files | Server code runs in workerd: no filesystem, no long-lived process, no per-request state at module level. Node APIs only through `nodejs_compat`. |
| Plan | Workers Paid (owner, 2026-12-04) | CPU per request is still measured (`ui-kit measure-cpu`) and kept low. No module-scope warm-up render. Prerender what doesn't change per request. Keep the server bundle small. |
| Infra as code | Alchemy 2 (`2.0.0-beta.87`, pinned exactly) through the kit's `uiKitWorker` inside an app-owned stack (or `uiKitApp`, which deploys PR previews only) | Every resource and binding comes from one declaration, `src/resources.ts` (`defineResources`). Stages: `prod` and `pr-<n>` previews (destroyed on close). A looked-up D1 in `use` is never created or migrated. Only the deploy workflow deploys; no deploy script in `package.json`. The Alchemy CLI runs under Node (`bunx alchemy`, never `bunx --bun`). |
| Data | D1, R2, Durable Objects, Workers Rate Limiting, Workers Cache, Email Sending | Email Sending is a `send_email` binding per sender in `email`, bound on `prod` only; elsewhere it is absent and mail is logged, not sent. Server code reaches them through bindings provided per call as Effect services, so tests swap in fakes. |
| Server logic | Effect 4 (`4.2.0`), server and browser tasks | No Effect runtime in first-load client chunks; Effect is allowed only in `browser-tasks/` modules. Errors cross the wire as plain tagged JSON. |
| UI | Solid 2.0.4 (`solid-js`, `@solidjs/web`, `@solidjs/vite-plugin` 3.0.1) + the kit | Pinned exactly: the kit's hydration reset depends on Solid's internals. |
| Tooling | Bun, Vite 8, TypeScript 7, oxlint, oxfmt | `bunfig.toml`'s `minimumReleaseAge` applies to every new dependency. |
| Delivery | Strict CSP and `Referrer-Policy: no-referrer`; Cloudflare Web Analytics is the only third party | No inline script the CSP can't allow. A new third-party host needs the owner, and goes in the app's security table, `src/security.ts` (`defineSecurity({ cspHosts })`, exact `https://` origins only). |
| Visitors | Pages make sense with JS off (agents, fetchers) | Server HTML is the real content; islands always have semantic fallbacks. |

Custom domains: on `prod`, an app-owned `Alchemy.Stack` calls `uiKitWorker` with `domain: { name, aliases, redirects }`. `aliases` are more hostnames the Worker serves; `redirects` answer 301 to `name` before the Worker runs, keeping the path and query. `workersDev` is off on `prod` (on for `pr-<n>` previews), so a `prod` Worker needs a `domain`. `uiKitApp` takes no `domain`: it is for PR previews only. The app's `site.ts` origin must be `https://` followed by `domain.name`.

## Priority order

1. **Never lose Solid's performance or features.** SSR, hydration, fine-grained updates and the JSX compiler stay intact. A kit abstraction that forces coarse re-rendering, remounting on data change or extra hydration work is a bug, however nicely it reads.
2. **Foldkit-style logic.** Pure `Model`, `Message`, `update`, `Command`, the same shape everywhere.
3. **Dumb JSX.** JSX only reads state and sends Messages. It makes no decisions.

## Logic: `models/`

- One state primitive in app code: a model, either island-local (`createModel({ init, update, commands?, listens?, subscriptions? })` from `/view`, returning `[state, send]`, read as `state()`) or shared by a page's islands (`definePageModel` from `/logic`, read with `usePageModel`). Raw `createSignal`, `createStore`, `createEffect` are banned in app code.
- `update(model, msg)` is pure: it returns the model, or `[model, commands]`. Commands are data; the kit runs them.
- Every action is a Message. No raw callbacks like `retry()`.
- State uses tagged unions or `as const` enums, not booleans or nullables (`ui-kit/no-boolean-in-model`, `ui-kit/no-nullable-in-model`).
- `models/` files import no Solid, no DOM, no Effect values (`ui-kit/model-imports-pure`, and `ui-kit check` over the whole import graph). They are tested with `story()` under `bun test` in milliseconds.
- Decisions (which view, label or error state) live in models, as state or selectors.
- Times and numbers are formatted with a fixed locale and time zone in model selectors, so server and browser print the same thing. Servers send times as epoch ms.

## Views: `views/`, `islands/`, `pages/`, `components/`

- **A closed kit, with one open layer: `src/components/`.** `jsxImportSource` is `@alecsibilia/ui-kit/ui`, so raw HTML tags are type errors in pages, islands and views. Kit parts take tokens, not `class` or `style`. Only app components in `src/components/` switch to the `/ui/html` JSX source (below).
- **App components.** An app component is an app's own styled view part, in `src/components/<name>.component.tsx`. It sets `/** @jsxImportSource @alecsibilia/ui-kit/ui/html */` and may use plain HTML and SVG tags, typed against the real elements. It styles with `class`, naming the app's own stylesheet classes, which use only `var(--…)` values for colors, radii and fonts; the app's token values are in `src/theme.css`, imported only by `src/document.tsx`. `style` is a type error and a lint error there (`ui-kit/no-raw-style-props`), and the pragma or an import of `/ui/html` anywhere else is a lint error (`ui-kit/html-jsx-only-in-components`). Every view rule below applies to app components too, and the JSX accessibility rules are on for them. They import `lib/`, type-only `schemas/`, other components, `/ui`, `/logic`, and only `For` and `Match` from `/view`; only views, islands and pages import them.
- **The theme**: public tokens, dark and light, in [ui-kit-theme.md](ui-kit-theme.md).
- No `solid-js` or `@solidjs/*` imports in app code (`ui-kit/no-solid-imports`).
- Banned in JSX: `?:`, `&&`, `||`, `??`, `===`, `!==`, `!`, `<`, `>`, `<=`, `>=`, `typeof`, `instanceof`, `in`, `?.`, function bodies and `function` expressions (`ui-kit/no-logic-in-jsx`). Comparisons and negations are decisions: they become selectors.
- Calls in JSX are only `send(...)` and selectors from models (`ui-kit/jsx-calls-send-or-selector`). A component body holds only bindings: `return`, `const [x, send] = ...` from the kit, kit hook calls, selector calls, plain aliases and types (`ui-kit/component-body-bindings-only`).
- Branching is `<Match on={...}>{{ Tag: (s) => <Comp /> }}</Match>`, exhaustive by type. `<Show>` and `<Errored>` are not exported. `<For>` is keyed by a stable id.
- No destructuring of props or handler params (Solid's reactivity trap).
- App code never calls a server function directly: only `queries/` and `mutations/` registries import `server/functions/` (`ui-kit/writes-only-via-mutations`).

## Data and errors

- **One read path.** `<Query query={registry.key} input={...} pending ok error />` over a `GET(...)` server function from a per-feature `createQueryRegistry`. Models get server data only as Messages (query outcomes via `listen`, mutation results). No seeding a model's `init` from a query (`ui-kit/no-model-init-from-query`). Models hold drafts and UI state.
- **Writes mirror reads.** A per-feature `createMutationRegistry` entry is `{ run, invalidates, changesAccess? }`. Commands call `ctx.mutate`; the result returns as a Message; the kit refetches the invalidated queries on every island. Refetch is a kit Command (`refetch(...)`), not a hand-made counter.
- **Errors.** Server functions return `Result` values (`ok` or a tagged error) mapped from Effect's typed failures. Only `_tag`, `message` and schema fields cross the wire. `error` on `<Query>` is optional (omitted: the kit's notice; given: one case per tag, including `Unexpected`). Errors are named after the thing that failed. The kit's own errors are `ValidationFailed` (with `field_errors`), `Unauthorized`, `RateLimited`, `EmailNotSent`, `FileTooLarge` and `FileTypeRefused`.
- **Subscriptions** are data from a model's state (`every`, `channel`, `presence`, `roomSaved`); the kit starts and stops them. Views never start polling or listeners.
- **Browser tasks.** Heavy, app-specific, browser-only work (a WASM sim, a third-party script) is a browser task: `src/browser-tasks/<name>.task.lazy.ts`, default-exporting `defineBrowserTask` (`/tasks`), listed in `src/browser-tasks.ts` (`defineBrowserTasks`). A worker the table declares (`workers: { armorySim: { wasm: true } }`) is the script `src/browser-tasks/armory-sim.worker.ts`; the build writes its CSP in `_headers`, and an app's own `_headers` never sets one. A model runs it with the `runTask` kit Command; the `Result` (the task's tagged error, `Unexpected`, or `TaskUnavailable` when its chunk is gone) comes back as a Message, and a reused `key` aborts the older run. A long run with progress is the `task` subscription, built from model state: removing it or changing its `key` aborts the run (the task terminates its workers on the signal), and a stopped run delivers nothing. Task files never call the app's server (`ui-kit/browser-task-no-server`).
- **Cross-panel reactions.** Prefer two islands reading the same query (deduped per page). For reactions, use `listen` (a query outcome becomes another model's Message).
- **Every `"use server"` export is a public endpoint.** It decodes its input with Effect Schema first (`decodeInput`, `NoInput`, `IdInput`), failing with `ValidationFailed` (`ui-kit/use-server-decodes-input`).
- **Wire keys are `snake_case`** (`field_errors`, `plan_id`); model fields, props and the app's own variables stay camelCase. See [structure](ui-kit-structure.md#snake_case-on-the-wire).

## Server and Workers runtime

- **One Worker entry** (`createWorker`) owns the request: it puts `env`/`ctx` and the session on Solid's request event (`locals`), sets security headers and makes the CSP nonce.
- **Service Layers are built once at module level** and read the kit's `Bindings` when a method runs. Each call provides only its per-call services (`createRunner`). Per-call Layers cost ~1.2 ms of a 7 ms workerd request. No module-level value holds a binding, and no module-level mutable state (`ui-kit/no-module-level-mutable-state`).
- **No `new Date()` or `Math.random()` at module scope** (workerd freezes time there; `ui-kit/no-module-scope-impure-call`).
- **Reads never write.** A GET-shaped read (page render, query, poll) doesn't write to D1 or R2. Writes happen only in mutations, so speculative prefetch is safe.
- **Unknown paths.** A page path missing from the table gets the table's `NotFound` page, status 404, no data queries. Asset-shaped paths and unknown `/_server/*` ids get a short static 404 with no render. Worker and `vite dev` share one classifier.
- **Hashed build assets** are served `Cache-Control: public, max-age=31536000, immutable`.
- **CSP.** Per-request pages use a nonce; prerendered pages use script hashes written into `_headers` at build. No `'unsafe-inline'` for scripts. Both build their policy from the app's `src/security.ts` (`defineSecurity({ cspHosts, wasm, blobWorkers })`), or the kit defaults without it. The kit writes every CSP: each worker in `src/browser-tasks.ts` gets its script's own rule (`script-src 'self'`, the `connect` hosts, `'wasm-unsafe-eval'` for `wasm: true`); the app's `public/_headers` rules follow the kit's and may not set a CSP; the build fails over Cloudflare's limits (2,000 characters a line, 100 rules).
- **Prerender** pages that don't change per request (`render: "prerender"`); per-request SSR only where needed.
- **Live updates** use a Durable Object channel or a live room, not polling.
- **Client-only code** (lazy islands, CodeMirror, `?raw` sources) never lands in the server bundle or the shared client entry.

## Owner decisions

Dated spike decisions, each with its why.

- **Workers Paid** (2026-12-04): cold first requests (~20 ms CPU) are ordinary on Paid; the module-scope warm-up render was a hack and is not shipped. See [architecture](ui-kit-architecture.md#hosting-and-costs).
- **Read caching** (2026-12-04): cache where it makes sense. Public, non-personal GET reads may be edge-cached with an explicit policy, purged by the mutations that change them. Anything that depends on the session is never shared-cached.
- **Forms** (2026-12-04): a kit `<Form>` bound to a registered mutation works without JS (real POST, server-side decode, redirect or re-render with field errors) and is enhanced with JS.
- **URL params** (2026-12-04): the route table types and decodes path and search params; params reach models as data; navigating with new params is a Message.
- **Auth** (agent's call, owner deferred): session cookie (HttpOnly, Secure, SameSite=Lax) backed by D1. `auth: "required"` routes redirect before any render. Programs read the session through the kit's `Session` service and fail with `Unauthorized`.
- **One way for server data into a model** (owner agreed): `<Query>` is the only read path (see above).
- **Render mode** (2026-12-04): a whole page is the default, so every reader gets full content. `ssr: "stream"` is opt-in per route, for signed-in pages with slow, non-essential parts.
- **Head and SEO** (2026-12-04): every public route declares `head` with a title and description (`ui-kit/route-head-required`); canonical and `og:url` are absolute; auth-only, sign-in and NotFound pages are `noindex`; the sitemap lists public, indexable routes; JSON-LD is a data block.
- **Islands everywhere** (2026-12-05): every page is static server HTML; only `<Island>` parts ship JS. Islands share state through page models. Whole-page hydration is no longer a mode.
- **Island wake** (2026-12-05): islands hydrate at load in one pass. A lazy island is a client-only render over real server HTML: late hydration of server HTML is impossible by construction (solidjs/solid#3845), and lint enforces it.
- **Server components**: parked until Solid ships them as stable.
- **Multiplayer** (2026-12-05): presence is opt-in per route; cursors are opt-in per room type; live editing is Yjs through a per-room Durable Object; permissions are an app hook (`authorize`), not a fixed policy. See [live rooms](ui-kit-live-rooms.md).
- **Defaults the agent chose** (the owner may override): anonymous presence counts tabs (no new cookie); offline edits don't survive closing the tab; a room may persist its document to D1 (a documented exception to "writes only through mutations"); a save conflict keeps the user's edits on top of the newer version (`rebaseDraft`); `style-src-attr 'unsafe-inline'` stays for now (the kit's `style=""`), with the goal of removing it.
- **Alchemy is part of the framework** (2026-12-05): every kit feature that needs Cloudflare resources turns them on in one declaration (`defineResources`), from which the Alchemy stack, local dev bindings and the typed server bindings are all derived.
- **Page transitions** (2026-12-05): two layers, the second by named section. See [page transitions](ui-kit-page-transitions.md).
- **Structure and standards** (2026-12-05): app code is layer-first; tests sit next to the code; generic plumbing lives in the kit. Luca adopts the kit's stack (TypeScript 7, Effect Schema, Effect `Context.Service` classes, oxlint) while keeping luca's formatting options and lint rules and `snake_case` wire and database keys. Luca's own code keeps Zod (decided 2026-12-06): agent SDKs such as the Claude Agent SDK's `tool()` take Zod, so Effect Schema stays inside the kit and its apps, and a schema that crosses between them meets at Standard Schema, unconverted.
- **Browser tasks** (2026-12-07): heavy browser-only work is a browser task, loaded only when first asked for, kept out of the server build (a stub that throws `browser task loaded on the server`) and the first load. Effect is allowed in task files (`src/browser-tasks/**`), which are their own chunks, and nowhere else in the browser.
- **Final structure calls** (2026-12-05): the kit owns only the `sessions` table (apps own users and pass `lookupUser`) (2026-12-08: with `sessions.schema: 'app'` the app owns it; the kit checks it has every column of `0001-sessions.sql`); the formatter is oxfmt with luca's options and its import sorting; the cross-feature import check (`ui-kit/feature-name`) is a warning until the armory moves.
- **App components** (2026-12-07): an app keeps its own styled view parts, app components, in `src/components/<name>.component.tsx`, on the kit's second JSX source, `/ui/html` (plain HTML and SVG tags, no `style`). Pages, islands and views stay on the closed kit, so a part the kit lacks (a gear slot, character art) has a sanctioned home without opening every layer. `feature-name` skips `components/`, as it skips `lib/`.
- **Native open state** (2026-12-07): a `<details>` element (the kit's disclosure) and an element with the `popover` attribute (the kit's `Popover` and `Tooltip`) keep their open state in the browser, not in the model: a documented exception to "the model holds all state". The browser opens, closes and handles Escape for them, and they show only the app's own content. `Popover` works with JS off (`popovertarget`); `Tooltip` opens on hover and focus, so it is island code (`ui-kit/interactive-only-in-islands`).

## Testing

- Logic is tested without rendering JSX (`story()`). Kit runtime behavior (reactivity, hydration ids, identity) is tested with probes: a `<name>.probe.ts` run by its test under `bun --conditions=browser` (plain `bun test` resolves Solid to its server build).
- Every change passes the repo's checks: `bun test`, the type checks (one per package), `bun run lint`. Build checks and workerd runs are `*.e2e.test.ts` (luca's `slow_test`).
- Kit changes that touch rendering get a browser pass on the demo (`bun run dev`, then `bun run preview`), and CPU per request measured on local workerd (`ui-kit measure-cpu`).

## Enforcement

Every rule a machine can check is checked by lint, not review: `packages/oxlint-plugin-ui-kit` (rule ids `ui-kit/*`, [README](../../oxlint-plugin-ui-kit/README.md)), plus `ui-kit check` for whole-graph checks and tsc probes (`*.check.tsx`) for type-level rules (closed JSX, exhaustive cases, typed room refs). A change that adds or changes a rule also adds or changes its lint rule and fixtures.

## Judging a review finding

- **Fix:** a real bug, or a breach of rule 1.
- **Skip:** the suggestion breaks a rule above (say which).
- **Ask the owner:** a real design trade-off these rules don't settle.

Each review round also asks what the kit makes app authors do, and whether it is sane: one obvious way to read, write and share state; a page whose rendering an author can predict; known costs on Workers; familiar patterns (Elm/Foldkit, Remix, SolidStart, Astro, LiveView), with anything unprecedented earning its place; and an escape hatch for what the kit doesn't cover. The answers live in [architecture](ui-kit-architecture.md).
