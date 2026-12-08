# UI kit: the app architecture it imposes

What an app author writes on the UI kit, how a page is rendered and what it costs on Cloudflare Workers. The rules behind it are in [ui-kit-rules.md](ui-kit-rules.md); where files go is in [ui-kit-structure.md](ui-kit-structure.md). Examples are from the demo, `packages/ui-kit-demo`.

## In one paragraph

A page is **static server HTML with islands**. The route table (`src/routes.ts`) picks the page; the page renders on the server, per request or prerendered at build, inside `<NoHydration>`, so it costs the browser nothing. The parts that need JS are **islands**: entries of one island table (`src/islands.ts`), placed with `<Island of={islands.planner} props={...} />`. A `wake: "load"` island is rendered on the server and hydrated at page load, all islands in one pass; a lazy island (`visible`, `interaction`, `idle`) is a client-only render over the server's fallback HTML, never a late hydrate. Islands that share state use a **page model** (`definePageModel`, read with `usePageModel(def)`): one Foldkit model per page, many views. Server data comes only through `<Query>`, writes only through mutation registries, and models hold only drafts and UI state. Navigation is a full page load, animated by a cross-document view transition and usually prefetched on hover; between routes of one named section the kit swaps the page in place. Pages are sent whole by default, so JS-off readers get every panel, and a page that renders no island ships no JS at all.

## The concepts an author learns

