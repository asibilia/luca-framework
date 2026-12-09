# @luca/ui-kit-demo

The demo app for [`@alecsibilia/ui-kit`](../../README.md): a gear planner on Cloudflare Workers that exists only to prove the kit. It uses most of the kit, `/ui/chart`, a browser task (`runTask`), and `src/security.ts` (`prerenderedInlineStyles: true`) among them. It doesn't use the newer form, file, popover, tooltip and drag parts, the file, clipboard and focus Commands, the `task` and `fileDrop` subscriptions or app components yet; the kit's own tests (`renderHtml`, view probes) cover those. Private; never published. Not deployed yet.

## What each page proves

| Page | What it shows |
| --- | --- |
| `/` (live demo) | A whole SSR page of static HTML with many islands hydrated in one pass. The character badge, control and overview islands share one page model; the planner and trace islands share another (the planner autosaves a draft to D1 through a mutation, and a save that loses a race rebases the user's edits onto the newer version). Telemetry is a shared, edge-cached read; the live feed is a Durable Object channel; the DPS chart (`interaction`) and upgrade explorer (`visible`) are lazy, client-only islands over server fallbacks. The upgrade explorer's fallback draws its DPS gain chart (`/ui/chart`) at zero JS from the saved candidates, and the island draws the same chart from its filter once it wakes; it also ranks the candidates with a browser task (`runTask`). Page presence (`presence: true`) and the plan's presence badge. In the `"app"` client-navigation section. |
| `/plans/:planId?tab=gear\|stats` | Typed path and search params; a page status probe (an unknown plan renders with status 404); a head refined from data (`<Head>`). The Stats tab draws the saved loadout's DPS by slot as a `/ui/chart` bar chart inside the plan's `<Query ok>`: server HTML, no island JS. The plan's live room: presence, live cursors over `<CursorSurface>`, collaborative notes (Yjs, saved to D1 by the room, read back through `<Query>`), and members with an invite that changes access (`changesAccess`). In the `"app"` section with `/`: the presence badge, the planner draft and the trace survive the swap. |
| `/architecture` | A prerendered page (hash CSP in `_headers`, `speculate: "prerender"`) with one workbench island, a nested lazy CodeMirror island, and a feedback mutation that writes to R2. Always a full load. |
| `/sign-in`, `/account` | Kit sessions (the demo owns its `users` table and passes `lookupUser` / `onEnded`), `auth: "required"` redirects before render, forms that work with JS off (POST, 303, flash) and with JS, a rate-limited sign-in (`RateLimited`). Both in the `"account"` section: signing in swaps to the account page in place. |
| any other path | The route table's `NotFound`: 404, `noindex`, no JS. |

## Run it

From this folder:

| Command | What it does |
| --- | --- |
| `bun run dev` | `vite dev` on `127.0.0.1:5400`, with local D1, R2, the rate limits and the Durable Objects (the feed channel and live rooms, in a dev side Worker on 5450) from `src/resources.ts`. D1 is migrated on first use. |
| `bun run build` | `vite build && ui-kit prerender && ui-kit seo-files`: the Worker, the client, the prerendered `/architecture`, `_headers`, `sitemap.xml`, `robots.txt`. |
| `bun run preview` | `ui-kit preview --port 5401`: the built Worker on local workerd with every binding. Build first. |
| `bun run measure:cpu` | `ui-kit measure-cpu`: CPU per request against a running preview (`--cold` for first requests). |
| `bun run check` | `ui-kit check`: the whole-graph import and migration checks. |
| `bun run feedback:pull` | Copies the latest submitted feedback out of the local R2. |

Local state lives in `.wrangler/state`; the generated local config and assembled migrations in `.ui-kit/`. Both are gitignored. Under `vite dev`, rate limits key every request as `local` (there is no `CF-Connecting-IP`).

Deploy is `alchemy.run.ts` (`uiKitApp`, PR previews only), run by a deploy workflow only, never from `package.json`.

## Layout

Layer-first, as every app on the kit: [packages/ui-kit/docs/ui-kit-structure.md](../../docs/ui-kit-structure.md).

```
alchemy.run.ts  vite.config.ts  tsconfig.json  .oxlintrc.json
migrations/     the demo's tables (the kit adds its sessions migration)
worker/         index.ts (createWorker), server-app.ts (defineServerApp), objects.ts,
                live.ts (the feed and live room routes), feed-channel.ts (the feed's Durable Object)
src/            routes.ts islands.ts live-rooms.ts resources.ts security.ts site.ts sitemap-sources.ts
                app.tsx document.tsx entry-client.tsx entry-server.tsx
                lib/ schemas/ models/ commands/ page-models/ queries/ mutations/ views/ islands/ pages/
                server/{functions,programs,services}/  server/{layer,room-hooks,bindings}.ts
tests/          build and browser checks
```

Features (the base names every file starts with) are listed in `.oxlintrc.json` (`settings["ui-kit"].features`). `ui-kit feature planner` lists one feature's files.

## Tests

- **Next to the code** (`bun test packages/ui-kit/examples/demo` from the repo root): model stories (`src/models/*.model.test.ts`), programs with fake bindings (`src/server/programs/*.programs.test.ts`), the read cache policies, the room hooks, the resource declaration (its page room keys match the routes with `presence: true`), the feed channel and the server app.
- **Build checks** (`*.e2e.test.ts`, the repo's `slow_test`): `tests/client-bundle.e2e.test.ts` (no Effect in client chunks but browser task chunks, no `node:*` in client chunks; no island code, `?raw` sources, agent surface or `/ui/chart` parts in the client entry), `tests/closed-kit.e2e.test.ts` (raw tags and raw server functions are type errors; no direct Solid imports), `tests/worker-entry.e2e.test.ts` (the built Worker's and dev server's not-found answers, `Server-Timing` stripped, the feed's Origin check).
- **Browser check** (Playwright, not part of `bun test`): `bun packages/ui-kit/examples/demo/tests/e2e/client-nav.e2e.ts` against `bun run dev`, or with `TARGET=preview` against `bun run preview`. It checks client navigation: hydration parity after a swap, persistence, head, Back / Forward, both sections, and JS-off full loads. See [packages/ui-kit/docs/ui-kit-page-transitions.md](../../docs/ui-kit-page-transitions.md).
