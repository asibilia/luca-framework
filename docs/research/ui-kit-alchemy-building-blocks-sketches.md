# Alchemy v2 building blocks: sketches

Part of [Alchemy v2 building blocks a kit app's stack needs](./ui-kit-alchemy-building-blocks.md) (ticket #842). Versions, the source path prefixes (`alchemy:`, `cloudflare:`, `sql:`) and the sources list are on that page.


The sketches share this prelude:

```ts
import * as Cloudflare from '@alchemy.run/cloudflare'
import * as Alchemy from 'alchemy'
import { Stage } from 'alchemy'
import * as Config from 'effect/Config'
import * as Effect from 'effect/Effect'

const PROD = 'prod'
const named = (base: string, stage: string) =>
    stage === PROD ? base : `${base}-${stage}`
```

## 1. One stack, several Workers (kit app Worker + plain Worker)

A stack's body is one `Effect.gen`; each `yield* Cloudflare.Worker(...)`
is one Worker resource, keyed by its logical id (first argument)
(`cloudflare: Workers/Worker.ts`, `WorkerProps`). The kit's app is built
by the kit's own Vite build, so it is a plain `Worker` with `main` (the
server bundle) and `assets` (the client folder), exactly as `uiKitApp`
does today. `assets` takes a folder path (or an `AssetsProps` object); its
contents are hashed so an unchanged tree is a no-op. Requests matching a
file are served without invoking the Worker unless `runWorkerFirst` is
set (`WorkerProps.assets` doc comment). A Worker with `assets` and no
`main` deploys assets-only.

```ts
export default Alchemy.Stack(
    'armory',
    { providers: Cloudflare.providers(), state: Cloudflare.state() },
    Effect.gen(function* () {
        const stage = yield* Stage
        const api = yield* Cloudflare.Worker('ShowcaseApi', {
            name: named('armory-api', stage),
            main: './api/worker.ts',
            env: { /* see sections 4–8 */ },
        })
        const app = yield* Cloudflare.Worker('App', {
            name: named('armory-planner', stage),
            main: './dist/server/server.js', // the kit's Vite build output
            assets: './dist/client',
            compatibility: { date: '2026-11-01', flags: ['nodejs_compat'] },
            env: { API: api /* service binding, see section 8 */ },
        })
        return { url: app.url, api: api.url }
    })
)
```

Notes:

- `Cloudflare.Website.Vite` (`cloudflare: Website/Vite.ts`) is the
  alternative: it runs `vite build` itself with the Cloudflare Vite plugin
  injected and content-hashes inputs. The kit builds with its own Vite
  setup, so the plain `Worker` + `main` + `assets` shape is the one that
  matches today's kit.