| Concept | Where | Closest precedent |
| --- | --- | --- |
| Model: `init` / `update` / Message, selectors | `models/*.model.ts` | Elm |
| Commands and handlers (`ctx.mutate`, `debounce`, `cancel`, `send`), init Commands | `commands/*.commands.ts` | Elm `Cmd` |
| Kit Commands: `refetch`, `navigate`, `readStorage` / `writeStorage`, `scrollToTop`, `writeClipboard`, `focus` (a kit part's `focusId`), `readFile`, `openFilePicker` (files stay in the browser; models hold a plain `DroppedFile`), `runTask` | models | SolidStart `revalidate`, Elm `Browser.Navigation` |
| Browser tasks: `defineBrowserTasks` (name to `load` thunk, `workers`, `once`), `defineBrowserTask` (`/tasks`) | `browser-tasks.ts`, `browser-tasks/` | Web Workers behind Elm ports |
| Query registry + `GET(...)` server function | `queries/`, `server/functions/` | SolidStart `query()` |
| `<Query pending ok error>` | islands, pages | `createAsync` + `<Suspense>` |
| Mutation registry: `run`, `invalidates`, `changesAccess` | `mutations/` | Remix `action` + revalidation |
| `listen` (query outcome to Message) and `subscriptions` (`every`, `channel`, `presence`, `roomSaved`, `fileDrop`) | models | TanStack `onSuccess`, Elm `subscriptions` |
| Route table: `:params`, `search`, `render`, `ssr`, `auth`, `head`, `navigation`, `speculate`, `presence`, `lazyPage` | `routes.ts` | React Router config |
| Island table (`defineIslands`: name to `wake` + lazy import) and `<Island>` | `islands.ts`, pages | Astro islands |
| Page models: `definePageModel({ name, persist?, init: ({ url }) => ..., update, ... })`, `usePageModel` | `page-models/` | Foldkit's one app model |
| `<Match on>`, `matchTag` | views, models | Elm `case` |
| Server: `createRunner` (`runApp`, `runRead`, `runWithEnv`), `Bindings`, `Session`, `EdgeCache`, `ResponseCookies`, `RequestInfo`, tagged errors to `Result` | `server/` | Effect + a Hono-style handler |
| `<Form mutation status onSubmit next>` | islands | Remix `<Form>` |
| Route `head` + `<Head>`, `site.ts` | `routes.ts`, pages | Remix `meta` |
| Page transitions: `navigation: { client: "<section>" }`, `speculate`, `<Island persist>`, `persist: true` page models | `routes.ts`, pages | Astro view transitions, Turbo Drive |
| Live rooms: typed room refs, `presence` / `roomSaved`, `<LiveCursors>`, `<CollabText>` | `live-rooms.ts`, models, islands | Liveblocks, PartyKit, Phoenix Presence |
| Agent actions (draft): `agentActions(...)` + `<AgentActions>` | models, islands | WebMCP `registerTool` |
| The closed UI kit, lint rules, tsc probes | everywhere | design-system-only codebases, `eslint-plugin-solid` |
| App components: an app's own styled view parts on plain HTML and SVG (`/** @jsxImportSource @alecsibilia/ui-kit/ui/html */`, `class` over token variables, no `style`) | `components/` (for views, islands, pages) | a design system's local components |

Plus the plumbing an app writes once: `resources.ts` (`defineResources`), `worker/index.ts` (`createWorker`), `worker/server-app.ts` (`defineServerApp`), `vite.config.ts` (`uiKit`), `alchemy.run.ts` (`uiKitWorker`). See the [kit README](../README.md).

## One obvious way, task by task

| Task | The way |
| --- | --- |
| Read | `<Query query={registry.x} input={...}>` over a `GET` server function; refresh with `refetch`. |
| Write + revalidate | Command, then `ctx.mutate`, then a `...Finished` Message decided in `update`; `invalidates` refetches; a mutation that changes a shared read awaits `EdgeCache.purge(tags)`. |
| Live feature | `subscriptions`: `channel({ url, decode, toMessage })` to a Durable Object, or a live room. |
| Who's here, cursors, shared text | Live rooms ([guide](ui-kit-live-rooms.md)). |
| Form | `<Form mutation status onSubmit next>`; the model holds `FormStatus`; field errors come from `ValidationFailed.field_errors`. |
| Auth-gated page | `auth: "required"` in the table (the Worker sends a 303 to `/sign-in?next=` before render); programs `yield* sessions.require` and fail with `Unauthorized`; the route model redirects client-side too. The guard only for what the table can't say (a role, a host, an old link). |
| Static vs per-request page | `render: "prerender" \| "ssr"`; for SSR, `ssr: "whole"` (default) or `"stream"`. |
| Head, share card, JSON-LD | `head` on the route (data, or a function of params); `<Head>` inside the page's `<Query ok>` for data-dependent parts. |
| Sitemap, robots | From the table at build (`ui-kit seo-files`); param routes need a provider in `sitemap-sources.ts`. |
| A view part the kit doesn't have | An app component in `src/components/<name>.component.tsx`, styled with the app's stylesheet classes over token variables; the app's token values are in `src/theme.css`. |
| Make part of a page interactive | An island module, an entry in `islands.ts`, `<Island of>` in the page. |
| Share state between islands | A page model. A reaction to another island's read: `listen`. |
| Heavy browser-only work (a WASM sim) | A browser task: `src/browser-tasks/<name>.task.lazy.ts` (`defineBrowserTask`, Effect allowed), an entry in `browser-tasks.ts` (its `workers` are `browser-tasks/<name>.worker.ts` scripts, each given its own CSP), and `runTask({ task, input, key, toMessage })` from `update`. A long run with progress is the `task({ task, input, key, onProgress, toMessage })` subscription, keyed by a run id: leaving the running state aborts it; progress is coalesced (newest value, at most one Message a frame, ten a second). |
| Third-party widget | An island whose script loads in a browser task with `once: 'document'`. The module sets the script's config (never an inline script) and registers its page hook on `window`'s `kit:page-load` event: later runs return the first result, so only that hook sees a client-navigated page. Plus an owner-approved `cspHosts` entry in `src/security.ts`. |

## Data flow

**Reads.** `<Query>` runs in process during SSR (serialized, adopted on hydration) and in the browser when `input` changes or on refetch, as a GET to `/_server/...`. Each read declares a cache policy next to its server function (`READ_CACHE` in `server/functions/<feature>.server.ts`, built with `sharedRead({ maxAgeSec, staleWhileRevalidateSec, tags })` or `PRIVATE_READ`), and `runRead` turns it into headers:

- shared `Ok`: `Cache-Control: no-cache` (browsers revalidate), `CDN-Cache-Control: public, max-age, stale-while-revalidate` (Workers Cache), `Cache-Tag`;
- private: `private, no-store`; an `Err`: `no-store`;
- a read whose program touched `Session` is forced to `private, no-store` at runtime, and `ui-kit/no-public-cache-with-session` flags it where it is declared.

Workers Cache keys on path and query only, which is safe: nothing shared depends on the cookie. A cache hit skips the Worker's CPU, D1 reads and latency but is still billed as a request.

The demo's policy: `loadCharacter` shared 60 s / 300 s; `loadSimStats` shared 1 s / 5 s (collapses bursts); `loadLiveFeed` shared, first paint only; `loadPlan` private (each edit would purge it, and purges are rate-limited); session reads private.

**Writes.** After `Ok` the kit bumps every invalidated query in the page's scope, across islands. A mutation that changes a shared read purges its tag first, so the refetch misses the edge. The purge API allows 5 requests a minute per account, so per-write purges fit only rare writes.

**Conflicts.** A versioned save that loses a race fails with a typed `SaveConflict { expected_version, actual_version }`. `update` keeps the draft, shows a notice and refetches. When the refetched value catches up (`caughtUpWith`), `rebaseDraft({ base, mine, theirs })` merges per field: the user's edited fields win, untouched fields take the server's value, and the merged draft autosaves again.

**Forms.** Without JS: a real POST to the server function's URL with hidden `_return` and `_next` fields. Solid's CSRF check (`Sec-Fetch-Site` / `Origin`) refuses cross-site posts; the kit answers 303 with Solid's encrypted 60 s flash cookie, and the next render shows the outcome. `_next` and `_return` must be local paths. With JS: `onSubmit(fields)` sends a Message, a Command runs `ctx.mutate`, and `formStatusOf(result)` gives the status. Accepted limitation: a no-JS post sending `Origin: null` without `Sec-Fetch-Site` (Safari before 16.4) is refused.

**Where state lives.**

| State | Where | Lifetime |
| --- | --- | --- |
| Shared by several islands (drafts, save state, the route) | a page model, outside every island root | the page |
| One island's UI state (a dialog, a form's status) | `createModel` in the island | the island |
| Server data being shown | the `<Query>` value; drafts sit on top through two-argument selectors | one `<Query>` mount |
| Session | the kit's D1 `sessions` table (SHA-256 of a 256-bit token), cookie `__Host-sid`, 7 days, not sliding | 7 days |
| No-JS form outcome | Solid's encrypted flash cookie | one redirect |
| Edge copies of shared reads | Workers Cache | TTL, or until purged |
| Who is in a room, cursors, a shared doc | [live rooms](ui-kit-live-rooms.md) | while subscribed |
| Durable data | D1, R2 | forever |

