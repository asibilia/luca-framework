# UI kit demo

The UI kit's demo app (`packages/ui-kit/examples/demo`, `@luca/ui-kit-demo`, private): a gear planner on the kit, laid out layer-first (`src/{lib,schemas,models,commands,page-models,queries,mutations,views,islands,pages}/`, `src/server/{functions,programs,services}/`, `worker/`). Its tests sit beside the code they test. Server tests run the demo's programs over the kit's fake bindings (`tests/support/fake-app-env.ts`: D1 over in-memory SQLite with the kit's and the demo's migrations, R2, the rate limiters). Checks that need Solid's client build spawn a `*.probe.ts` beside the test under `bun --conditions=browser`. Tests that build the app, run workerd or spawn `tsc` are `tests/*.e2e.test.ts`.

## Planner

The gear planner: drafts over the plan query, autosave and save conflicts, availability from the character query, the Break / Fix control, the help modal, the plan page's head and its segmented tabs, the agent actions, and the planner's server programs over D1 and their read cache policies.

Reached by: `/` (the live demo page) and `/plans/<plan id>`, in `bun run dev` in `packages/ui-kit/examples/demo`.

Tests:

- `packages/ui-kit/examples/demo/src/models/planner.model.test.ts`
- `packages/ui-kit/examples/demo/src/models/planner-availability.model.test.ts`
- `packages/ui-kit/examples/demo/src/models/planner-agent.model.test.ts`
- `packages/ui-kit/examples/demo/src/models/planner-help-modal.model.test.ts`
- `packages/ui-kit/examples/demo/src/models/character-source.model.test.ts`
- `packages/ui-kit/examples/demo/src/models/plan-detail.model.test.ts`
- `packages/ui-kit/examples/demo/src/server/programs/planner.programs.test.ts`
- `packages/ui-kit/examples/demo/src/server/functions/planner.server.test.ts`

## Upgrade explorer

The upgrade explorer on the live demo page: ranking the best upgrade by expected gain (DPS gain times drop chance) in the browser, as the demo's browser task (`src/browser-tasks/live-demo-upgrade-rank.task.lazy.ts`, run with `runTask`), the rank states and the rank line.

Reached by: the upgrade explorer island on `/`.

Tests:

- `packages/ui-kit/examples/demo/src/models/live-demo-upgrade-explorer.model.test.ts`
- `packages/ui-kit/examples/demo/src/browser-tasks/live-demo-upgrade-rank.task.lazy.test.ts`

## Telemetry

The sim telemetry panel: its mode and refetch model, and the telemetry program (typed `SimOverloaded`, input decoding, what an error and a defect send over the wire).

Reached by: the telemetry panel on `/`.

Tests:

- `packages/ui-kit/examples/demo/src/models/telemetry.model.test.ts`
- `packages/ui-kit/examples/demo/src/server/programs/telemetry.programs.test.ts`

## Live feed

The market feed: the clock-derived snapshots and their wire frames, the feed model's channel subscription, the first-paint program and its shared read policy, and the `FeedChannel` Durable Object with its `/live/feed` route and Origin check.

Reached by: the live feed panel on `/` (a WebSocket to `/live/feed`).

Tests:

- `packages/ui-kit/examples/demo/src/lib/live-feed.test.ts`
- `packages/ui-kit/examples/demo/src/models/live-feed.model.test.ts`
- `packages/ui-kit/examples/demo/src/server/programs/live-feed.programs.test.ts`
- `packages/ui-kit/examples/demo/src/server/functions/live-feed.server.test.ts`
- `packages/ui-kit/examples/demo/worker/feed-channel.test.ts`

## Architecture workbench

The stepped architecture page: steps, snippet edits and drafts, `// FEEDBACK:` comments, submitting feedback, and the feedback program writing to R2.

Reached by: `/architecture` (prerendered).

Tests:

- `packages/ui-kit/examples/demo/src/models/architecture.model.test.ts`
- `packages/ui-kit/examples/demo/src/server/programs/architecture.programs.test.ts`

## Account

Demo accounts over the kit's sessions: sign-in creates a demo user, rename, sign-out, the theme as `ChoiceTiles`, linking a pretend device by the code it shows (`FormCodeField`, normalised by the server), a plain display page head with an `Avatar`, a `StatusDot` and a strong `Badge`, underline and chip `Tabs`, a `LinkList`, a phone `TabBar`, two `Image` fallbacks, one `Grid` at two container widths, typed `Unauthorized`, the sign-in rate limit, the cleanup of expired sessions and their demo users (on sign-in and on the kit's cron), the sign-in form model, and the private account reads.

