# UI kit on the server

The server app's optional parts in full: the security table, the route guard and page status, sessions and an app-owned `sessions` table, email, one-time codes, file uploads and a shared local D1 file; then what the Worker costs. The [architecture guide](ui-kit-architecture.md) places them in the request flow; back to the [kit README](../README.md).

## Security table

`src/security.ts` holds the app's Content Security Policy options, declared once with `defineSecurity` from `/logic`. Pass it as `defineServerApp({ security })` (`ui-kit check` fails if no `worker/` file imports it); `ui-kit prerender` imports the same file, so SSR and prerendered pages send one policy. Without the file, both use the kit defaults.

```ts
export const security = defineSecurity({
    cspHosts: { img: ['https://images.example.com'] },
    wasm: false,
    blobWorkers: false,
    prerenderedInlineStyles: false,
})
```

- `cspHosts` has six optional lists: `script`, `connect`, `img`, `style`, `font` and `frame` (`frame-src`; `frame-ancestors 'none'` stays). Each list is added to the kit defaults: `'self'` everywhere, Cloudflare Web Analytics in `script` and `connect`, and `data:` in `img` and `font`.
- Each entry is an exact `https://` origin (`connect` also takes `wss://`). A wildcard, a bare scheme or a path fails `defineSecurity`. A new host needs the owner's approval.
- `wasm: true` adds `'wasm-unsafe-eval'` to `script-src`; `blobWorkers: true` adds `blob:` to `worker-src`. Both default to `false`; every policy has `worker-src 'self'`.
- `prerenderedInlineStyles: true` (default `false`) adds `'unsafe-inline'` to `style-src` on prerendered pages only. By default, every page — SSR and prerendered alike — ships with no `'unsafe-inline'` anywhere. Opt in only when a prerendered page mounts a client island that injects `<style>` elements without a nonce (for example `@alecsibilia/ui-kit/elements/editor`, which uses CodeMirror). SSR pages always use a per-request nonce and never emit `'unsafe-inline'`.
- The kit writes every CSP: each worker in `src/browser-tasks.ts` gets its script's own rule (`script-src 'self'`, the `connect` hosts, `'wasm-unsafe-eval'` for `wasm: true`); the app's `public/_headers` rules follow the kit's and may not set a CSP; the build fails over Cloudflare's limits (2,000 characters a line, 100 rules).

## The route guard

`defineServerApp({ guard })` decides a page request before render. The app owns the decision; the kit gives the hook, the request, the route and the session. A guard is a `ServerGuard<R>`: a function from `GuardInput` to an Effect of `GuardAnswer` that never fails, with the app's services and the call services.

- `input.url` is the request URL (`url.host` is the host), `input.method` its method.
- `input.route` is `{ _tag: 'Page', tag, params }` (the route's tag in the table and its decoded path params) or `{ _tag: 'NoRoute' }`.
- `input.session` is an Effect of the request's `SessionState`. It is lazy: D1 is read only if the guard runs it, at most once per request, shared with `locals.session` and the `auth: "required"` check. A guard that decides by host or path costs no D1 read.

**Answers** (from `/server`), and what the Worker does with them:

| Answer | Matched page | No route |
| --- | --- | --- |
| `Guard.render()` (status 200, the default) | the page, 200 | the NotFound page, 404 |
| `Guard.render({ status: 410 })` | the page, 410 | the NotFound page, 410 |
| `Guard.notFound()` | the NotFound page, 404 | the same |
| `Guard.redirect({ to, status })` (301, 302, 303, 307 or 308) | an empty redirect, `Location` resolved against the request URL | the same |
| `Guard.signIn()` | the 303 to sign-in with `?next=` that `auth: "required"` gives | the same |

`to` is a path starting with exactly one `/` or an `https://` URL; anything else makes `Guard.redirect` throw (no open redirect). A guard can't turn an unknown path into a 200.

After `Guard.notFound()` for a matched path, `currentUrl()` and a page model's `init({ url })` are `'/%'`, a path no route matches, so route models resolve the NotFound route. The URL the visitor asked for is still `location` in the browser.

**Order.** `prepareAppRequest`, shared by the Worker and `vite dev`: classify the path, the session prelude and the `auth: "required"` 303 (the guard is not called), then the guard, then the page status probe (only after a 200 render of the matched page), then render.

**What reaches it.** Page requests only: a path in the route table, whatever the method (`input.method` tells a hand-made POST apart), and an unknown page-shaped path (GET and HEAD). Never `/_server` requests (GET reads and POSTs alike), never static files, and never prerendered routes, which static assets serve before the Worker runs: a page the guard must decide on can't be `render: "prerender"`. The kit's `Form` posts to its mutation's `/_server` URL, with and without JS, so form submits never reach the guard: each mutation checks access in its own server function (`sessions.require`, the app's rules).

