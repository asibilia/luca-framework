# @alecsibilia/ui-kit

A UI kit for apps on Cloudflare Workers, built on Solid 2 and Effect 4. It gives an app Foldkit's structure (pure models, Messages, Commands) with Solid's fine-grained speed, renders every page as static server HTML with islands, and owns the plumbing around it: the Worker entry, the Vite setup, the build steps, sessions, read caching, rate limits, live rooms and the Alchemy stack, all derived from one resource declaration.

The demo app, [`packages/ui-kit/examples/demo`](examples/demo/README.md), uses most parts (its README lists the rest). The rules and reasons are in the guides:

| Guide | What it covers |
| --- | --- |
| [ui-kit-rules.md](docs/ui-kit-rules.md) | The framework rules and the owner's decisions |
| [ui-kit-architecture.md](docs/ui-kit-architecture.md) | The app architecture the kit imposes: data flow, rendering, page models, navigation, surprises, open questions |
| [ui-kit-server.md](docs/ui-kit-server.md) | The server app's optional parts: the security table, the route guard, sessions, email, one-time codes, uploads, a local D1 file; hosting costs |
| [ui-kit-structure.md](docs/ui-kit-structure.md) | Packages and subpaths, the layer-first app layout, the import matrix, lint checks, `snake_case` |
| [ui-kit-live-rooms.md](docs/ui-kit-live-rooms.md) | Presence, live cursors and collaborative docs on Durable Objects |
| [ui-kit-page-transitions.md](docs/ui-kit-page-transitions.md) | View transitions, speculation rules and client navigation by named section |
| [ui-kit-theme.md](docs/ui-kit-theme.md) | Theme tokens, light and dark ([parts](docs/ui-kit-theme-parts.md), [forms](docs/ui-kit-theme-forms.md)) |
| [ui-kit-testing.md](docs/ui-kit-testing.md) | Testing models, programs, live rooms and views (`renderHtml`, view probes) |
| [ui-kit-publishing.md](docs/ui-kit-publishing.md) | How the kit and its lint plugin publish to npm |

The guides ship at `node_modules/@alecsibilia/ui-kit/docs/`.

## Stack

| Layer | Choice |
| --- | --- |
| Hosting | Cloudflare Workers (Paid), Workers Static Assets |
| Data | D1, R2, Durable Objects, Workers Rate Limiting, Workers Cache, Email Sending |
| Infra as code | Alchemy 2 |
| UI | Solid 2.0.4 (`solid-js`, `@solidjs/web`, `@solidjs/vite-plugin`) |
| Server logic | Effect 4 (server and browser tasks, never in first-load chunks) |
| Tooling | Bun, Vite 8, TypeScript 7, oxlint, oxfmt |

## Install