**Sessions.** The kit owns only the `sessions` table (`@alecsibilia/ui-kit/migrations/0001-sessions.sql`; with `sessions.schema: 'app'` the app owns it and tests its copy against that file); the app owns users and passes `createSessions({ resources, lookupUser, onEnded })`. The lookup is lazy: `locals.session` reads D1 only when a program reads `Session` or before an `auth: "required"` page renders, at most once per request. The kit's hourly cron deletes expired sessions (batches of 500, up to 20 per run); `onEnded` lets the app drop what belonged to them. The demo rate-limits sign-in (`rateLimit`, 5 per 60 s per IP, before any write).

**One-time codes.** Store only `hashSecret` of a code (`oneTimeCode`), count failed attempts in a D1 column on its row, and let the app's verify mutation spend the code after 5 failed attempts, in the same write. Compare with `secretsEqual`. `rateLimit` per IP is a second guard, never the cap.

## Before render: auth, guard, status

`prepareAppRequest` (the Worker and `vite dev`) runs the `auth: "required"` 303, then the app's guard (`defineServerApp({ guard })`), then the status probe (only after a 200 render). The app owns the decision; the kit gives the request (`url.host`, `method`), the route (`Page` or `NoRoute`) and the session.

- **What reaches it:** page requests (a matched page, any method; an unknown page path). Never `/_server` requests (GET or POST), static files or prerendered routes (`render: "prerender"` is served from assets first). A kit form posts to its mutation's `/_server` URL, so form submits never reach it: each mutation checks access in its server function (`sessions.require`).
- **Lazy session:** `input.session` reads D1 at most once a request (shared with `locals.session`), and only if run.
- **A guard never writes** (prefetch runs it). A write before a redirect is a mutation: `Guard.redirect({ to: '/handoff', status: 302 })`, and `/handoff` is a page whose `Form` runs `accountMutations.handoff` with `next` `"/"`.
- **Guard-only private routes** (an admin page that is a 404 to players) aren't `auth: "required"` and set `speculate: 'none'` and `head: { robots: 'noindex' }`.
- Guarded pages and guard redirects are `private, no-store`; a guard defect is a fixed 500.
- **Page status:** `status` probes a route's primary record; a missing one makes the rendered page a 404. One indexed D1 read before render; a failed probe answers 200.

