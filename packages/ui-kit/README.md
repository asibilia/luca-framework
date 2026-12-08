# @alecsibilia/ui-kit

A UI kit for apps on Cloudflare Workers, built on Solid 2 and Effect 4. It gives an app Foldkit's structure (pure models, Messages, Commands) with Solid's fine-grained speed, renders every page as static server HTML with islands, and owns the plumbing around it: the Worker entry, the Vite setup, the build steps, sessions, read caching, rate limits, live rooms and the Alchemy stack, all derived from one resource declaration.

The demo app, [`packages/ui-kit-demo`](../ui-kit-demo/README.md), uses most parts (its README lists the rest). The rules and their reasons are in the guides:

| Guide | What it covers |
| --- | --- |
| [ui-kit-rules.md](docs/ui-kit-rules.md) | The framework rules and the owner's decisions |
| [ui-kit-architecture.md](docs/ui-kit-architecture.md) | The app architecture the kit imposes: data flow, rendering, page models, navigation, hosting costs, surprises, open questions |
| [ui-kit-structure.md](docs/ui-kit-structure.md) | Packages and subpaths, the layer-first app layout, the import matrix, lint checks, `snake_case` |
| [ui-kit-live-rooms.md](docs/ui-kit-live-rooms.md) | Presence, live cursors and collaborative docs on Durable Objects |
| [ui-kit-page-transitions.md](docs/ui-kit-page-transitions.md) | View transitions, speculation rules and client navigation by named section |
| [ui-kit-testing.md](docs/ui-kit-testing.md) | Testing models, programs, live rooms and views (`renderHtml`, view probes) |
| [ui-kit-publishing.md](docs/ui-kit-publishing.md) | How the kit and its lint plugin publish to npm (maintainers) |

The guides ship in the package, so an app reads its installed copy at `node_modules/@alecsibilia/ui-kit/docs/`.

## Stack

| Layer | Choice |
| --- | --- |
| Hosting | Cloudflare Workers (Paid), Workers Static Assets |
| Data | D1, R2, Durable Objects, Workers Rate Limiting, Workers Cache |
| Infra as code | Alchemy 2 |
| UI | Solid 2.0.4 (`solid-js`, `@solidjs/web`, `@solidjs/vite-plugin`) |
| Server logic | Effect 4 (server and browser tasks, never in first-load chunks) |
| Tooling | Bun, Vite 8, TypeScript 7, oxlint, oxfmt |

## Install