Published to npm as alphas; until a stable version ships, `latest` is the newest alpha (this repo's apps use `workspace:*`):

```bash
bun add @alecsibilia/ui-kit solid-js@2.0.4 @solidjs/web@2.0.4 effect@4.2.0
bun add -d vite@8.4.1 @solidjs/vite-plugin@3.0.1 wrangler@4.158.0 \
    alchemy@2.0.0-beta.87 @alchemy.run/cloudflare@2.0.0-beta.87 \
    oxlint @alecsibilia/oxlint-plugin-ui-kit @solidjs/compiler@2.0.3 \
    happy-dom@20.0.11
```

A repo with a `bunfig.toml` `minimumReleaseAge` refuses a fresh alpha, so exclude exactly the two kit packages there:

```toml
[install]
minimumReleaseAgeExcludes = ["@alecsibilia/ui-kit", "@alecsibilia/oxlint-plugin-ui-kit"]
```

List both names: Bun ignores a scope wildcard such as `@alecsibilia/*`. Up to a 5-day release age, nothing else needs excluding: the kit pins only third-party versions older than 5 days (its check enforces it).

Peer dependencies are pinned at the versions above where the kit depends on their internals (Solid's for hydration reset); `vite` is `^8.4.1`. Tooling peers are optional when not building or deploying.

Optional peer dependencies for `@alecsibilia/ui-kit/elements/editor` (and live room docs):

```bash
bun add @codemirror/commands@6.11.2 @codemirror/lang-javascript@6.2.5 \
    @codemirror/language@6.13.1 @codemirror/state@6.7.6 @codemirror/view@6.44.2 \
    @lezer/highlight@1.2.5 lib0@0.2.120 y-codemirror.next@0.3.6 \
    y-protocols@1.0.7 yjs@13.6.33
```

The app's `tsconfig.json` sets `"jsx": "preserve"` and `"jsxImportSource": "@alecsibilia/ui-kit/ui"`: raw HTML tags in pages, islands and views are type errors. An **app component** (`src/components/<name>.component.tsx`) switches to `/ui/html` with `/** @jsxImportSource @alecsibilia/ui-kit/ui/html */`: plain HTML/SVG tags, `class` over token variables (`src/theme.css`), no `style` (`ui-kit/html-jsx-only-in-components`).

## Subpaths

No bare import: every import names its layer. Each subpath is one folder, `src/<subpath>/`. Export conditions fail the build on a server-only subpath in a browser bundle, or a browser-only one in the Worker.

| Subpath | Runs in | Holds |
| --- | --- | --- |
| `/logic` | everywhere (no Solid, Effect or DOM) | Model parts: `matchTag`, `Result`, query and mutation registries, kit Commands (`refetch`, `navigate`, `readFile`, `uploadFile`, `writeClipboard`, `focus`, ...), subscriptions as data (`every`, `channel`, `presence`, `roomSaved`, `fileDrop`), `DroppedFile`, `listen`, the route table (`RouteTable`, `lazyPage`, `searchParam`, `hrefFor`), island and page model definitions (`defineIslands`, `definePageModel`), browser tasks (`defineBrowserTasks`, `runTask`, `task`, `TaskUnavailable`), head and SEO data, form state, `rebaseDraft`, agent actions, `applyTheme`, `ThemeChoice`, `themeOfCookieHeader`, `defineResources`, `defineSecurity`, chart geometry (`linearScale`, `bandScale`, `niceTicks`, `linePath`, ...), kit errors' plain shapes |
| `/view` | server and browser (Solid) | `createModel`, `usePageModel`, `<Query>`, `<Island>`, `<Match>`, `<Form>` (`FormField`, `FormTextArea`, `FormCodeField`, `FormChoiceTiles`, `FormSegmentedControl`, `FormSubmit`), `<Head>`, `<AppScope>`, `<PageNavigation>`, `<PageBoundary>`, `createRoutePages`, `For` |
| `/ui`, `/ui/jsx-runtime`, `/ui/styles.css` | server and browser | The closed component set (layout, text, controls, lists, feedback, navigation, `<CursorSurface>`): `Button`, `LinkButton`, `ChoiceTiles`, `Avatar`, `StatusDot`, `TabBar`, `LinkList`, `Image` (`fallback`), `StackItem`... |
| `/ui/html`, `/ui/html/jsx-runtime` | server and browser (types only) | The JSX source for app components in `src/components/`: real HTML and SVG intrinsic elements, no `style` prop |
| `/ui/chart` | server and browser | SVG chart parts (`ChartFrame`, `ChartAxis`, `ChartBars`, `ChartLine`, `ChartRule`; `ChartHandle`, a draggable ARIA slider for islands, in a `ChartFrame` with `interactive`), keyed by `id`, series tokens `--ui-chart-1` to `--ui-chart-12` |
| `/elements/editor` | browser only | CodeMirror 6 and Yjs surfaces (`CodeEditorSurface`, `CollabTextSurface`, `<CollabText doc send>`), lazy islands only (optional peers) |
| `/tasks` | browser only | `defineBrowserTask`, the default export of a `src/browser-tasks/` chunk (Effect allowed) |
| `/client` | browser only | `startIslands`: the hydration pass, lazy island wake, client navigation |
| `/render` | server only | `createPageRenderer` (drops scripts on a page with no island) |
| `/server` | server only (Effect) | `GET`, `createRunner` (`runApp`, `runRead`, `runWithEnv`), `createSessions`, `bindingsOf`, `Bindings`, `Session`, `EdgeCache`, `ResponseCookies`, `themeCookie`, `RequestInfo`, `rateLimit`, `Mailer`, `sharedRead` / `PRIVATE_READ`, `decodeInput` / `NoInput` / `IdInput`, `decodeUpload`, `oneTimeToken` / `oneTimeCode` / `hashSecret` / `secretsEqual`, the guard's `Guard`, `GuardAnswer`, `GuardInput`, `ServerGuard`, kit errors (`ValidationFailed`, `EmailNotSent`...) |
| `/live` | everywhere | `declareLiveRooms`, typed room and doc refs, the wire protocol |
| `/live/server` | Worker and Durable Object | `createLiveRooms` (the Worker route and the room class), hook types, `isAllowedOrigin` |
| `/live/cursors` | browser island | `<LiveCursors room>` |
| `/worker` | Worker | `createWorker`, `defineServerApp`: the request prelude, security headers and CSP, the 404 split, page status probes, the sessions cron |
| `/vite` | Node (Vite) | `uiKit({ resources })`: Solid, the Worker build, the prerender build, dev bindings, the dev Durable Object Worker, dev SEO files |
| `/build` | Bun | The `ui-kit` command |
| `/alchemy` | Node | `uiKitWorker`, `uiKitMigrations`, `uiKitApp`, stage naming (`prod`, `pr-<n>`) |
| `/test` | `bun test` | `story()`, `renderHtml`, `renderHtmlAsync`, `runViewProbe`, `fakeD1` / `fakeR2` / `fakeRateLimit` / `fakeMailer`, `fakeRoom` and friends |
| `/test/view`, `/test/dom-preload` | a view probe (`bun --conditions=browser`) | `renderView`, and the preload (compiles Solid's browser output, installs `happy-dom`) |

Also exported: `/server/form-actions-setup` (the Vite plugin installs it) and `/migrations/*` (the `sessions` table).

## A minimal app

A layer-first app ([ui-kit-structure.md](docs/ui-kit-structure.md)); the demo has a full version of each file.

**1. Resources, declared once** (`src/resources.ts`): Alchemy, local workerd and the typed bindings.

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

Islands that share state use a page model (`definePageModel` in `src/page-models/`, read by `usePageModel`).

**6. The shell and entries.** `src/app.tsx` (`<AppScope>` + `createRoutePages(routes)`), `src/document.tsx` (the HTML document, `<PageNavigation routes>` in the head; the only importer of `src/theme.css`, after `/ui`), `src/entry-client.tsx` (`startIslands({ table: islands, site: siteSettings })`) and `src/entry-server.tsx` (`createPageRenderer({ manifest, Document, App })`). Copy the demo's.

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

**Security table (optional)** (`src/security.ts`): `defineSecurity({ cspHosts, wasm, blobWorkers, prerenderedInlineStyles })` from `/logic`, passed to `defineServerApp({ security })` and read by `ui-kit prerender`. `cspHosts` adds exact `https://` origins per list (`script`, `connect`, `img`, `style`, `font`, `frame`); the flags opt in (default `false`; SSR stays strict). In full: [ui-kit-server.md](docs/ui-kit-server.md#security-table).

**8. Vite and Alchemy.**

```ts
// vite.config.ts
export default defineConfig({ plugins: [uiKit({ resources })] })

// alchemy.run.ts, deployed by the deploy workflow only (`bunx alchemy deploy --stage prod`, under Node)
export default Alchemy.Stack('my-app', { providers, state }, Effect.gen(function* () {
    const { worker } = yield* uiKitWorker({ resources, appDir: import.meta.dirname,
        domain: { name: 'example.com', aliases: ['www.example.com'], redirects: ['old.example.com'] } })
    return { url: worker.url }
}))
```

Set `domain` on `prod` only (`workers.dev` is off there). `uiKitWorker` also takes `use` (the app's own D1/R2; a sessions database there needs `migrations: uiKitMigrations({ appDir, resources })`) and `env`, and returns the Worker and every resource it made. `uiKitApp({ resources, appDir })` is for PR previews only.

Another Worker's D1 is a `prod`-only lookup the kit never migrates; other stages get a stage D1:

```ts
d1: { DB: { migrations: '../api/migrations' } }, sessions: { database: 'DB', schema: 'app' }, // resources
use: prod ? { DB: Cloudflare.D1.Database.lookup({ name: 'shared' }) } : {}, // uiKitWorker
```

With `schema: 'app'` the app owns `sessions` and the kit applies no migration. A column check fails until the app's migrations have every column of `@alecsibilia/ui-kit/migrations/0001-sessions.sql` (test your copy against it), new kit ones too.

**9. Scripts** (`package.json`):

```json
{
    "dev": "vite",
    "build": "vite build && ui-kit prerender && ui-kit seo-files",
    "preview": "ui-kit preview",
    "check": "ui-kit check"
}
```

- `vite dev` serves the app with local D1, R2, rate limits and Durable Objects (migrated on first use); `.ui-kit/` stays out of git.
- `ui-kit prerender` renders `render: "prerender"` pages into `dist/client` and writes `_headers` (CSP hashes and the `src/security.ts` options, immutable assets); `ui-kit seo-files` writes `sitemap.xml` and `robots.txt` from the route table and `src/sitemap-sources.ts`.
- `ui-kit preview [--port N] [--media-origin O]` runs the built Worker on workerd; `--media-origin` serves [local pictures](docs/ui-kit-server.md#local-pictures-on-a-preview).
- `UI_KIT_D1_FILE_<binding>` (`UI_KIT_D1_FILE_DB`), only for `vite dev` and `ui-kit preview`: a sqlite file's absolute path (Durable Objects too; never in a deploy). No migrations run; the sessions D1 needs a `sessions` table. Its owner sets `PRAGMA journal_mode = WAL`.
- `ui-kit measure-cpu [path] [count]` (warm, against `preview`) or `--cold [runs] [path]` measures CPU per request; `ui-kit check` runs the whole-graph checks.
- `ui-kit feature <name>` lists a feature's files across the layers; `--add` scaffolds one and wires it in; `--remove` is a dry run of deleting it, `--remove --yes` does it ([ui-kit-structure.md](docs/ui-kit-structure.md)).

## Files the player brings

A player's file is read in the browser and never uploaded, unless the app sends it with `uploadFile`. Models hold only a plain `DroppedFile { ref, name, size }`, never a `File`.

- `openFilePicker({ accept, toMessage })` opens the browser's file picker at once, inside the click that sent the Message.
- `fileDrop({ accept, toMessage })` is a subscription: a file dropped anywhere on the page whose name matches `accept` (`.json`, or a MIME type) becomes a Message; any other file delivers nothing. The page keeps one window listener for all of them.
- `readFile({ file, as: 'text', maxBytes, toMessage })` reads the file and sends `Ok` with its text, or `Err` `FileTooLarge` when it's larger than `maxBytes`.
- `uploadFile({ file, mutation, accept: ['.dsv', '.sav'], maxBytes: 1048576, toMessage })` checks the suffix (any case) and size (ceiling 10,485,760), then calls the server function with the `File`. `toMessage` gets its `Result`, `FileTypeRefused` (`file "notes.txt" is not one of: .dsv, .sav.`), `FileTooLarge` (`file "big.dsv" is 2097152 bytes; the limit is 1048576.`), `FileNotFound` or `Unexpected`. The server checks again: `decodeUpload({ accept, maxBytes })(raw)` gives `{ name, size, bytes }`. Any other server-function body over 1 MiB is a 413.

A file dropped before the page is ready opens in the browser: an accepted limit. Uploads need JS: uploadFile is a Command, so with JS off a page can't upload a file. This is an accepted limit.

## The UI kit advocate

The package ships the **UI kit advocate** (`agents/ui-kit-advocate.md`), a Claude Code subagent that reviews plans against the installed README and `docs/ui-kit-*.md` guides:

```bash
bunx ui-kit advocate install          # copies to .claude/agents/ui-kit-advocate.md
bunx ui-kit advocate install --force  # overwrites after a kit upgrade
```

Run it via the `ui-kit-advocate` subagent or `/luca-spec-check`.

## Testing

Models with `story()`, programs with `fakeD1` / `fakeR2` / `fakeRateLimit`, live rooms with `fakeRoom`, all from `/test`. Bun needs the preload `@alecsibilia/ui-kit/test/solid-preload` to import kit views. Views: `renderHtml` (server markup) and a view probe calling `renderView` from `@alecsibilia/ui-kit/test/view`, run by `runViewProbe` under `@alecsibilia/ui-kit/test/dom-preload` (needs `happy-dom`). Details: [ui-kit-testing.md](docs/ui-kit-testing.md).

## Lint

Apps extend the plugin's preset, which scopes each rule by layer folder: see [`@alecsibilia/oxlint-plugin-ui-kit`](../oxlint-plugin-ui-kit/README.md). Whole-graph rules run in `ui-kit check`. The kit's own structure is checked by `scripts/check-structure.ts` (in `bun run lint`), its package by `scripts/check-pack.ts`.

## Develop

From the repo root: `bun test packages/ui-kit`, `bunx --bun tsc --noEmit -p packages/ui-kit`, `bun run lint`. `bun run build` in this folder builds `dist/`; packing (`prepack`) points `exports` at it.
