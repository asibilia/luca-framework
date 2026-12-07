# Spec (draft): UI kit gaps for the HeartGold website

> Draft body for a spec issue. Specs in this repo are GitHub issues; the owner
> posts this one, splits it into tickets (two plans list them:
> `docs/superpowers/plans/2026-12-07-ui-kit-heroes-gaps.md` for K1 to K3 and
> `docs/superpowers/plans/2026-12-07-ui-kit-heroes-gaps-views-and-guard.md`
> for K4 and K5), and
> runs `/luca-spec-check` before adding `ready-for-agent`.

## Problem Statement

The heartgold-plus repo is rebuilding its website (`heartgold-heroes.com`) as a
new kit app, `packages/website` (its ADR 0065 and the design
`docs/superpowers/specs/2026-12-07-accounts-and-website-design.md`, "What the
kit must gain first"). The kit (`0.1.0-alpha.3`) can't host it yet:

1. **An existing database.** The website must bind heartgold-plus's live D1,
   `heartgold-family`, whose schema is owned by another Worker's `migrations/`
   folder (applied with wrangler). `uiKitApp` always creates its D1s and
   applies migrations, and puts the kit's own `sessions` migration first. If
   the kit adopted that database with `D1.Database(...)`, Alchemy would also
   take over its migration history (a one-way conversion, per Alchemy's
   `D1/Database.ts` docs), breaking the other Worker's deploys.
2. **Email.** Sign-in is by email: a link plus a 6-digit code, and the owner's
   invites. The kit has no email binding and no way to send.
3. **Custom domains.** `uiKitApp` turns `workers.dev` on for every stage and
   has no domain option (the rules guide: "Not wired yet: prod's custom
   domain").
4. **App-drawn visuals.** The trading cards, Pokémon pictures and the Daily
   vote's looks need the app's own styled parts, a generic image and a theme
   (light and dark, the app's fonts and colors). The kit's set is closed.
5. **A route guard.** Before render the kit answers a page only with the
   `auth: "required"` 303, or a status probe's 200 or 404 from route params,
   with no session and no host. The website must decide from the session
   (signed in, which user), the route and the host: 404 for an admin page a
   player asks for, a 303 to sign-in, a 301 for an old Trainer or card id, a
   410 for an old personal link, and host handling (`next.`, and `family.`
   sending to `/trainers`).

The gaps are K1 to K5 in that order.

## What is already decided elsewhere (spec #852, not built yet)

Spec #852 ("UI kit gaps for the armory move") already settles part of this.
This spec builds **only what #852 doesn't**, and its tickets are blocked by
#852's:

| Gap | Already in #852 | Added here |
| --- | --- | --- |
| 1. Existing D1 | #854: `uiKitWorker({ use })` adopts an app-made D1/R2; `uiKitMigrations` | A looked-up D1 on `prod`, and **app-owned sessions schema** (#854 still forces the kit's sessions migration on a D1 from `use`) |
| 2. Email | nothing | all of it |
| 3. Domains | #854: an optional `domain`; `workersDev` off on `prod` by default | the domain's shape (canonical name, aliases, redirects), `domain` on `uiKitApp`, the rules guide |
| 4. Visuals | #856: app components (`src/components/`, `/ui/html` JSX, app token stylesheet); #861: `Image`; #853: `img`/`font`/`style` CSP hosts | a public **theme token** contract with light and dark; how the app's stylesheet loads; `Image` options for pixel art |
| 5. Route guard | nothing (#852 rules out raw HTTP routes; the guard answers page requests only). #853 changes `defineServerApp` too, so K5 waits for it | all of it |

**"Apps register their own view parts" is #856's app components**: an app
registers a part by putting it in `src/components/<name>.component.tsx`; the
layout lint, the import matrix and `ui-kit check` are the registry. No
separate registration API is added. The kit gets **no** card or picture part.

## Solution

1. **App-owned D1.** A D1 declaration may name an `existing` database for
   `prod`; `sessions` may say its table is in the app's own migrations.
2. **Email.** An `email` declaration gives a `send_email` binding for
   Cloudflare Email Sending, a server `Mailer` service, a dev mode that prints
   mail to the log, a test fake, and one-time secret helpers (link token,
   6-digit code, hash, constant-time compare). Invites, sign-in tables and
   routes stay the app's.
3. **Custom domains.** `domain: { name, aliases?, redirects? }` on
   `uiKitWorker` and `uiKitApp`, applied on `prod`.
4. **Theme.** The kit's tokens become a documented public contract with a
   light and a dark scheme; an app overrides them in one stylesheet,
   `src/theme.css`, loaded after the kit's.
5. **Route guard.** `defineServerApp({ guard })`: an Effect run before render
   with the request (URL and host), the matched route or none, and the
   resolved session, answering render (200 or 410), not found, a redirect
   (301, 302, 303, 307, 308) or sign-in. The app owns the decision; the kit
   gives the hook, the session and the request.

## User Stories

1. As an app author, I want to bind a D1 another Worker owns, by name, on `prod`, so that two Workers share one database.
2. As an app owner, I want the kit never to create, migrate or delete that database, so that the other Worker's migrations stay the only owner of its schema.
3. As an app owner, I want PR previews and `vite dev` to get their own D1, migrated from a folder I name, so that no preview or dev server ever writes to production data.
4. As an app author, I want to say the `sessions` table is in my own migrations, so that the kit applies no migration of its own anywhere.
5. As an app author, I want a clear error when I say that but my migrations never create `sessions`, so that a missing table fails at build, not at first sign-in.
6. As an app author, I want to declare an email sender once in `src/resources.ts`, so that deploy, dev and code agree.
7. As an app author, I want to send a text-and-HTML email from a mutation through a typed service, so that sending fits the kit's Effect server code and fakes in tests.
8. As an app author, I want a failed send to be a tagged error, so that the mutation can tell the user and never fail silently.
9. As a developer, I want `vite dev` to print each email (to, subject, text) instead of sending it, so that I can sign in locally.
10. As an app author, I want a fake mailer in `/test` that records what was sent, so that tests can read the link and code.
11. As an app author, I want kit helpers for a link token, a 6-digit code, a stored hash and a constant-time compare, so that every app makes one-time codes the same safe way.
12. As an app owner, I want my Worker on my own domain, with aliases and 301 redirect hosts, so that the site lives at its real address.
13. As an app owner, I want `workers.dev` off on `prod`, so that production has one address.
14. As an app author, I want a documented list of the kit's theme tokens, so that I know which names I may override.
15. As a visitor, I want the site in light or dark following my system, and a choice the app can save, so that it is readable for me.
16. As an app author, I want my fonts and colors in one `src/theme.css` that loads after the kit's styles, so that kit parts and app components share one look.
17. As an app author, I want `Image` to draw pixel art crisply and to choose lazy or eager loading, so that sprites stay sharp and the first picture isn't late.
18. As an app author, I want one guard that sees the session, the route and the host before render, so that I decide who sees a page in one place.
19. As a player, I want an admin page to be a plain 404 to me, so that it isn't advertised.
20. As a player with an old link, I want a 301 to its new address, or a page that says the link no longer works (410), so that nothing fails silently.
21. As an app owner, I want a guard that crashes to answer 500, never the guarded page, so that a bug can't leak a private page.

## Implementation Decisions

### 1. App-owned D1

- `D1Decl` gains `existing?: string`, the database's name on Cloudflare. On the
  `prod` stage the kit binds it with `Cloudflare.D1.Database.lookup({ name })`:
  never created, migrated, updated or deleted. On every other stage, and in
  `vite dev`, the binding is a stage-made D1 (the kit's stage naming) migrated
  from the declaration's `migrations` folder, as today.
- `migrations` may point outside the app (`'../heroes-api/migrations'`).
- `sessions` gains `schema?: 'kit' | 'app'` (default `'kit'`). With `'app'`,
  the kit's migration is applied nowhere (deploy, local, `fakeD1`), and
  `uiKitWorker`'s "sessions database came from use" error (#854) does not fire.
- `resourceProblems` adds: `existing` on a binding that isn't the sessions
  database is fine; `sessions.schema: 'app'` with no `migrations` folder on
  that binding fails with `sessions.schema is "app" but d1.<binding> has no
  migrations folder`. With a folder, a new `sessionsSchemaProblems` (in
  `/alchemy`, run by deploy and `vite dev`) checks that some `.sql` file in it
  contains `CREATE TABLE sessions` (case-insensitive, `IF NOT EXISTS`
  allowed); if none does, it fails with `sessions.schema is "app" but no migration in <folder>
  creates the sessions table. Copy @alecsibilia/ui-kit/migrations/0001-sessions.sql.`
- The kit's sessions SQL stays exported at `@alecsibilia/ui-kit/migrations/*`
  so the app can test its copy word for word.

### 2. Email

- `ResourcesDecl` gains `email?: { [binding]: { from: string } }`; `from` is
  the sender address (`"Name <addr@domain>"` allowed). The binding is a
  `send_email` binding with no destination restriction and
  `allowedSenderAddresses: [address of from]` (Alchemy's
  `Cloudflare.Email.SendEmail`). `EnvOf` types it; `bindingSpecsOf` checks
  `send`.
- `/server` exports `Mailer` (an Effect `Context.Service`) and
  `mailerOf({ resources, binding })`, whose `send({ to, subject, text, html? })`
  returns `Effect<void, EmailNotSent>`. `EmailNotSent` is a tagged error
  `{ _tag: 'EmailNotSent', reason }`. Recipients are one address (no `cc`,
  `bcc` or attachments in this spec).
- In dev (`IS_DEV`), `send` writes one log line block (`to`, `subject`, `text`)
  and succeeds; nothing is sent. Local wrangler config gets no `send_email`
  binding.
- `/test` exports `fakeMailer()` returning a `Mailer` plus `sent` (messages in
  order) and `failNext(reason)`.
- `/server` exports `oneTimeToken()` (32 random bytes, base64url),
  `oneTimeCode()` (6 digits, `000000` to `999999`, uniform from
  `crypto.getRandomValues` with rejection sampling), `hashSecret({ secret,
  salt? })` (SHA-256 hex of `salt:secret`), and `secretsEqual({ a, b })`
  (constant-time over equal-length hex).
- Sending-domain setup (onboarding the domain to Email Sending, DNS records) is
  the owner's, in the dashboard; the kit doesn't create it.

### 3. Custom domains

- `domain?: { name: string; aliases?: string[]; redirects?: string[] }` on
  `uiKitWorker` (#854) and on `uiKitApp` (a new optional option, so existing
  calls don't change; #852 says `uiKitApp` keeps its exact API, which this
  extends but doesn't break). It passes through to Alchemy's Worker
  `domain` (`WorkerDomainConfig`) on `prod` only; other stages ignore it.
- `workersDev` follows #854 (off on `prod` unless set).
- `uiKitApp` also accepts `workersDev?: boolean`.
- The rules guide's "Not wired yet" line is replaced by how to set a domain,
  and says the app's `site.ts` origin must be `https://<domain.name>`.

### 4. Theme

- `tokens.css` is split into named schemes: dark (today's values) and a new
  light scheme. `:root` follows `prefers-color-scheme`; `html[data-theme="light"]`
  and `html[data-theme="dark"]` force one. No inline script.
- The visitor's choice is a kit cookie, `ui_theme` (`light` or `dark`;
  absent means follow the system). `DocumentShell` reads it from the
  current request on the server and writes `data-theme` on `<html>`; any
  other value is ignored. The app's `src/document.tsx` doesn't change. `/server` exports `themeCookie({ url, theme })` (`theme`:
  `'light' | 'dark' | 'system'`, where `'system'` clears it) for a mutation's
  response cookies, so the choice works with JS off. Where the app keeps the
  choice (an account, say) is the app's.
- The public token list (every `--` name in `tokens.css`, plus
  `--font-display`, default `var(--font-sans)`) is a table in a new
  `ui-kit-theme.md` guide. A test fails if `tokens.css` and the table differ.
- An app's theme is one file, `src/theme.css`, imported only by
  `src/document.tsx`, after its `@alecsibilia/ui-kit/ui` import, so it
  loads after the kit's `styles.css`. `ui-kit check` fails if another file
  imports it, and fails if it sets a custom property that is neither a public
  kit token nor `--app-*`, or contains anything but custom properties,
  `@font-face` and `@import` of an approved font host (#853's `style` and
  `font` lists).
- `Image` (#861) gains `pixelated?: boolean` (crisp scaling) and
  `loading?: 'lazy' | 'eager'` (default `'lazy'`), with no `style` attribute.

### 5. Route guard

- `ServerApp.guard?: (input) => Effect<GuardAnswer, never, R | CallServices>`.
  `input` is `{ url, method, route, session }`: `url.host` is the request
  host; `route` is `{ _tag: 'Page', tag, params }` or `{ _tag: 'NoRoute' }`;
  `session` is the resolved `SessionState`. With no guard the session stays
  lazy, as today.
- Answers, from `/server`: `Guard.render({ status: 200 | 410 })` renders the
  matched page (the NotFound page for no route) with that status;
  `Guard.notFound()` renders the NotFound page, 404, never the matched page;
  `Guard.redirect({ to, status })` with `to` a path starting with one `/` or
  an `https://` URL (anything else throws, so no open redirect);
  `Guard.signIn()` is the same 303 with `?next=` that `auth: "required"` gives.
- Order in `prepareAppRequest`, shared by the Worker and `vite dev`:
  `auth: "required"` first, then the guard, then the status probe (only after
  a 200 render). Page requests only: matched pages and unknown page-shaped
  paths; never static files or server functions (mutations check their own
  rules).
- Every guard answer that isn't a render, and every page a guard ran for,
  is `Cache-Control: private, no-store`. A guard defect answers 500.
- Host-level 301s that keep the path stay Alchemy `redirects` (K3); a host
  that needs a different path (`family.` to `/trainers`) is served by the
  Worker as an alias and redirected by the guard.

## Testing Decisions

- Unit tests on pure functions: `resourceProblems`, `migrationPlan`,
  `wranglerConfig`, the one-time helpers, the theme-file checker. Prior art:
  `resources.test.ts`, `migrations.test.ts`, `wrangler-config.test.ts`.
- `uiKitWorker`/`uiKitApp` option handling through their existing seams
  (#854's tests), asserting the props given to Alchemy, never a deploy.
- `Mailer` through `fakeMailer` and a fake `send_email` binding.
- The guard through `prepareAppRequest` with a fake app, and the status and
  page through `createWorker`'s tests. Prior art: `server-app.test.ts`,
  `create-worker.test.ts`.
- `renderHtml` (#857) for `data-theme` and `Image`'s markup.
- The demo gains a light/dark switch and a `src/theme.css`; its existing tests
  stay green.

## Out of Scope

- The kit owning users, invites, sign-in tables or routes (they stay the app's).
- Card or picture parts in the kit.
- An existing R2 bucket (the website reads none; heartgold-plus's media host
  serves bytes). `use` in #854 covers it if needed.
- `created_at` on `SignedIn` (the app reads `sessions.created_at` itself).
- Creating the sending domain or zone records from Alchemy.

## Further Notes

- Every PR from this spec needs a changeset for `@alecsibilia/ui-kit` (the
  kit and its lint plugin are one fixed group).
- heartgold-plus waits for a published kit alpha with these before its
  Part 1 ticket starts; it must not work around them.