- `main` is bundled again with rolldown by default. `bundle: false`
  uploads an already-built entry "byte-for-byte" (Wrangler's `no_bundle`),
  but then `exports` is not applied, so Durable Object classes must be
  exported by the prebuilt entry itself (`WorkerProps.bundle`). Today's
  kit leaves bundling on.
- Physical `name` is optional; without it Alchemy derives one from stack,
  stage and logical id. The kit and armory both set it explicitly.

## 2. Custom domain

`domain?: string | WorkerDomainConfig | null` on any Worker
(`cloudflare: Workers/Worker.ts`, `WorkerDomainConfig`). A string is
shorthand for `{ name }`. Alchemy attaches it as a Cloudflare custom
domain (DNS record and certificate managed); the zone must already exist
in the account and is looked up by hostname unless `zoneId` / `zoneName`
/ `zone` is given. `aliases` add more hostnames; `redirects` add 301
hostnames. When set, `https://<name>` becomes the Worker's `url`.
**Omitting** the prop leaves custom domains unmanaged (attachments made
elsewhere stay); **`null`** detaches every custom domain. Docs:
[Custom domains & routes](https://alchemy.run/cloudflare/networking/custom-domains/).

```ts
domain: stage === PROD ? 'armory.foreverturbo.com' : undefined,
```

Passing `undefined` on previews is what lets the armory's preview token
have no zone or DNS permission (`turbo: .github/workflows/deploy-armory.yml`
comments).

## 3. workers.dev off in production

`workersDev?: boolean | WorkersDevConfig`, default `true`
(`WorkersDevConfig` in `Workers/Worker.ts`). `false` turns off both the
stable `workers.dev` URL and version preview URLs. The object form toggles
them independently: `{ enabled: false, previewsEnabled: true }` keeps the
stable URL off but each version reachable at its preview URL; when
previews are on but the stable URL is off, the current version's preview
URL becomes the Worker's `url`.

```ts
workersDev: stage !== PROD, // prod only on its domain; previews only on workers.dev
```

`uiKitApp` hardcodes `workersDev: true` (`app.ts`), so a kit app cannot
turn it off today.

## 4. Secret bindings

From the `env` prop's doc comment (`WorkerProps.env`) and
[Secrets & env](https://alchemy.run/cloudflare/security/secrets-env/):

- An `effect/Config` value (`Config.Redacted('NAME')`, `Config.String`,
  ...) is resolved at **deploy time** and bound as `secret_text`
  "regardless of the `Config` constructor used".
- Literal values route by shape: `Redacted<string>` → `secret_text`,
  `string` → `plain_text`, anything else → `json`.
- An `Output` that resolves to a plain value (e.g. `Alchemy.makeRandom`)
  is classified by its resolved value. `makeRandom` generates once on
  create and persists the value in state (`alchemy: Random.ts`), so a
  stage keeps the same secret across deploys.
- Where `Config` reads from: the stack's `secrets` option
  (`alchemy: Stack.ts`: `Secrets.DotEnv()`, `Secrets.ProcessEnv()`, or
  third-party providers, optionally picked per stage). Omitting it keeps
  the default (process env and the CLI's dotenv), which is what the
  armory's workflow relies on (`SHOWCASE_UPLOAD_KEY` in the step's env).
- For secrets shared across Workers or rotated without a redeploy, docs
  point at Secrets Store (`Cloudflare.SecretsStore.Store` /
  `.Secret`, bound as `secrets_store_secret`).

```ts
const uploadKey =
    stage === PROD
        ? Config.Redacted('SHOWCASE_UPLOAD_KEY') // from the deploy's env
        : yield* Alchemy.makeRandom('ShowcaseUploadKey') // per-stage, in state
// env: { UPLOAD_KEY: uploadKey }
```

## 5. Adopting D1 and R2 that already exist under their own names

How adoption works (`alchemy: AdoptPolicy.ts`; docs
[Resource lifecycle › Adoption](https://alchemy.run/infrastructure-as-code/resource-lifecycle/#adoption)):
when a resource has no prior state, the engine calls the provider's
`read`. If `read` returns `undefined`, it creates; if it returns plain
attributes, it **adopts silently**; if it returns attributes branded
`Unowned`, it fails with `OwnedBySomeoneElse` unless adoption is on
(`--adopt` on the CLI, or `.pipe(Alchemy.AdoptPolicy.adopt(true))`).

- **D1** (`cloudflare: D1/Database.ts`, `read`): with no state, it lists
  databases by the physical `name` and returns plain attributes on a
  match. **Silent adoption by name**, no flag.
- **R2** (`cloudflare: R2/Bucket.ts`, `read`): `getBucket` by the physical
  `name`; returns plain attributes. **Silent adoption by name**.
- **Worker** (`cloudflare: Workers/WorkerProvider.ts`): returns `Unowned`
  unless the script carries Alchemy's `alchemy:stack/stage/id` tags for
  this logical id. An existing Worker not created by this stack and
  logical id needs `adopt(true)`. Its Durable Object classes come along;
  on the adopting deploy each binding's `className` must match the live
  class (`Workers/DurableObject.ts` docs, "Adopting an Existing Durable
  Object").

So the app just declares the resources with the existing names:

```ts
const db = yield* Cloudflare.D1.Database('ShowcaseDb', {
    name: named('armory-showcase', stage), // existing name on prod → adopted
    migrations: './.ui-kit/migrations/ShowcaseDb', // see section 7
}).pipe(Alchemy.RemovalPolicy.protect(stage === PROD))

const bucket = yield* Cloudflare.R2.Bucket('ShowcaseResults', {
    name: named('armory-showcase', stage),
    forceDestroy: stage !== PROD, // a non-empty bucket won't delete without it
}).pipe(Alchemy.RemovalPolicy.protect(stage === PROD))
```

Protecting them (`alchemy: RemovalPolicy.ts`):

- `protect()`: plan, deploy and destroy fail with `ProtectedResource`
  **before anything is applied** if the plan would replace or delete the
  resource. Covers a replacing prop change, removing the declaration, and
  `alchemy destroy`. Persisted on the state row; to delete on purpose,
  deploy without `protect()` first. `protect(false)` leaves the policy
  unchanged.
- `retain()`: on delete, skip the provider's `delete` and drop the state
  row (Alchemy forgets it; the cloud object stays). Does not stop a
  replacement.
- Policy is not a prop, so changing it plans as a no-op but takes effect
  on the next deploy.
- Why `protect` matters for D1: a change to `name`, `jurisdiction` or
  `primaryLocationHint` replaces the database, and with an explicit name
  the replacement is **delete-first** ("the existing database and its
  data are deleted before the new one is created"; `DatabaseProps.name`
  and the `diff` returning `deleteFirst: true`). `protect` turns that into
  a plan error.

Alternative: `.lookup` (bind, never manage).
`Cloudflare.D1.Database.lookup({ name })` / `{ databaseId }` and
`Cloudflare.R2.Bucket.lookup({ name, jurisdiction? })` bind a resource
Alchemy "never created, migrated, updated or deleted" (doc comments on
both). Usable directly in an async Worker's `env`. Trade-off: no
migrations are applied to a looked-up D1.

Things to watch when moving an existing armory resource into a new or
renamed stack:

- State is per stack and stage. If the resource stays in the `armory`
  stack under the same logical id, nothing changes. If the logical id
  changes, `Alchemy.renamedFrom('OldId')` (`alchemy: Rename.ts`) migrates
  the state row instead of planning create + delete.
- If a **different** stack adopts a D1 or R2 by name while the old stack
  still holds it in state, both think they own it; destroying the old
  stack would delete it unless it is protected or retained there.
- Adopting a D1 that `wrangler d1 migrations apply` migrated does a
  **one-way** conversion: wrangler's history is copied into Alchemy's
  `__alchemy_migrations` table and the old table is left frozen
  (`DatabaseProps.migrations`; `sql: Migrations/Registry.ts`).

## 6. Durable Objects (including ones defined in another Worker)

In an async (non-Effect) Worker, a DO is an `env` entry:
`Cloudflare.DurableObject(className, props?)`
(`cloudflare: Workers/DurableObject.ts`, `DurableObjectProps`). The Worker
that declares it **hosts** it: its `main` must export the class, and
Alchemy writes the class migrations (new class, `renamedFrom`, moves via
`transferredFrom`). Storage defaults to `"sqlite"`.

For a DO hosted by **another** Worker, set `scriptName`:

```ts
const api = yield* Cloudflare.Worker('ShowcaseApi', {
    main: './api/worker.ts', // exports class ShowcaseChannel
    env: { CHANNEL: Cloudflare.DurableObject('ShowcaseChannel') },
})
const app = yield* Cloudflare.Worker('App', {
    main: './dist/server/server.js',
    assets: './dist/client',
    env: {
        CHANNEL: Cloudflare.DurableObject('ShowcaseChannel', {
            scriptName: api.workerName,
        }),
    },
})
```

From the doc comment ("Cross-Script Binding in an Async Worker"):
cross-script bindings "are references only: the consumer uploads the
binding metadata, but Alchemy does not drive class migrations for the
foreign class. Deploy the host first". Passing `api.workerName` (an
`Output`) also orders the deploys. `className` can differ from the
binding name. Moving a class between Workers is declared with
`transferredFrom` on the new host; a pure move takes two deploys.

The kit today binds every DO (its own, live rooms) on its single Worker
with no `scriptName` (`app.ts`, `live-rooms.ts`), so the app Worker
always hosts them.

## 7. D1 migrations from more than one folder

`DatabaseProps.migrations` is `MigrationsInput`
(`sql: Migrations/Registry.ts`):

```ts
type MigrationsInput =
    | string                                // one directory
    | { dir: string; table?: string }       // one directory, custom table
    | { out: string }                       // a Drizzle.Schema's output
```

**One folder only; no list.** Bookkeeping is Alchemy's
`__alchemy_migrations` table. Flat folders are keyed by the file's path
relative to the folder (`sql: Migrations/Records.ts`, `readFlatRecords`),
history is forward-only and linear: a new file that sorts before an
applied one fails with `NonLinearMigrationHistoryError`; an edited or
deleted applied file fails with `RewrittenMigrationHistoryError`; a
rename with unchanged contents keeps its row. `importFiles` (raw `.sql`
imports, re-imported when their hash changes) is for seed data, not
migrations.

So two sources (the kit's `sessions` migration plus the app's own) still
need one assembled folder, which is what the kit's `assembleMigrations`
does today (`migrations.ts`: copies the kit's files as
`0000-ui-kit-<file>` ahead of the app's into
`<appDir>/.ui-kit/migrations/<binding>/`). Because records key by name,
the assembled file names are part of the migration history: renaming the
`0000-ui-kit-` prefix later would need unchanged contents to keep rows.

## 8. How resources pass as bindings between Workers

Every `env` value is classified by type when the Worker deploys
(`cloudflare: Workers/WorkerAsyncBindings.ts`): a D1 → `d1`, an R2 bucket
→ `r2_bucket`, a `DurableObject` → `durable_object_namespace`, a
**Worker resource → `service`** (`service: worker.workerName`), a
`Cloudflare.WorkerEntrypoint(worker, 'Name')` → a service binding to a
named entrypoint, a Secrets Store secret → `secrets_store_secret`, and so
on. Because they are plain values, one resource can be put in several
Workers' `env`:

```ts
const db = yield* Cloudflare.D1.Database('ShowcaseDb', { name: '...' })
const api = yield* Cloudflare.Worker('ShowcaseApi', { main: '...', env: { DB: db } })
const app = yield* Cloudflare.Worker('App', {
    main: '...',
    env: { DB: db, API: api }, // same D1 in both; a service binding to the API
})
```

For a Worker this stack does not manage: `Cloudflare.Worker.lookup({ name })`
(never updated or deleted; deploy fails if missing) or
`Cloudflare.Worker.ref(idOrDecl, { stack, stage })` for one another stack
deploys. Alchemy also binds `ALCHEMY_PHASE`, `ALCHEMY_WORKER_NAME`,
`ALCHEMY_STACK_NAME`, `ALCHEMY_STAGE` and `ALCHEMY_CLOUDFLARE_ACCOUNT_ID`
to every Worker (`WorkerProps.env` doc comment).

## 9. Per-PR stages and teardown

`Stage` is a plain context value (`alchemy: Stage.ts`) set by
`--stage`; the stack reads it with `yield* Stage` and derives names,
domains, `workersDev` and policies from it. State is kept per stage
([Stages](https://alchemy.run/environments/stages/)), so `pr-<n>` is a
full, isolated copy. Teardown is `alchemy destroy --stage pr-<n>`, which
deletes every resource in that stage's state unless it is protected.
Alchemy's own CI guide
([CI](https://alchemy.run/environments/ci/)) uses the same shape as the
armory workflow: `STAGE = pr-<n>` on `pull_request`, deploy on push, and
a destroy job on `closed` that refuses to run for `prod`.

```ts
const stage = yield* Stage
const production = stage === PROD
// names: named(base, stage); domain only on prod; workersDev: !production
// D1/R2: .pipe(Alchemy.RemovalPolicy.protect(production)), forceDestroy: !production
```

Two Cloudflare-side alternatives exist but are **private beta**:
`WorkerProps.preview` (Worker Previews: upload as a preview of another
Worker, with isolated DO state) and `WorkerDomainConfig.previews`
(custom-domain previews). Per-PR stages need neither.

State storage: `Cloudflare.state()` keeps state in a store Worker that
Alchemy deploys into the account on first use, with its token in the
account's Secrets Store (`cloudflare: StateStore/State.ts`).