**A guard never writes.** Speculative prefetch and plain GETs run it, and reads never write. A write before a redirect is a mutation: a `next.` host that needs a one-time handoff row answers `Guard.redirect({ to: '/handoff', status: 302 })`; `/handoff` is a page whose kit `Form` (one button) runs `accountMutations.handoff` with `next` set to `"/"`, and the mutation writes the one-time row, then sends the browser on (the form's `next` with JS off, a `navigate` Command with JS on).

**Guard-only private routes.** A route only the guard keeps private (an admin page that must be a plain 404 to a signed-in player) can't also be `auth: "required"`, which would send a signed-out visitor to sign-in and so advertise it. It sets `speculate: 'none'` and `head: { robots: 'noindex' }`, so the browser never prefetches it and the sitemap leaves it out.

**Hosts.** A host-level 301 that keeps the path is an Alchemy `redirects` entry (`uiKitWorker({ domain })`). A host that needs another path (`family.` to `/trainers`) is served as an alias and redirected by the guard.

**Responses.** Every page a guard ran for, and every guard answer that isn't a render, is `Cache-Control: private, no-store`. A guard that throws, returns an Effect that dies, or returns something that isn't a `GuardAnswer` is a defect: the answer is a fixed 500 page (`Server error`, the kit's base headers, `Content-Security-Policy: default-src 'none'; base-uri 'none'; frame-ancestors 'none'`, `private, no-store`), the guarded page never renders and its module never loads, and `console.error` logs `[ui-kit guard] defect on <path>`.

**Page status.** `defineServerApp({ status })` maps a route to a probe of its primary record (the demo: `PlanDetail`). A missing record makes the page a 404 while it still renders (the plan `<Query>` shows `PlanNotFound`). A streamed page's status leaves with its shell, so the probe runs before render: one indexed D1 read. A failed probe answers 200, never a false 404.

## Sessions

The kit owns the `sessions` table by default (`@alecsibilia/ui-kit/migrations/0001-sessions.sql`, put first in the sessions database's assembled migrations); the app owns users and passes `createSessions({ resources, lookupUser, onEnded })`. The lookup is lazy: `locals.session` reads D1 only when a program reads `Session`, before an `auth: "required"` page renders or when a guard runs `input.session`, at most once per request. Expired sessions are deleted by the kit's hourly cron (from `sessions` in the resource declaration; batches of 500, up to 20 per run), and `onEnded` lets the app drop what belonged to them. The demo also rate-limits sign-in (`rateLimit` over a Workers Rate Limiting binding, 5 per 60 s per IP, failing with `RateLimited` before any write); that binding is approximate and per location.

**An app-owned table.** `sessions: { database: 'DB', schema: 'app' }` says the app's own migrations create `sessions`. The kit then applies no migration of its own anywhere (a stage D1, `vite dev`, `ui-kit preview`; `fakeD1({ migrations, sessionsSchema: 'app' })` in tests), and `uiKitWorker` accepts a looked-up sessions database from `use`. That is how an app binds a D1 another Worker owns:

```ts
d1: { DB: { migrations: '../api/migrations' } }, sessions: { database: 'DB', schema: 'app' }, // resources
use: prod ? { DB: Cloudflare.D1.Database.lookup({ name: 'shared' }) } : {}, // uiKitWorker
```

On `prod` the lookup is bound as given, never created, migrated, updated or deleted; other stages get a stage D1 migrated from that folder. At build and deploy (`uiKitWorker`, `uiKitApp`, `writeLocalConfig`) the kit checks the folder: it must exist, some `.sql` file in it must create `sessions` (any case, `IF NOT EXISTS` allowed, comments ignored), and the table, with any `ALTER TABLE sessions ADD COLUMN`, must have every column of the kit's `0001-sessions.sql`. Extra columns are fine. When a kit version adds a column, the check fails until the app adds its own migration; the kit never alters an app-owned table. Test your copy against the exported file.

## Email

Declare each sender once in `src/resources.ts`: `email: { EMAIL: { from: 'hello@example.com' } }`. `from` is a bare address or a display name and an address in angle brackets (`HeartGold <hello@example.com>`); `resourceProblems` refuses anything else. `/logic` has `isEmailAddress`, `senderAddress` and `senderName`.

- **Only `prod` sends.** `uiKitWorker` binds a `send_email` binding per sender on `prod` only (`allowedSenderAddresses`: the sender's address; no destination restriction). Previews, `vite dev` and `ui-kit preview` have none, so a send email binding is the one binding that may be absent.
- **`Mailer`.** Build `Mailer.layer({ resources, binding: 'EMAIL' })` once in `AppLayer`; it throws for a name `email` doesn't declare. `send({ to, subject, text, html? })` takes one bare address and fails with `EmailNotSent` otherwise (`to "nope" is not one email address.`). With the binding it sends; a rejected send fails with `EmailNotSent` (`email to "a@example.com" was not sent.`) and logs the reason, never putting it on the wire. Without it, `send` logs one block (`[ui-kit mail] EMAIL is not bound here (only prod sends), so this email was logged, not sent.`, then `to`, `subject` and the whole `text`) and succeeds. The mode comes from the binding, not from `IS_DEV`.
- **Tests:** `fakeMailer()` from `/test` gives `{ layer, sent, failNext }`.
- **The sending domain** is the owner's to onboard to Email Sending, with its DNS records, in the Cloudflare dashboard; the kit doesn't create it.

## One-time codes

`/server` has `oneTimeToken()` (32 random bytes, base64url: a sign-in link), `oneTimeCode()` (6 digits, uniform, by rejection sampling), `hashSecret({ secret, salt? })` (SHA-256 hex of `salt:secret`) and `secretsEqual({ a, b })` (constant time). A code has a million values, so it needs a firm cap on guesses: store only `hashSecret` of it, count failed attempts in a D1 column on its row, and let the app's verify mutation spend it after 5 failed attempts, in the same write. `rateLimit` is approximate and per location, so it is a second guard per IP, never the cap.

## File uploads

A player's file stays in the browser unless the app uploads it. `uploadFile({ file, mutation, accept, maxBytes, toMessage })` (a kit Command, `/logic`) takes a `DroppedFile` from `FileInput`, `DropZone`, `openFilePicker` or `fileDrop`, and a mutation whose server function takes the file as its one argument.

- `accept` lists file name suffixes (`['.dsv', '.sav']`, matched in any case); `maxBytes` is required, a whole number from 1 to 10,485,760. Anything else throws at the call.
- The browser checks the suffix, then the size, and sends nothing when either fails. Otherwise it calls the server function with the `File` (one-file form data). `invalidates` and `changesAccess` apply as for `ctx.mutate`. The model's state until `toMessage`'s Message is the pending state; there is no byte-level progress.
- `toMessage` gets the function's `Result`, or `FileTypeRefused` (`file "notes.txt" is not one of: .dsv, .sav.`), `FileTooLarge` (`file "big.dsv" is 2097152 bytes; the limit is 1048576.`), `FileNotFound` (the page was reloaded) or `Unexpected`.
- The server checks again: `decodeUpload({ accept, maxBytes })(raw)` (`/server`) gives `UploadedFile { name, size, bytes }` (`bytes` a `Uint8Array`), checking the type and size before reading. A non-file argument fails with `ValidationFailed`.
- The Worker answers 413 to a `/_server` POST whose `Content-Length` is over 10,551,296 bytes (the ceiling plus framing), before Solid reads it.
- Only an upload gets that far. Solid reads and decodes a body before any app code runs, so the Worker keeps Solid's 1 MiB bound for every other server-function call (a mutation, a sign-in, a no-JS form post): a larger body is a 413, by its `Content-Length` or, with none, by reading at most 1 MiB. An upload is Solid's one-`File` body, the one-file form data `uploadFile` sends.
- Uploads need JS; with JS off a page can't upload a file (an accepted limit).

## A shared local D1 file

`UI_KIT_D1_FILE_<binding>` (`UI_KIT_D1_FILE_DB`) holds the absolute path of an existing sqlite file. Only `vite dev` and `ui-kit preview` read it, never a deploy (a recorded owner exception: the path changes every run).

- That binding reads and writes the file, and the kit applies no migrations to it, not even `sessions`: the file's owner applies them all.
- If it is the sessions database, both check at start that the file has a `sessions` table with the kit's columns.
- The kit leaves the journal mode alone. The owning process sets `PRAGMA journal_mode = WAL` once (WAL is kept in the file), so both processes can read and write at once.
- A relative path, a missing file or a variable that names no declared D1 binding fails at start.

workerd can't open a file another process owns, so the tooling answers that binding's queries: `vite dev` in its own process, `ui-kit preview` from a server on 127.0.0.1. Preview runs the built Worker through a generated entry that gives its `fetch` and `scheduled`, and every Durable Object class, the file; `vite dev`'s Durable Object Worker does the same. The kit's runtime never reads it.

## Local pictures on a preview

`ui-kit preview` runs the production build under the production CSP, and `defineSecurity` takes only `https://` hosts, so a local media server (`http://127.0.0.1:5179`) can't be an `img` host. `ui-kit preview --media-origin http://127.0.0.1:5179` serves it from the preview's own origin instead: a `GET` or `HEAD` to `/_preview-media/<path>` is fetched from `<origin>/<path>` (the query kept, no cookie sent, `no-store`), so `img-src 'self'` allows it and the CSP is unchanged. The origin must be `http:` or `https:` on this machine (`127.0.0.1`, `localhost` or `[::1]`); anything else is refused. The app reads the path from the `UI_KIT_PREVIEW_MEDIA` var (`/_preview-media/`) and builds its picture URLs on it while the var is set.

Only `ui-kit preview` does this, in the entry it generates beside `.ui-kit/wrangler.json`: the built Worker, `_headers`, `prerender` and every deploy never see the path, the origin or the var.

## Hosting and costs

Measured in the spike on local workerd (not the edge: estimates against the budget, not bills). Re-measure with `ui-kit measure-cpu`.

| Cost | Driven by | Spike numbers |
| --- | --- | --- |
| CPU, warm `/` | Solid SSR, seroval, Effect per server call | ~3.5 to 6 ms |
| CPU, first request after isolate start | V8 compiling hundreds of functions on first call (not module evaluation) | ~20 ms |
| Worker requests | 1 per SSR page, 1 per browser read (edge hits too), 1 per WebSocket connect, 1 per hover prefetch | |
| Session lookup | 1 D1 read + SHA-256, only when the request needs the session | |
| JS on load (gzip) | Solid runtime + island chunks | `/` ~92 kB with 9+ islands, presence and client navigation; a page with no island 0 |
| Server bundle | `server.js` | ~670 kB raw, ~210 kB gzip |

**Why Workers Paid (owner, 2026-12-04).** Free allows 10 ms CPU per request; the cold first request is ~20 ms, which the docs call ordinary for SSR. A module-scope warm-up render cut it to ~11 ms, still over, and needed a fake copy of the service graph run on every isolate start: rejected. Paid gives 30 s CPU by default, 10 M requests and 30 M CPU-ms a month included (about 6 M SSR renders before CPU costs anything). Startup time stays 1 s on both plans.