Reached by: `/sign-in` and `/account`.

Tests:

- `packages/ui-kit/examples/demo/src/models/account.model.test.ts`
- `packages/ui-kit/examples/demo/src/server/programs/account.programs.test.ts`
- `packages/ui-kit/examples/demo/src/server/programs/account-device.programs.test.ts`
- `packages/ui-kit/examples/demo/src/server/functions/account.server.test.ts`

## Plan collaboration and presence

Who is on a page or a plan, the plan's notes and members models, the plan's room policy (owner and invited members edit, others read, sign-out ends edit access), the room hooks over D1, and the private collaboration reads.

Reached by: `/plans/<plan id>` (presence badge, live cursors, the notes editor, the members panel).

Tests:

- `packages/ui-kit/examples/demo/src/models/presence.model.test.ts`
- `packages/ui-kit/examples/demo/src/models/plan-notes.model.test.ts`
- `packages/ui-kit/examples/demo/src/models/plan-members.model.test.ts`
- `packages/ui-kit/examples/demo/src/server/room-hooks.test.ts`
- `packages/ui-kit/examples/demo/src/server/functions/plan-collab.server.test.ts`

## Shell and routing

The route table and the shell model: matching and links, the `bar` `NavBar` with its brand link, navigation as Messages, the client-side sign-in guard, client navigation sections and speculation rules from the demo's routes, page models across a swap, keyed nav and step lists, hydration ids of the demo's init-Command models, and each public page's head, the sitemap and robots.txt.

Reached by: every page's navigation bar and links.

Tests:

- `packages/ui-kit/examples/demo/src/models/shell.model.test.ts`
- `packages/ui-kit/examples/demo/src/models/shell-navigation.model.test.ts`
- `packages/ui-kit/examples/demo/src/models/shell-hydration-ids.model.test.ts`
- `packages/ui-kit/examples/demo/src/views/shell-keyed-rows.test.ts`
- `packages/ui-kit/examples/demo/src/site.test.ts`

## Theme switch

The light, dark and auto switch: a mutation that sets or clears the kit's `ui_theme` cookie with `themeCookie`, and a model that returns the `applyTheme` kit Command on `Ok`, so the open page follows at once. The demo's theme file, `src/theme.css` (overrides `--accent`, adds `--app-brand`), imported by `src/document.tsx` after the kit's `/ui`.

Reached by: the theme switch on one of the demo's pages.

Tests:

- `packages/ui-kit/examples/demo/src/server/programs/account-theme.programs.test.ts`
- `packages/ui-kit/examples/demo/src/document.test.ts` (the theme file, its import and `ui-kit check` on the demo)

## Hosting and the Worker

The resource declaration (`src/resources.ts`) as the one source for the local workerd config, Alchemy and the app's bindings; the Alchemy pin and no deploy scripts; no module-level state in server code; and the server app: `/plans/<unknown>` is a 404, `/account` redirects to sign-in, the route guard moves the old `/plan/<id>` to `/plans/<id>` with a 301 (and never sees a no-JS form submit), and how the demo's paths are classified.

Reached by: `bun run dev`, `bun run build` and `bun run preview` in `packages/ui-kit/examples/demo`, and `alchemy.run.ts`.

Tests:

- `packages/ui-kit/examples/demo/src/resources.test.ts`
- `packages/ui-kit/examples/demo/worker/server-app.test.ts`

## End-to-end checks

Slow checks: the closed kit (`tsc` on probe files that must fail), the client bundle after a build, and the built Worker and the kit's dev middleware through the demo. The Playwright client navigation run (`tests/e2e/client-nav.e2e.ts`) is not part of `bun test`: it runs against `bun run dev` (port 5400) or a preview (5401).

Reached by: `bun test packages/ui-kit/examples/demo/tests`.

Tests:

- `packages/ui-kit/examples/demo/tests/closed-kit.e2e.test.ts`
- `packages/ui-kit/examples/demo/tests/closed-kit-app-components.e2e.test.ts`
- `packages/ui-kit/examples/demo/tests/client-bundle.e2e.test.ts`
- `packages/ui-kit/examples/demo/tests/local-d1-file.e2e.test.ts` (`ui-kit preview` with `UI_KIT_D1_FILE_DB`: the built demo's `env.DB` is the given sqlite file)
- `packages/ui-kit/examples/demo/tests/worker-entry.e2e.test.ts` (also: the built `_headers` has a CSP rule, with `script-src 'self'`, for each browser-task worker script the demo builds)
