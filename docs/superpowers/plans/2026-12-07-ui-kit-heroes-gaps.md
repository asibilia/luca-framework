# UI kit gaps for the HeartGold website, plan 1 of 2: data, email, domains (K1 to K3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a kit app share an existing D1 it doesn't migrate, send email and serve a custom domain, so heartgold-plus can rebuild its website on the kit. Plan 2 (`2026-12-07-ui-kit-heroes-gaps-views-and-guard.md`) covers K4 (theme, `Image`) and K5 (the route guard).

**Architecture:** Each gap is a small extension of an existing kit seam: the resource declaration (`src/logic/resources.ts`), the Alchemy helpers (`src/alchemy/`), the server services (`src/server/`). Everything that spec #852 already decides is reused, not rebuilt; the tasks that extend #852's pieces are blocked by its tickets.

**Tech Stack:** Bun, TypeScript 7, Effect 4, Solid 2, Alchemy `2.0.0-beta.87` (`@alchemy.run/cloudflare`: `D1.Database.lookup`, `Email.SendEmail`, `WorkerDomainConfig`), Cloudflare Email Sending.

**Spec:** `docs/superpowers/specs/2026-12-07-ui-kit-heroes-gaps-design.md` (a draft spec-issue body). Read spec #852 and its tickets #853, #854, #856, #861 too.

## Global Constraints

- Read `AGENTS.md`, `packages/ui-kit/README.md` and `packages/ui-kit/docs/ui-kit-*.md` first. The kit's rules win inside the kit.
- Each ticket is one PR from a branch `{issue_number}--{dash-cased-description}`, with a `@alecsibilia/ui-kit` changeset (`bunx changeset`, `patch`; the repo is in pre mode `alpha`).
- Commit with `bun run commit -- -t feat -s ui-kit -m "#<issue> <subject>" -b "<why>" --trailer "Co-Authored-By: Claude <noreply@anthropic.com>"`.
- Checks before "done": `bun test packages/ui-kit`, `bunx --bun tsc --noEmit -p packages/ui-kit`, `bunx --bun tsc --noEmit -p packages/ui-kit-demo`, `bun run lint`.
- One object argument per public function; `snake_case` wire keys; Effect Schema in the kit; no `any`, `as` or `!`; kebab-case files; files under 20,000 bytes.
- No private paths in files, commits or PRs (`scripts/check-private-paths.ts`).
- Every guide that states a changed rule is updated in the same PR.
- Ticket order: Tasks 3, 4 and 5 can start now. Tasks 1, 2 and 6 wait for #854.

## Review Focus

1. **A preview binding production data.** `existing` must bind by lookup on `prod` only; every other stage gets its own D1. Pinned in Task 1.
2. **Two sessions tables.** With `schema: 'app'` the kit's migration must be absent from deploy, local dev and `fakeD1` alike. Pinned in Task 2.
3. **A silent send failure.** A `send_email` rejection must surface as `EmailNotSent`, never a success. Pinned in Task 4.
4. **A guessable code.** `oneTimeCode` must be uniform (no modulo bias) and six digits with leading zeros. Pinned in Task 5.
5. **A domain on a preview.** A `pr-<n>` stage must never claim the prod hostnames. Pinned in Task 6.

---

## K1: an existing D1, app-owned schema

### Task 1: `existing` D1 bound by lookup on `prod`