## Rendering

| Mode | How | With JS off |
| --- | --- | --- |
| Page | Always static server HTML: `<AppScope>` renders the app inside `<NoHydration>`. | Full content. |
| Prerendered | `render: "prerender"`, written by `ui-kit prerender` into `dist/client` with a script-hash CSP in `_headers`. It gets no bindings: a page that calls a server function while rendering fails the build. | Full content. |
| SSR, whole (default) | All data awaited, one document. | Full content; forms work. |
| SSR, stream (`ssr: "stream"`) | Shell first, each `<Query>` streams in. | Only the fallbacks. |
| Island, `wake: "load"` | Rendered on the server; the client preloads every island module, then hydrates every root in one loop after load. | Full content. |
| Island, lazy | The use site's `fallback`; when the trigger fires (never before the hydration pass ends) a client-only render replaces it, and the waking click is replayed. | The fallback. |
| Nested `<Island load>` | A client-only widget inside a hydrated island (CodeMirror, the collab editor). | Its fallback. |
| No island on the page | `createPageRenderer` removes every executable script and modulepreload: 0 bytes of JS. | Same. |
| Unknown path | The table's `NotFound`, whole, 404, `noindex`, no JS. | Same. |

**Late hydration is impossible through the kit.** The wake lives in the island table (a hydrated entry has no lazy wake), each hydration pass runs once, and `<Island of>` throws inside another island. A client navigation runs one more pass per page ([page transitions](ui-kit-page-transitions.md)).

**Charts** (`/ui/chart`): saved or public data renders through `<Query ok>` at zero JS. A draft, personal or interactive chart is a `wake: 'visible'` lazy island; its fallback is that chart from saved data, its props JSON series.

## Page models

