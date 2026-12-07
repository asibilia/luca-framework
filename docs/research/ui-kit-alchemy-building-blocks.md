# Alchemy v2 building blocks a kit app's stack needs

Research note, 2026-12-06, for ticket #842 (map #834). Facts only; the
design (kit helpers, a thin `uiKitApp`) is ticket #843.

**Versions.** `alchemy` 2.0.0-beta.87 and `@alchemy.run/cloudflare`
2.0.0-beta.87, the versions `packages/ui-kit/package.json` pins. The
ground truth is the installed source (both packages ship `src/`); paths
below are relative to each package's `src/`, written `alchemy:` and
`cloudflare:`. `@alchemy.run/sql` 2.0.0-beta.87 (pulled in by the
Cloudflare package) is written `sql:`. Docs pages are from
[alchemy.run](https://alchemy.run), read 2026-12-06; where docs and
source disagree, the source wins and the gap is noted. Kit line refs
are from `origin/main` at `90ac7bb91`.

**Real examples read.** The kit's `packages/ui-kit/src/alchemy/`
(`uiKitApp`), and the armory's `turbo: packages/armory/alchemy.run.ts`
and `turbo: .github/workflows/deploy-armory.yml`.

## TL;DR

- **One stack, many Workers, is plain code.** `Alchemy.Stack(name, { providers, state }, Effect.gen(...))` and `yield*` as many `Cloudflare.Worker(...)` as you like. The armory already does this (a `Website.Foldkit` plus a plain API Worker). Nothing in Alchemy limits a stack to one Worker; only `uiKitApp` does.
- **Bindings between Workers are just values in `env`.** A Worker resource in another Worker's `env` becomes a `service` binding; a D1, R2, rate limit, or `Cloudflare.DurableObject(...)` becomes its native binding. One resource can sit in several Workers' `env`.
- **Existing D1 and R2 are adopted silently by name.** Their providers' `read` finds them by `name` and reports them as owned, so no `--adopt` is needed. Workers are different: one without Alchemy's ownership tags needs `adopt(true)` or `--adopt`.
- **"Keep" is `RemovalPolicy.protect()`.** It refuses any plan that would replace or delete the resource, including `alchemy destroy`. `retain()` lets Alchemy forget the resource but leave it in the cloud. `.lookup({ name })` binds a resource Alchemy never manages, but then Alchemy runs no migrations on it.
- **D1 migrations take one folder.** `migrations` is a directory (or `{ dir, table }` or a Drizzle schema), never a list. Migrations from more than one folder still need assembling into one folder first, as the kit's `assembleMigrations` does today.
- **Custom domain and workers.dev are two Worker props:** `domain` (string or config; zone must exist) and `workersDev` (`false`, or `{ enabled, previewsEnabled }`). `uiKitApp` hardcodes `workersDev: true` today.
- **Secrets are `env` values:** `Config.Redacted("NAME")` (read at deploy time from the stack's secret providers, `process.env` by default) or a `Redacted` value, both bound as `secret_text`. `Alchemy.makeRandom(id)` gives a per-stage random secret kept in state.
- **Per-PR stages are just `--stage pr-<n>`** with `alchemy destroy --stage pr-<n>` on close; names and policies come from `yield* Stage`. Nothing stage-specific is built in beyond that.
- **Durable Objects in another Worker:** `Cloudflare.DurableObject(className, { scriptName: host.workerName })`. The host owns the class and its migrations; the consumer gets a reference only.

## 1. Today's examples

**The kit (`uiKitApp`, `packages/ui-kit/src/alchemy/app.ts`).** Builds one
stack named `resources.name` with: every declared D1 (with an assembled
migrations folder), R2, Durable Object, rate limit, live-rooms bindings,
crons, and Workers Cache, then **one** `Cloudflare.Worker('Worker', ...)`
with `main: './dist/server/server.js'`, `assets: './dist/client'`,
`workersDev: true`, and everything in `env`. D1 and R2 get
`RemovalPolicy.protect(production)`; R2 gets `forceDestroy: !production`.
Names come from `stageResourceNames` (`stage.ts`): `<name>` /
`<name>-<binding>` on `prod`, with `-<stage>` appended elsewhere. What it
cannot express today: a second Worker, a custom domain, `workersDev: false`,
secrets, or resource names other than its own scheme.

**The armory (`turbo: packages/armory/alchemy.run.ts`).** One stack
`armory` with a `Cloudflare.Website.Foldkit('Armory', ...)` (custom domain
on prod, `workersDev: stage !== 'prod'`), a D1 `ShowcaseDb` and R2
`ShowcaseResults` both named `armory-showcase[-<stage>]` and protected on
prod, an upload key (`Config.Redacted` on prod, `Alchemy.makeRandom`
elsewhere), and a plain `Cloudflare.Worker('ShowcaseApi', ...)` with
`env: { DB, RESULTS, CHANNEL: Cloudflare.DurableObject('ShowcaseChannel'), UPLOAD_KEY }`.
The workflow deploys `--stage prod` on a version bump, `--stage pr-<n>` on
each PR push, and runs `alchemy destroy --stage pr-<n>` when the PR closes.
It runs plain `bunx alchemy` (the CLI starts under Node).

Everything the armory move needs already exists in Alchemy and is used in
that file; the gap is only that `uiKitApp` hides the stack.

## 2. Building blocks, each with a sketch

The sketches are on their own page, [Alchemy v2 building blocks: sketches](./ui-kit-alchemy-building-blocks-sketches.md):

1. One stack, several Workers (kit app Worker + plain Worker)
2. Custom domain
3. workers.dev off in production
4. Secret bindings
5. Adopting D1 and R2 that already exist under their own names
6. Durable Objects (including ones defined in another Worker)
7. D1 migrations from more than one folder
8. How resources pass as bindings between Workers
9. Per-PR stages and teardown

## 3. Beta-unstable, missing, or surprising

- **Everything is 2.0.0-beta.** The kit pins exact versions; APIs above
  are read from beta.87's source and may move in later betas.
- **Docs drift.** The Durable Object doc examples use a `bindings:` prop
  on `Cloudflare.Worker`; the beta.87 `WorkerProps` type has `env`, not
  `bindings`. Use `env` (as the kit and armory do).
- **No multi-folder migrations.** Covered in sketches section 7; the kit must keep
  assembling one folder per database.
- **D1 replacement with an explicit name deletes first.** Covered in sketches section 5;
  `protect()` is the guard.
- **Worker adoption is not silent.** Unlike D1 and R2, an existing Worker
  without Alchemy's tags for this logical id needs `adopt(true)`. If a
  kit app Worker takes over the armory page's physical name under a new
  logical id, use `renamedFrom` (same stack) or `adopt(true)`.
- **Cross-script DO bindings get no migrations.** The host Worker owns
  them; deploy order matters.
- **`bundle: false` drops `exports`.** A prebuilt entry must export its
  DO classes itself.
- **The CLI runs under Node.** The armory workflow notes plain
  `bunx alchemy` (never `bunx --bun`) and Node 22.22.0+.
- **Private beta Cloudflare features:** Worker Previews (`preview`),
  custom-domain previews (`domain.previews`); streaming tail consumers
  deploy but don't deliver in production.

## Sources

- Installed source, `alchemy` 2.0.0-beta.87: `AdoptPolicy.ts`,
  `RemovalPolicy.ts`, `Rename.ts`, `Random.ts`, `Stage.ts`, `Stack.ts`,
  `Secrets/index.ts`, `Plan.ts`.
- Installed source, `@alchemy.run/cloudflare` 2.0.0-beta.87:
  `Workers/Worker.ts`, `Workers/WorkerProvider.ts`,
  `Workers/WorkerAsyncBindings.ts`, `Workers/WorkerBinding.ts`,
  `Workers/DurableObject.ts`, `D1/Database.ts`, `R2/Bucket.ts`,
  `Website/Vite.ts`, `StateStore/State.ts`.
- Installed source, `@alchemy.run/sql` 2.0.0-beta.87:
  `Migrations/Registry.ts`, `Migrations/Records.ts`.
- Docs: [Resource lifecycle](https://alchemy.run/infrastructure-as-code/resource-lifecycle/),
  [Secrets & env](https://alchemy.run/cloudflare/security/secrets-env/),
  [Custom domains & routes](https://alchemy.run/cloudflare/networking/custom-domains/),
  [Stages](https://alchemy.run/environments/stages/),
  [CI](https://alchemy.run/environments/ci/).
- Examples: `packages/ui-kit/src/alchemy/` (this repo);
  `turbo: packages/armory/alchemy.run.ts`,
  `turbo: .github/workflows/deploy-armory.yml`.