**Files:**
- Modify: `packages/ui-kit/src/logic/resources.ts` (`D1Decl`), `packages/ui-kit/src/alchemy/` (the D1 loop in `uiKitWorker` from #854, which `uiKitApp` calls)
- Test: `packages/ui-kit/src/logic/resources.test.ts`, the `uiKitWorker` test from #854
- Docs: `packages/ui-kit/docs/ui-kit-rules.md` (Infra as code row), `packages/ui-kit/README.md`

**Interfaces:**
- Produces: `D1Decl.existing?: string`; a pure `d1BindingPlan({ resources, stage }): Readonly<Record<string, { kind: 'lookup'; name: string } | { kind: 'create'; name: string; migrations: string | undefined }>>` in `src/alchemy/stage.ts`, which `uiKitWorker` turns into `Cloudflare.D1.Database.lookup({ name })` or `Cloudflare.D1.Database(binding, {...})`.

- [ ] **Step 1: Write the failing tests** in `src/alchemy/stage.test.ts`:
  - `d1BindingPlan binds an existing database by lookup on prod`: `d1: { DB: { existing: 'heartgold-family', migrations: 'm' } }`, stage `prod` → `{ DB: { kind: 'lookup', name: 'heartgold-family' } }`.
  - `d1BindingPlan makes a stage database for an existing one off prod`: same, stage `pr-7` → `{ DB: { kind: 'create', name: '<app>-db-pr-7' (the kit's existing stage naming for DB), migrations: <assembled folder> } }`.
  - `d1BindingPlan leaves a plain database unchanged on prod`: no `existing` → `kind: 'create'` with today's name.
- [ ] **Step 2:** `bun test packages/ui-kit/src/alchemy/stage.test.ts` → FAIL (`d1BindingPlan` not exported).
- [ ] **Step 3:** Add `existing` to `D1Decl` (JSDoc: bound on `prod` by lookup, never created, migrated or deleted; other stages and `vite dev` use `migrations`). Implement `d1BindingPlan`; use it in `uiKitWorker`'s D1 loop. A lookup gets no `RemovalPolicy` (it is never deleted).
- [ ] **Step 4:** Run the test and the `uiKitWorker` tests → PASS. Add a `uiKitWorker` test asserting the `env.DB` prop on `prod` is a lookup descriptor, not a `D1.Database` resource.
- [ ] **Step 5:** Docs: README "Resources" gains an `existing` example with a cross-repo `migrations: '../other-api/migrations'`; the rules guide's Infra row says "an existing D1 is looked up on prod, never migrated". Changeset. Commit.

### Task 2: `sessions.schema: 'app'`

**Files:**
- Modify: `packages/ui-kit/src/logic/resources.ts`, `packages/ui-kit/src/alchemy/migrations.ts`, `packages/ui-kit/src/vite/local-config.ts`, `packages/ui-kit/src/test/fake-bindings.ts`, #854's `uiKitWorker` sessions-from-`use` check
- Test: `packages/ui-kit/src/alchemy/migrations.test.ts`, `packages/ui-kit/src/logic/resources.test.ts`, `packages/ui-kit/src/vite/local-config.test.ts`
- Docs: `packages/ui-kit/migrations/0001-sessions.sql` header comment, `docs/ui-kit-architecture.md` (sessions), README

**Interfaces:**
- Consumes: Task 1's `existing`.
- Produces: `sessions.schema?: 'kit' | 'app'`; `sessionsSchemaProblems({ appDir, resources }): string[]` in `src/alchemy/migrations.ts`, called by `uiKitWorker`, `uiKitApp` and `localConfig` (each throws on any problem, prefixed as today).

- [ ] **Step 1: Write the failing tests:**
  - `migrationPlan applies no kit migration when sessions.schema is app` → the plan for the sessions binding holds only the app's files.
  - `resourceProblems: schema app needs a migrations folder` → `['sessions.schema is "app" but d1.DB has no migrations folder']`.
  - `sessionsSchemaProblems finds no sessions table` (a temp folder with `0001_users.sql`) → `['sessions.schema is "app" but no migration in <folder> creates the sessions table. Copy @alecsibilia/ui-kit/migrations/0001-sessions.sql.']`, `<folder>` the folder as declared.
  - `sessionsSchemaProblems accepts CREATE TABLE IF NOT EXISTS sessions` in lowercase → `[]`.
  - `fakeD1 with schema app applies only the app's migrations` → querying `sessions` succeeds and no `0000-ui-kit-` file was applied twice.
  - `uiKitWorker accepts a sessions database from use when schema is app` → no throw.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. The `CREATE TABLE` match ignores `--` comments, like `migrationNameProblems` in `src/build/check.ts`.
- [ ] **Step 4:** Run the kit's tests → PASS.
- [ ] **Step 5:** Docs say the app then owns the table and should test its copy against the exported file. Changeset. Commit.

## K2: email

### Task 3: the `email` declaration and the `send_email` binding

**Files:**
- Modify: `packages/ui-kit/src/logic/resources.ts`, `packages/ui-kit/src/alchemy/app.ts` (or #854's `uiKitWorker` if merged first), `packages/ui-kit/src/alchemy/wrangler-config.ts`
- Test: `resources.test.ts`, `wrangler-config.test.ts`, the Alchemy helper's test

**Interfaces:**
- Produces: `ResourcesDecl.email?: { readonly [binding: string]: { readonly from: string } }`; `SendEmailBinding` (`send(message: { from: string; to: string; subject: string; text: string; html?: string }): Promise<unknown>`); `EnvOf` maps each email binding to it; `bindingSpecsOf` gives `{ kind: 'send email', method: 'send' }`; `senderAddress({ from }): string` (the address inside `Name <addr>`, or `from` itself).

- [ ] **Step 1: Write the failing tests:**
  - `bindingSpecsOf includes email bindings` → `EMAIL: { kind: 'send email', method: 'send' }`.
  - `resourceProblems: an email binding name clashes with d1` → `binding "EMAIL" is declared in both d1 and email`.
  - `resourceProblems: from must hold one address` → `email.EMAIL.from "nope" is not an email address`.
  - `senderAddress reads the address out of a display name` → `senderAddress({ from: 'HeartGold <hello@example.com>' }) === 'hello@example.com'`.
  - `wranglerConfig adds no send_email binding` (dev never sends; Task 4 logs).
  - The Alchemy helper test: `env.EMAIL` is `Cloudflare.Email.SendEmail('EMAIL', { allowedSenderAddresses: ['hello@example.com'] })`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. `kind` union in `BindingSpec` gains `'send email'`.
- [ ] **Step 4:** Run → PASS. Type check the demo (no email declared; unchanged).
- [ ] **Step 5:** Changeset. Commit.

### Task 4: `Mailer`, its dev log and `fakeMailer`

**Files:**
- Create: `packages/ui-kit/src/server/mailer.ts`, `packages/ui-kit/src/server/mailer.test.ts`, `packages/ui-kit/src/test/fake-mailer.ts`
- Modify: `packages/ui-kit/src/server/index.ts`, `packages/ui-kit/src/test/index.ts`
- Docs: `docs/ui-kit-architecture.md` (a short "Email" section), README (`/server` and `/test` rows)

**Interfaces:**
- Consumes: Task 3's declaration and `SendEmailBinding`.
- Produces: `class EmailNotSent extends Schema.TaggedErrorClass` with `{ reason: string }` (follow `kit-errors.ts`'s style); `Mailer` (`Context.Service`) with `send(message: { to: string; subject: string; text: string; html?: string }): Effect.Effect<void, EmailNotSent>`; `mailerOf({ resources, binding, env, dev }): MailerShape` (`dev` defaults to `IS_DEV`); `fakeMailer(): MailerShape & { sent: readonly Message[]; failNext(reason: string): void }`.

- [ ] **Step 1: Write the failing tests:**
  - `send passes from, to, subject, text and html to the binding` (a fake binding records the call; `from` is the declaration's).
  - `a rejected binding send fails with EmailNotSent` → `Effect.flip` gives `_tag: 'EmailNotSent'` and the rejection's message as `reason`.
  - `dev send logs and never calls the binding` → the binding saw no call; the captured log holds `to`, `subject` and the whole `text`.
  - `a recipient that isn't one address fails without sending` → `EmailNotSent` with reason `to "a@x.com, b@x.com" is not one address`.
  - `fakeMailer records in order and failNext fails once`.
- [ ] **Step 2:** Run `bun test packages/ui-kit/src/server/mailer.test.ts` → FAIL.
- [ ] **Step 3:** Implement. The dev log goes through Effect's logger (`Effect.logInfo`), one message holding the three fields.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Docs: the architecture guide says sending-domain onboarding is the owner's (Cloudflare dashboard), and that users, invites and sign-in tables stay the app's. Changeset. Commit.

### Task 5: one-time secret helpers

**Files:**
- Create: `packages/ui-kit/src/server/one-time.ts`, `packages/ui-kit/src/server/one-time.test.ts`
- Modify: `packages/ui-kit/src/server/index.ts`; reuse `base64url` from `session.ts`

**Interfaces:**
- Produces: `oneTimeToken(): string` (32 random bytes, base64url); `oneTimeCode(): string`; `hashSecret({ secret, salt }: { secret: string; salt?: string }): Promise<string>` (SHA-256 hex of `salt:secret`, or of `secret` with no salt); `secretsEqual({ a, b }): boolean`.

- [ ] **Step 1: Write the failing tests:**
  - `oneTimeToken is 43 base64url characters` and two calls differ.
  - `oneTimeCode is six digits` → matches `/^\d{6}$/` over 10,000 calls.
  - `oneTimeCode keeps leading zeros` → with a stubbed random source returning 42, the code is `'000042'`.
  - `oneTimeCode rejects values past the last whole million` → a stub yielding `4294000000` then `7` gives `'000007'` (draws a 32-bit value and rejects `>= 4294000000`).
  - `hashSecret matches a known SHA-256` for `{ secret: '123456', salt: 'a@example.com' }`.
  - `secretsEqual` true on equal hex, false on one changed character, false on different lengths.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; `oneTimeCode` takes an internal random-source parameter for the stub, not exported in the public type.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Changeset. Commit.

## K3: custom domains

### Task 6: `domain` and `workersDev`

**Files:**
- Modify: #854's `uiKitWorker`, `packages/ui-kit/src/alchemy/app.ts`
- Test: the `uiKitWorker` test from #854
- Docs: `packages/ui-kit/docs/ui-kit-rules.md` (replace "Not wired yet" under the stack table), README's deploy section

**Interfaces:**
- Consumes: #854's `domain` option and `workersDev` default.
- Produces: `UiKitDomain = { readonly name: string; readonly aliases?: readonly string[]; readonly redirects?: readonly string[] }` on `uiKitWorker` and `uiKitApp` (with `workersDev?: boolean` on `uiKitApp`), passed to Alchemy's Worker `domain` on `prod` only.

- [ ] **Step 1: Write the failing tests:**
  - `prod gets the domain with its aliases and redirects` → the Worker props' `domain` equals `{ name: 'example.com', aliases: ['www.example.com'], redirects: ['old.example.com'] }`.
  - `a preview stage ignores domain` → no `domain` prop on `pr-3`, `workersDev: true`.
  - `uiKitApp passes domain and workersDev through` → same props as `uiKitWorker`.
  - `a redirect host that is also an alias fails` → `uiKitWorker: "www.example.com" is both an alias and a redirect.`
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS. The demo's `alchemy.run.ts` is unchanged and still type checks.
- [ ] **Step 5:** The rules guide says the app's `site.ts` origin must be `https://<domain.name>` and that `workers.dev` is off on `prod`. Changeset. Commit.

## After the last task

- [ ] The owner merges the Version PR, which publishes a kit alpha. heartgold-plus's Part 1 needs Tasks 1 to 6 here and Tasks 10 and 11 of plan 2.