- **One instance per page.** The page's scope maps each definition to its instance. The first `usePageModel(def)` creates it in a detached root (`pm-<name>`), so whichever island asks first, it costs that island no hydration ids.
- **Server and browser start alike.** `init` receives `({ url })` and must read only the URL and constants, never time, randomness or storage. The same instance renders the static HTML and every island on the server; the browser builds it from the same `init`, so hydration matches.
- **Start after hydration.** Init Commands, `listens`, `subscriptions` and `urlChanged` start only after every island root has hydrated and Solid's hydration phase has ended, never on the server.
- **Static HTML around islands** renders once on the server and never updates. What changes belongs in an island.
- **`onTrace`** lets one page model record into another (the demo's planner records into the trace model).

## Navigation

Full page loads by default: links are plain `<a href>`, the `navigate` Command is `location.assign`. Every page gets cross-document view transitions and speculation rules from the route table. Routes in the same named section (`navigation: { client: "app" }`) swap in place, keeping `persist` islands, `persist: true` page models and room sockets; crossing sections is a full load. Details: [ui-kit-page-transitions.md](ui-kit-page-transitions.md).

## Email

Declare a sender in `email` and build `Mailer.layer({ resources, binding })` once in `AppLayer`. Only `prod` sends: previews, `vite dev` and `ui-kit preview` log each email instead. Onboarding the sending domain is the owner's, in the Cloudflare dashboard.

## Hosting and costs

Measured in the spike on local workerd: estimates, not bills. Re-measure with `ui-kit measure-cpu`.

| Cost | Driven by | Spike numbers |
| --- | --- | --- |
| CPU, warm `/` | Solid SSR, seroval, Effect per server call | ~3.5 to 6 ms |
| CPU, first request after isolate start | V8 compiling functions on first call | ~20 ms |
| Worker requests | 1 per SSR page, 1 per browser read (edge hits too), 1 per WebSocket connect, 1 per hover prefetch | |
| Session lookup | 1 D1 read + SHA-256, only when the request needs the session | |
| JS on load (gzip) | Solid runtime + island chunks | `/` ~92 kB with 9+ islands, presence and client navigation; a page with no island 0 |
| Server bundle | `server.js` | ~670 kB raw, ~210 kB gzip |

**Why Workers Paid (owner, 2026-12-04).** Free allows 10 ms CPU per request; the cold first request is ~20 ms. Paid includes 10 M requests and 30 M CPU-ms a month.

## What an experienced developer will find surprising

1. **A whole page's first byte waits for its slowest read.** Cache slow public reads. A streamed page is blank without JS, so streaming is opt-in.
2. **Selectors take two arguments** (`shownSlots(model, plan)`): the model's draft over the query's value.
3. **Invalidation is written twice:** the registry's `invalidates` (browsers) and the program's `EdgeCache.purge` (the edge); a forgotten purge serves stale data.
4. **Cache policy lives next to the server function**, not next to the registry entry the view reads.
5. **Pages take three props** (`route`, `paths`, `sendNav`).
6. **`lazyPage(() => import(...))`** exists to break a TypeScript inference cycle.
7. **Registry ids are repeated as strings** in `refetch<typeof q>('planCollab')` and `listen` (type-checked).
8. **Static HTML around an island never updates**, and island props are JSON only. A `persist` page model shows `init` while the next page hydrates, then its live state.
9. **Auth reaches the shell from query outcomes:** the kit's route model hears the viewer query and any read failing `Unauthorized`, echoing the Worker.
10. **Five files for one read**, where Remix needs one; in exchange it is cached, typed, decoded and linted.

## Compared with known patterns

- **Elm / Foldkit:** closest; server data lives in `<Query>`, not the model.
- **Remix:** the route table and `<Form>` read alike; no route loaders (`<Query>` is per panel).
- **SolidStart:** the same server functions, flash cookie and CSRF, renamed.
- **Astro:** static HTML and islands, with one island table and page models.
- **LiveView:** the server owns truth and auth; the state machine runs in the browser.

## Open questions for the owner

- **Agent actions** (draft, behind `site.ts`'s `agentSurface` flag): add a kit "ask the user" for write actions, or wait for WebMCP to settle confirmation? Ship the flag off until then.
- **`/architecture` loads its ~97 kB snippet chunk** while hydrating: a query whose execute is a lazy import should skip it while hydrating.
- **Many small islands on one page** (9 on `/`): group them, or let Vite merge chunks?
- **Frequently written reads:** keep them private (`loadPlan`), or version the URL?
- **Third-party hosts:** who approves a CSP host, and for which directives.
- **Speculation cost:** each SSR prefetch is a billed render. Prefetch only prerendered routes?
- **`/live/feed` has no auth:** it checks the Origin only.
