# UI kit: page transitions

How pages change on the UI kit, and what an app writes for it. Two layers: the first is on for every page and costs no JS; the second is opt-in per route, by named section. Owner decisions "Page transitions" and "Named sections" (2026-12-05) are in [ui-kit-rules.md](ui-kit-rules.md); how pages render is in [ui-kit-architecture.md](ui-kit-architecture.md); how room sockets carry over is in [ui-kit-live-rooms.md](ui-kit-live-rooms.md).

Why two layers: a full page load keeps every page simple (static HTML, islands hydrated once, JS-off readers see the same thing), and the browser can now animate and prefetch it with no JS. Only some flows need state to survive a navigation (a presence socket, an unsaved draft), so the in-place swap, which leans on a private Solid flag, is opt-in where it pays.

## Layer 1: every page, zero JS

- **Cross-document view transitions.** `packages/ui-kit/src/ui/styles/transitions.css` declares `@view-transition { navigation: auto }` with a 160 ms root crossfade, inside `@media (prefers-reduced-motion: no-preference)`. The nav bar and the bottom `TabBar` are each their own transition group (`view-transition-name: ui-navbar` and `ui-tab-bar`), so they stay put. A transition name must be unique on a page, so draw one `TabBar` per page, outside its islands. It works with JS off, with form posts and with the back/forward cache. Pointer input on the incoming page goes to the transition while it runs, which is why it is short.
- **Speculation rules from the route table.** `<PageNavigation routes={routes} />` in the document head writes one `<script type="speculationrules">`:
  - `speculate: "prefetch"` (the default for public routes): the browser fetches the page on a 200 ms hover or pointerdown (Chrome's `moderate`).
  - `speculate: "prerender"` (opt-in): renders it in a hidden tab on hover. The client entry waits for `prerenderingchange`, so a prerendered page hydrates nothing and opens no socket until it is shown.
  - `speculate: "none"`, and always for `auth: "required"` routes: a personal page is never fetched speculatively. Rules never cover `/_server/*`, links with `data-kit-reload`, `rel="nofollow"`, `download` or `target="_blank"`. Only links (GET) are covered; writes are POST mutations and reads never write, which is what makes speculation safe.
  - CSP: the script carries the request's nonce on SSR pages; on prerendered pages the build hashes it into `_headers`. It isn't executable JS, so a page with no island keeps it and still ships 0 bytes of JS.

## Layer 2: client navigation, by named section

A route opts in by naming its **section**: `navigation: { client: "app" }` (on `render: "ssr"` routes only: a prerendered page has a hash CSP). Between two routes of the same section, a link click or the `navigate` Command swaps the page instead of loading a new document. Crossing sections, or going to a `"document"` route (the default), is a **full load**: a new document, so persisted islands, page models and held room sockets all reset.

```ts
// src/routes.ts: the app's sections are a closed set (a typo is a type error)
export type AppSection = 'app' | 'account'
export const routes = {
    LiveDemo:     { path: '/',              render: 'ssr', navigation: { client: 'app' }, presence: true, ... },
    PlanDetail:   { path: '/plans/:planId', render: 'ssr', navigation: { client: 'app' }, presence: true, ... },
    SignIn:       { path: '/sign-in',       render: 'ssr', navigation: { client: 'account' }, ... },
    Account:      { path: '/account',       render: 'ssr', navigation: { client: 'account' }, auth: 'required', ... },
    Architecture: { path: '/architecture',  render: 'prerender', speculate: 'prerender', ... }, // always a full load
} as const satisfies RouteTable<AppSection>

// a page: keep this island alive when the next page renders it with the same props
<Island of={islands.roomPresence} persist props={{ room: planRoom(planId), testId: 'plan-presence' }} />

// a page model: survive navigation within the section (off by default)
export const plannerPage = definePageModel({ name: 'planner', persist: true, init, update, ... })
```

**Sections.** A page in a section gets a head data block with its section name and only that section's route patterns (`{"section":"app","client":["/","/plans/:planId"]}`). The runtime intercepts only links that match them, so a link into another section is never touched. Before swapping, it also checks that the fetched page names the same section, and the page scope disposes any persisted page model whose section differs from the next page's (`scope.nextPage(section)`), so persisted state can't leak across sections even if the table changes under a running page. Section names are a closed type per app (`RouteTable<'app' | 'account'>`, `SectionOf<typeof routes>`).

**One navigation within a section** (`packages/ui-kit/src/client/nav-client.ts`, with `head-swap.ts`):

1. **Fetch** the page with `X-Kit-Nav: 1`; a newer navigation aborts an older one. Hovering a link into the section for 80 ms prefetches it (kept 10 s). Once the runtime runs, the browser's own speculative prefetch is turned off for this section's routes (`html[data-kit-client-nav="app"]`), so a click never renders the page twice; links into other sections keep the browser's prefetch.
2. **Fall back to a full load** on: a network error; a non-OK status; a non-HTML or cross-origin answer; a redirect out of the section (an auth redirect to a sign-in page of another section); a target without client navigation or of another section; a new client build (the entry URL changed); a response whose CSP has no nonce (a hash-CSP prerendered page); Solid's hydration globals not looking as expected; any error once the swap started.
3. **Pick the scripts to run:** only the fetched page's inline scripts its own response CSP allows (its nonce, or a listed `sha256`). A script the parser would block on a direct load is skipped here too. With no CSP on either side (`vite dev`), every inline script runs, as on a direct load.
4. **Prepare:** give the new page's island roots a fresh hydration-id namespace (`i0_` becomes `n3i0_`, on `data-kit-island-id`, `_hk`, and the serialized-data and module-map keys in its scripts), and load its stylesheets and island modules, so the swap and the hydration pass then run in one task.
5. **Swap** (inside `document.startViewTransition` unless reduced motion): move `persist` islands into the new body; dispose every other island root and every page model not declared `persist`; replace the page's head tags (title, meta, canonical, alternates, JSON-LD, agent manifest); replace the body; push the URL; re-run the allowed scripts with this document's nonce; delete the gone roots' serialized data; reopen Solid's hydration and hydrate the new islands in **one pass**.
6. **Rooms:** room sockets are held across the swap. A room the next page uses again keeps its socket (no reconnect; its last `welcome` and `presence` replay at once); the others close 500 ms after the new page's islands started.
7. **After:** scroll to the top (or `#hash`, or the saved position on Back / Forward: one history entry per navigation, `scrollRestoration = "manual"`), focus the new page's `h1` and announce its title in a polite live region. A `kit:page-load` event on `window` carries the timings.

What stays the same: links are plain `<a href>` and forms are real forms (the runtime never intercepts a submit), so JS-off readers, agents and crawlers see full page loads. The page is still static server HTML; no page code reaches the browser. The `navigate` Command follows the same rule: a client navigation when the target is in this page's section and the runtime is running, `location.assign` otherwise.

### Persistence

- **Scope: one section.** Everything below survives only between pages of one section.
- **`<Island of persist>`** is kept when the next page renders the same island with the same props (key: island name + JSON props, like Astro's `transition:persist`). It keeps its DOM, its Solid root, its island-local models and its sockets, and moves to wherever the next page puts it. Lint: `ui-kit/island-persist` (only on `<Island of>`, as a plain flag).
- **`definePageModel({ persist: true })`**: the instance, its timers, subscriptions and pending Commands carry over. The next page's islands hydrate against `init` (what its server HTML was rendered from), then show the carried-over state: one fine-grained update right after the pass. Leave it off for anything tied to one page's URL (the route model).
- **Everything else** (non-persist page models, island roots, query outcomes) belongs to one page and is disposed by the swap. The query cache, invalidations and the room hub belong to the document.

The demo has two sections. `"app"` is `/` and `/plans/:planId`: the plan's presence badge is `persist`, so it keeps its socket, and the planner and trace page models are `persist`, so an unsaved draft and the trace carry over. `"account"` is `/sign-in` and `/account`: signing in swaps to the account page in place. `/` to `/account` crosses sections and is a full load. `/architecture` is prerendered (hash CSP), so it is always a full load.

## The Solid reset (private API)

Solid 2 hydrates server HTML once per document (`_$HY.done`; solidjs/solid#3845, closed as intended). The kit owns the reset in one file, `packages/ui-kit/src/client/hydration-reset.ts`, for the one safe case: DOM parsed from a response, inserted and claimed in the same task, with freshly serialized data under fresh ids. Astro's Solid renderer ships the same reset. It is pinned:

- `packages/ui-kit/src/client/hydration-reset.test.ts` reads the installed Solid and fails loudly if any line the reset relies on moves (the `hydrate()` gate, `done` set after the drain, per-pass state, the serialized-data and module maps keyed by id), or if the installed versions differ from `SOLID_HYDRATION_PIN` (Solid 2.0.4, `@solidjs/web` 2.0.4). The kit's peer dependencies pin the same versions.
- `packages/ui-kit/examples/demo/tests/e2e/client-nav.e2e.ts` (Playwright, against a running server) checks that after a client navigation no new-page island node is replaced and every island binds the same handlers as on a direct load.
- **If it breaks**, remove the `navigation: { client: ... }` sections from the table: every link is a full load again, and layer 1 still applies.

App code may not touch `_$HY`, `hydrate`, `<Hydration>` or `<NoHydration>` (`ui-kit/no-late-hydration`). No upstream Solid issue for now (owner).

## Lint

- `ui-kit/route-navigation` (`routes.ts`): `speculate` and `presence` are literals; `navigation` is `"document"` or `{ client: "<literal>" }` where the literal is one of the table's declared sections (the `RouteTable<...>` type argument, string literals or a same-file alias); a section only on `render: "ssr"` routes; no speculation on `auth: "required"` routes.
- `ui-kit/persist-in-client-section` (warning, heuristic): `<Island of persist>` in a page whose route is in no section, or `definePageModel({ persist: true })` when the table has no section at all. `persist` does nothing where every navigation is a full load.
- `ui-kit/island-persist`: `persist` only on `<Island of>`, as `persist` or `persist={true}`.
- `ui-kit/no-late-hydration`: also reports `_$HY`.

## Testing

- Browser check: `bun packages/ui-kit/examples/demo/tests/e2e/client-nav.e2e.ts` against `bun run dev` (5400), or `TARGET=preview` against `bun run preview` (5401). Playwright is not a repo dependency: it is imported from `PLAYWRIGHT` (a path to `playwright/index.mjs`) or Bun's global install. It checks hydration parity, persistence (the plan presence socket isn't reopened, the trace survives), head and title, Back / Forward with scroll, 20+ navigations without leaks, both sections, and that JS off stays full loads.
- In e2e clicks, emulate `reducedMotion: "reduce"` (it turns both transitions off), or wait until `document.activeViewTransition` is null.
- Unit: `packages/ui-kit/src/client/hydration-pass.test.ts` (one pass per page; page models start after it) and `hydration-reset.test.ts`.

## Costs

From the spike, on local workerd and `vite dev`. Re-measure before relying on them.

- **JS:** the client navigation runtime is its own chunk, ~4.0 kB gzip, loaded only on pages in a section. The island entry grew ~0.7 kB gzip on every page with islands.
- **Click to interactive, `/` to a plan page** (median of 7, fresh browser, 4x CPU throttle): 270 ms client vs 335 ms full load; after a 400 ms hover, 156 vs 320 ms. Warm navigations in a session: ~100 to 140 ms unthrottled, mostly server render time.
- **Main-thread script for that navigation** (4x throttle): 10.2 ms client vs 13.8 ms full.
- **Workers:** a client navigation is a normal page request (same SSR CPU). Each hover prefetch is a billed request even when not followed.