Published to npm as alphas. Until a stable version ships, `latest` is the newest alpha (inside this repo, apps use `workspace:*`; how it's released: [docs/ui-kit-publishing.md](docs/ui-kit-publishing.md)):

```bash
bun add @alecsibilia/ui-kit solid-js@2.0.4 @solidjs/web@2.0.4 effect@4.2.0
bun add -d vite@8.4.1 @solidjs/vite-plugin@3.0.1 wrangler@4.158.0 \
    alchemy@2.0.0-beta.87 @alchemy.run/cloudflare@2.0.0-beta.87 \
    oxlint @alecsibilia/oxlint-plugin-ui-kit @solidjs/compiler@2.0.3 \
    happy-dom@20.0.0
```

A repo with a `bunfig.toml` `minimumReleaseAge` refuses a fresh alpha. Exclude exactly the two kit packages in its `bunfig.toml`:

```toml
[install]
minimumReleaseAgeExcludes = ["@alecsibilia/ui-kit", "@alecsibilia/oxlint-plugin-ui-kit"]
```

List both names: Bun ignores a scope wildcard such as `@alecsibilia/*`. Up to a 5-day release age, nothing else needs excluding: the kit pins only third-party versions older than 5 days (its check enforces it).

Peer dependencies are pinned exactly where the kit depends on their internals: `solid-js` and `@solidjs/web` 2.0.4 (client navigation's hydration reset depends on them), `effect` 4.2.0, `@solidjs/vite-plugin` 3.0.1, Alchemy 2.0.0-beta.87 and `wrangler` 4.158.0. `vite` is `^8.4.1`. The tooling peers are optional for code that doesn't build or deploy. Yjs and CodeMirror are kit dependencies, reachable only through browser-only subpaths.

The app's `tsconfig.json` sets `"jsx": "preserve"` and `"jsxImportSource": "@alecsibilia/ui-kit/ui"`: pages, islands and views are on the kit's closed set, so a raw HTML tag there is a type error. An **app component**, an app's own styled view part in `src/components/<name>.component.tsx`, switches to the `/ui/html` JSX source with the per-file pragma `/** @jsxImportSource @alecsibilia/ui-kit/ui/html */`: plain HTML and SVG tags with real element types, app stylesheet classes (`class`) over token variables, and no `style` attribute. Lint (`ui-kit/html-jsx-only-in-components`) keeps that source in `src/components/`.

## Subpaths

No bare import: every import names its layer. Each subpath is one folder, `src/<subpath>/`. Export conditions fail the build on a server-only subpath in a browser bundle, or a browser-only one in the Worker.

| Subpath | Runs in | Holds |
| --- | --- | --- |
| `/logic` | everywhere (no Solid, Effect or DOM) | Model parts: `matchTag`, `Result`, query and mutation registries, kit Commands (`refetch`, `navigate`, `readFile`, `openFilePicker`, ...), subscriptions as data (`every`, `channel`, `presence`, `roomSaved`, `fileDrop`), `DroppedFile`, `listen`, the route table (`RouteTable`, `lazyPage`, `searchParam`, `hrefFor`), island and page model definitions (`defineIslands`, `definePageModel`), browser tasks (`defineBrowserTasks`, `runTask`, `task`, `TaskUnavailable`), head and SEO data, form state, `rebaseDraft`, agent actions, `defineResources`, chart geometry (`linearScale`, `bandScale`, `niceTicks`, `stackMarks`, `linePath`, `polarPoint`, `polygonPath`), kit errors' plain shapes |
| `/view` | server and browser (Solid) | `createModel`, `usePageModel`, `<Query>`, `<Island>`, `<Match>`, `<Form>`, `<Head>`, `<AppScope>`, `<PageNavigation>`, `<PageBoundary>`, `createRoutePages`, `For` |
| `/ui`, `/ui/jsx-runtime`, `/ui/styles.css` | server and browser | The closed component set (layout, text, controls, lists, feedback, navigation, `<CursorSurface>`), its JSX runtime and styles |
| `/ui/html`, `/ui/html/jsx-runtime` | server and browser (types only) | The JSX source for app components in `src/components/`: real HTML and SVG intrinsic elements, no `style` prop |
| `/ui/chart` | server and browser | SVG chart parts (`ChartFrame`, `ChartAxis`, `ChartBars`, `ChartLine`, `ChartRule`; `ChartHandle`, a draggable ARIA slider for islands, in a `ChartFrame` with `interactive`), keyed by `id`, series tokens `--ui-chart-1` to `--ui-chart-12` |
| `/ui/code-editor`, `/ui/collab-text` | browser only | CodeMirror surfaces (lazy islands only) |
| `/tasks` | browser only | `defineBrowserTask`, the default export of a `src/browser-tasks/` chunk (Effect allowed) |
| `/client` | browser only | `startIslands`: the hydration pass, lazy island wake, client navigation |
| `/render` | server only | `createPageRenderer` (strips every script from a page with no island) |
| `/server` | server only (Effect) | `GET`, `createRunner` (`runApp`, `runRead`, `runWithEnv`), `createSessions`, `bindingsOf`, `Bindings`, `Session`, `EdgeCache`, `ResponseCookies`, `RequestInfo`, `rateLimit`, `sharedRead` / `PRIVATE_READ`, `decodeInput` / `NoInput` / `IdInput`, the errors `ValidationFailed` / `Unauthorized` / `RateLimited` |
| `/live` | everywhere | `declareLiveRooms`, typed room and doc refs, the wire protocol |
| `/live/server` | Worker and Durable Object | `createLiveRooms` (the Worker route and the room class), hook types, `isAllowedOrigin` |
| `/live/cursors` | browser island | `<LiveCursors room>` |
| `/live/collab` | browser only | `<CollabText doc send>` (Yjs) |
| `/worker` | Worker | `createWorker`, `defineServerApp`: the request prelude, security headers and CSP, the 404 split, page status probes, the sessions cron |
| `/vite` | Node (Vite) | `uiKit({ resources })`: Solid, the Worker build, the prerender build, dev bindings, the dev Durable Object Worker, dev SEO files |
| `/build` | Bun | The `ui-kit` command |
| `/alchemy` | Node | `uiKitWorker`, `uiKitMigrations`, `uiKitApp`, stage naming (`prod`, `pr-<n>`) |
| `/test` | `bun test` | `story()`, `renderHtml`, `runViewProbe`, `fakeD1` / `fakeR2` / `fakeRateLimit`, `fakeRoom` and friends |
| `/test/view`, `/test/dom-preload` | a view probe (`bun --conditions=browser`) | `renderView`, and the preload that compiles Solid's browser output and installs `happy-dom` |

Also exported: `/server/form-actions-setup` (installed by the Vite plugin) and `/migrations/*` (the kit's `sessions` table).

## A minimal app

A layer-first app (see [ui-kit-structure.md](docs/ui-kit-structure.md)). The demo has a full version of each file.

**1. Resources, declared once** (`src/resources.ts`). Alchemy, local workerd and the typed bindings come from this.

```ts
export const resources = defineResources({
    name: 'my-app',
    compatibility: { date: '2026-11-01', flags: ['nodejs_compat'] },
    d1: { DB: { migrations: 'migrations' } },
    sessions: { database: 'DB' }, // the kit's sessions table and its cleanup cron
    readCache: true, // Workers Cache in front of the Worker
})
```

**2. Routes** (`src/routes.ts`): path, render mode, head, a lazy page.

```ts
export const routes = {
    Home: {
        path: '/',
        render: 'ssr',
        head: { title: 'Notes', description: 'Your notes.' },
        page: lazyPage(() => import('./pages/home-page.tsx')),
    },
    NotFound: { path: null, render: 'ssr', head: { title: 'Not found', description: '...', robots: 'noindex' }, page: lazyPage(() => import('./pages/not-found-page.tsx')) },
} as const satisfies RouteTable
```

**3. Server: a schema, a service, a program, a function.**

```ts
// src/schemas/notes.schema.ts: wire keys are snake_case
export const NoteSchema = Schema.Struct({ note_id: Schema.String, text: Schema.String, saved_at: Schema.Number })

// src/server/layer.ts
export const AppLayer = Layer.mergeAll(NotesRepo.layer) // Context.Service classes, built once
export const { runApp, runRead, runWithEnv, callServicesLayer } = createRunner({ resources, layer: AppLayer })

// src/server/programs/notes.programs.ts: decode the raw input first
export const getNoteProgram = (raw: unknown) =>
    Effect.gen(function* () {
        const id = yield* decodeInput({ schema: IdInput, what: 'note id' })(raw)
        return yield* (yield* NotesRepo).get(id)
    })

// src/server/functions/notes.server.ts: every export is a public endpoint
export const loadNote = GET(async (id: string) => {
    'use server'
    return runRead({ policy: PRIVATE_READ, program: getNoteProgram(id) })
})
export async function saveNote(input: SaveNoteInput) {
    'use server'
    return runApp(saveNoteProgram(input))
}
```

**4. Registries**: the only importers of server functions.

```ts
export const notesQueries = createQueryRegistry({ id: 'notes', queries: { note: loadNote } })
export const notesMutations = createMutationRegistry({ id: 'notes', mutations: {
    save: { run: saveNote, invalidates: [notesQueries.note] },
} })
```

**5. A model, a view, an island.**

```ts
// src/models/notes.model.ts: pure; tested with story()
export const initNotes = { draft: Draft.None, saveState: SaveState.Idle }
export function updateNotes(model, msg) {
    return matchTag(msg, {
        Edited: ({ text }) => [{ ...model, draft: Draft.editing(text) }, [{ _tag: 'Save', text }]],
        Saved: ({ result }) => [{ ...model, saveState: savedStateOf(result) }, []],
    })
}

// src/commands/notes.commands.ts
export const notesCommands: CommandHandlers<NotesCommand, NotesMsg> = {
    Save: (cmd, ctx) => ctx.mutate({ mutation: notesMutations.save, input: { text: cmd.text }, toMessage: (result) => ({ _tag: 'Saved', result }) }),
}

// src/islands/notes-island.tsx: reads state, sends Messages, decides nothing
export default function NotesIsland(props: { readonly noteId: string }) {
    const [model, send] = createModel({ init: initNotes, update: updateNotes, commands: notesCommands })
    return (
        <Query query={notesQueries.note} input={props.noteId} pending={<Spinner label="Loading..." />}
            ok={(note) => <NoteEditor text={shownText(model(), note)} send={send} />} />
    )
}

// src/islands.ts
export const islands = defineIslands({
    notes: { wake: 'load', load: () => import('./islands/notes-island.tsx') },
})

// src/pages/home-page.tsx: static server HTML around the island
export default function HomePage() {
    return <Stack gap="lg"><Header title="Notes" /><Island of={islands.notes} props={{ noteId: 'first' }} /></Stack>
}
```

Islands that share state use a page model: `definePageModel({ name, init: ({ url }) => ..., update, commands })` in `src/page-models/`, read with `usePageModel(def)` in each island.

**6. The shell and entries.** `src/app.tsx` (`<AppScope>` + `createRoutePages(routes)`), `src/document.tsx` (the HTML document, `<PageNavigation routes>` in the head), `src/entry-client.tsx` (`startIslands({ table: islands, site: siteSettings })`) and `src/entry-server.tsx` (`createPageRenderer({ manifest, Document, App })`). Copy the demo's: they are a few lines each.

**7. The Worker** (`worker/server-app.ts`, `worker/index.ts`).

```ts
export const serverApp = defineServerApp({
    routes,
    resources,
    runner: { runApp, runRead, runWithEnv, callServicesLayer },
    sessions, // createSessions({ resources, lookupUser, onEnded }): the app owns users
})

import { handleRequest } from 'virtual:solid-ssr-handler'
export default createWorker({ app: serverApp, render: handleRequest })
```

An app with Durable Objects also exports their classes from `worker/objects.ts` (re-exported by `worker/index.ts`) and routes their sockets with `live` (`worker/live.ts`; see [ui-kit-live-rooms.md](docs/ui-kit-live-rooms.md)).

**Security table (optional)** (`src/security.ts`): the app's Content Security Policy options, declared once with `defineSecurity` from `/logic`. Pass it as `defineServerApp({ security })` (`ui-kit check` fails if no `worker/` file imports it); `ui-kit prerender` imports the same file, so SSR and prerendered pages send one policy. Without the file, both use the kit defaults.

```ts
export const security = defineSecurity({
    cspHosts: { img: ['https://images.example.com'] },
    wasm: false,
    blobWorkers: false,
})
```

- `cspHosts` has six optional lists: `script`, `connect`, `img`, `style`, `font` and `frame` (`frame-src`; `frame-ancestors 'none'` stays). Each list is added to the kit defaults: `'self'` everywhere, Cloudflare Web Analytics in `script` and `connect`, and `data:` in `img` and `font`.
- Each entry is an exact `https://` origin (`connect` also takes `wss://`). A wildcard, a bare scheme or a path fails `defineSecurity`. A new host needs the owner's approval.
- `wasm: true` adds `'wasm-unsafe-eval'` to `script-src`; `blobWorkers: true` adds `blob:` to `worker-src`. Both default to `false`; every policy has `worker-src 'self'`.

**8. Vite and Alchemy.**

```ts
// vite.config.ts
export default defineConfig({ plugins: [uiKit({ resources })] })

// alchemy.run.ts, deployed by the deploy workflow only (`bunx alchemy deploy --stage prod`, under Node)
export default Alchemy.Stack('my-app', { providers, state }, Effect.gen(function* () {
    const { worker } = yield* uiKitWorker({ resources, appDir: import.meta.dirname, domain })
    return { url: worker.url }
}))
```

`workers.dev` is on for `pr-<n>` previews and off on `prod`, so `prod` needs a `domain` (or `workersDev: true`); set it on `prod` only. `uiKitWorker` also takes `use` (the app's own D1/R2; a sessions database there needs `migrations: uiKitMigrations({ appDir, resources })`) and `env`, and returns the Worker and every resource it made. `uiKitApp({ resources, appDir })` is that stack without `domain`: PR previews only.

**9. Scripts** (`package.json`):

```json
{
    "dev": "vite",
    "build": "vite build && ui-kit prerender && ui-kit seo-files",
    "preview": "ui-kit preview",
    "check": "ui-kit check"
}
```

- `vite dev` serves the app with local D1, R2, rate limits and Durable Objects (migrated on first use); keep its `.ui-kit/` out of git.
- `ui-kit prerender` renders `render: "prerender"` pages into `dist/client` and writes `_headers` (CSP hashes and the `src/security.ts` options, immutable assets); `ui-kit seo-files` writes `sitemap.xml` and `robots.txt` from the route table and `src/sitemap-sources.ts`.
- `ui-kit preview [--port N]` runs the built Worker on local workerd.
- `ui-kit measure-cpu [path] [count]` (warm, against `preview`) or `--cold [runs] [path]` measures CPU per request; `ui-kit check` runs the whole-graph checks; `ui-kit feature <name>` lists a feature's files across the layers.
- `ui-kit feature <name> --add` scaffolds a new feature: `models/<name>.model.ts` (Model, Messages, Commands, `init`, a pure `update`, a selector) and its `story()` test, `views/<name>-panel.tsx` with a `renderHtml` test and a view probe run by `runViewProbe` (needs `happy-dom`), `islands/<name>-island.tsx` and `pages/<name>-page.tsx`. It wires them in: an island entry in `src/islands.ts`, a `noindex` route at `/<name>` in `src/routes.ts` (before `NotFound`), and the name in `.oxlintrc.json`'s `settings["ui-kit"].features`. The name must be kebab-case; it never overwrites a file or a table key, and prints any registry change it could not make.
- `ui-kit feature <name> --remove` is a dry run: it shows the files it would delete (not those of a longer feature such as `<name>-detail`), the island and route entries and feature-list change it would make, and every file that would still import a removed file. `--remove --yes` does it; you fix those importers.

## Files the player brings

A player's file is read in the browser and never uploaded. Models hold only a plain `DroppedFile { ref, name, size }`, never a `File`.

- `openFilePicker({ accept, toMessage })` opens the browser's file picker at once, inside the click that sent the Message (no `import()` wait first).
- `fileDrop({ accept, toMessage })` is a subscription: a file dropped anywhere on the page whose name matches `accept` (`.json`, or a MIME type) becomes a Message; any other file delivers nothing. The page keeps one window listener however many models subscribe, and removes it when the last one stops.
- `readFile({ file, as: 'text', maxBytes, toMessage })` reads the file and sends `Ok` with its text, or `Err` `FileTooLarge` when it's larger than `maxBytes`.

A file dropped before the page is ready (before hydration) opens in the browser, as on any page with no drop listener: an accepted limit.

## The UI kit advocate

The package ships a Claude Code subagent, the **UI kit advocate** (`agents/ui-kit-advocate.md`). It reviews a plan (a spec, its tickets, or a wayfinder decision ticket) against the kit, never code. It reports blockers first, then questions, each saying what to do instead. Each run it reads this README and the `docs/ui-kit-*.md` guides from `node_modules/@alecsibilia/ui-kit/`, so it matches the installed kit.

```bash
bunx ui-kit advocate install          # copies it to .claude/agents/ui-kit-advocate.md
bunx ui-kit advocate install --force  # replaces a copy that differs (after a kit upgrade)
```

Claude Code loads it in new sessions: ask it to "run the ui-kit-advocate subagent on issue #123", or run `/luca-spec-check`.

## Testing

Models with `story()`, programs with `fakeD1` / `fakeR2` / `fakeRateLimit`, live rooms with `fakeRoom`, all from `/test`. Bun needs the preload `@alecsibilia/ui-kit/test/solid-preload` to import kit views. Views: `renderHtml` (server markup, plain `bun test`) and a `<name>.view.probe.tsx` that calls `renderView` from `@alecsibilia/ui-kit/test/view`, run by `runViewProbe` under `@alecsibilia/ui-kit/test/dom-preload` (needs `happy-dom`). Tests find elements by role and accessible name only. Details: [ui-kit-testing.md](docs/ui-kit-testing.md).

## Lint

Apps extend the plugin's preset, which scopes each rule by layer folder: see [`@alecsibilia/oxlint-plugin-ui-kit`](../oxlint-plugin-ui-kit/README.md). Rules that need the whole import graph run in `ui-kit check`. The kit's own structure is checked by `scripts/check-structure.ts` (in `bun run lint`) and its package contents by `scripts/check-pack.ts`.

## Develop

From the repo root: `bun test packages/ui-kit`, `bunx --bun tsc --noEmit -p packages/ui-kit`, `bun run lint`. `bun run build` in this folder builds `dist/`; packing (`prepack`) points `exports` at it.
