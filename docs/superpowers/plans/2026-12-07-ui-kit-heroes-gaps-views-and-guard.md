# UI kit gaps for the HeartGold website, plan 2 of 2: visuals and the route guard (K4, K5)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a kit app theme itself, draw pixel-art images, and decide a page request's answer (render, 404, 410, redirect, sign-in) before render from the session, route and host.

**Architecture:** K4 extends the token stylesheet (`src/ui/styles/tokens.css`), `DocumentShell` and #861's `Image`. K5 adds one optional `guard` to `defineServerApp`, run in `prepareAppRequest` (`src/worker/server-app.ts`) after the `auth: "required"` redirect and before the status probes, so the Worker and `vite dev` answer alike. Plan 1 (`2026-12-07-ui-kit-heroes-gaps.md`) has Tasks 1 to 6; task numbers continue here.

**Tech Stack:** Bun, TypeScript 7, Effect 4, Solid 2.

**Spec:** `docs/superpowers/specs/2026-12-07-ui-kit-heroes-gaps-design.md`. Read spec #852 and its tickets #853, #856, #857, #861 too.

## Global Constraints

- Plan 1's Global Constraints apply here word for word (repo docs first, one PR and one `@alecsibilia/ui-kit` changeset per ticket, the commit command, the four checks, the coding rules, no private paths, guides updated in the same PR).
- Ticket order: Tasks 7, 10 can start now. Task 8 waits for #853 and #856; Task 9 for #861; Task 11 for #853 (both change `defineServerApp` in `src/worker/server-app.ts`) and for Task 10.

## Review Focus

1. **An open redirect.** A guard's `Redirect` to `//evil.example` or `https:evil` must fail, never answer. Pinned in Task 10.
2. **A guard that crashes.** A defect in the guard must answer 500 and never render the page it was guarding (an admin page must not leak). Pinned in Task 11.
3. **A cached personal answer.** Every guard answer carries `Cache-Control: private, no-store`, so a redirect made from one visitor's session is never served to another. Pinned in Task 11.
4. **A forged theme cookie.** Any `ui_theme` value but `light` or `dark` renders no `data-theme`. Pinned in Task 7.
5. **An unknown path skipping the guard.** A path that matches no route (an old personal link) must still reach the guard, so it can answer 410 or 301. Pinned in Task 11.

---

## K4: app visuals (on top of #856 and #861)

### Task 7: theme tokens, light and dark, and the `ui_theme` cookie

**Files:**
- Modify: `packages/ui-kit/src/ui/styles/tokens.css`, `packages/ui-kit/src/ui/components/layout.tsx` (`DocumentShell`), `packages/ui-kit/src/server/index.ts`
- Create: `packages/ui-kit/src/server/theme-cookie.ts`, its test; `packages/ui-kit/docs/ui-kit-theme.md` (guides ship in the package; `docs/guides/` holds only "Moved" stubs); `packages/ui-kit/src/ui/tokens.test.ts`
- Demo: a light/dark switch on one demo page through a mutation that sets the cookie

**Interfaces:**
- Produces: `themeCookie({ url, theme }: { url: URL; theme: 'light' | 'dark' | 'system' }): string` (a `Set-Cookie` value; `'system'` clears; `Path=/; SameSite=Lax; Secure` like the session cookie spec, not `HttpOnly`, a year's `Max-Age`); `themeOfCookieHeader(header: string | null): 'light' | 'dark' | undefined`; the public token list in `ui-kit-theme.md`; new token `--font-display`.

- [ ] **Step 1: Write the failing tests:**
  - `themeOfCookieHeader reads light and dark only` → `'ui_theme=light'` → `'light'`; `'ui_theme=blue'` → `undefined`; `'ui_theme=dark"><script>'` → `undefined`.
  - `themeCookie for system clears the cookie` → contains `Max-Age=0`.
  - `DocumentShell writes data-theme from the request cookie` (`renderHtml` from #857 if merged, else the existing server-render probe) → `<html lang="en" data-theme="light">`; no cookie → no `data-theme`.
  - `every public token is in tokens.css and the guide` (`tokens.test.ts`: parses `--name` declarations in `tokens.css` and the guide's table; the two sets are equal, and both schemes define every color token).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. `tokens.css`: today's values become the dark scheme; add a light scheme; `:root` picks by `prefers-color-scheme`; `html[data-theme="light"|"dark"]` forces one. `DocumentShell` reads the cookie with Solid's `getRequestEvent()` on the server only.
- [ ] **Step 4:** Run the kit's and the demo's tests → PASS.
- [ ] **Step 5:** Guides: `ui-kit-theme.md` (the token table, the schemes, the cookie); the rules guide links it. Changeset. Commit.

### Task 8: the app's `src/theme.css`

**Files:**
- Modify: `packages/ui-kit/src/build/check.ts` (`checkApp`), the plugin's `layer-placement` known root files, `packages/ui-kit/scripts/check-structure.ts` if it lists root files
- Test: `packages/ui-kit/src/build/check.test.ts`, the plugin's rule fixtures
- Demo: `packages/ui-kit-demo/src/theme.css` overriding `--accent` and adding `--app-brand`, imported in `src/document.tsx`
- Docs: `ui-kit-theme.md`, `ui-kit-structure.md`

**Interfaces:**
- Consumes: Task 7's token list; #853's `src/security.ts` (`cspHosts.style`, `cspHosts.font`); #856's app token stylesheet (this task names it `src/theme.css` and #856's guide wording is updated to match).
- Produces: `themeProblems({ css, publicTokens, styleHosts, fontHosts }): string[]` in `check.ts`.

- [ ] **Step 1: Write the failing tests:**
  - `themeProblems accepts kit tokens, --app-* tokens and @font-face` → `[]`.
  - `themeProblems rejects an unknown kit-looking token` → `src/theme.css sets --accnt, which is neither a kit token nor --app-*.`
  - `themeProblems rejects a rule that isn't custom properties` (`.card { color: red }`) → `src/theme.css may hold only custom properties, @font-face and @import; found ".card".`
  - `themeProblems rejects an @import from an unapproved host` → `src/theme.css imports https://fonts.example.com/x.css, which isn't in the app's style hosts (src/security.ts).`
  - `checkApp fails when a file other than src/document.tsx imports src/theme.css` → `src/theme.css is imported only by src/document.tsx; found in <file>.`
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement (a small declaration scanner over the CSS text; no new dependency).
- [ ] **Step 4:** Run the kit, plugin and demo tests and `bun run lint` → PASS.
- [ ] **Step 5:** Changeset. Commit.

### Task 9: `Image` for pixel art and eager loading

**Files:**
- Modify: #861's `Image` in `packages/ui-kit/src/ui/components/`, `components.css`
- Test: #861's `Image` tests

**Interfaces:**
- Consumes: #861's `Image` (`src`, `width`, `height`, `alt` required).
- Produces: `pixelated?: boolean` (adds class `ui-image--pixelated`, `image-rendering: pixelated`), `loading?: 'lazy' | 'eager'` (default `'lazy'`), `decoding="async"` always.

- [ ] **Step 1: Write the failing tests:** `Image pixelated adds the pixelated class`; `Image loads lazily by default`; `Image loading eager renders loading="eager"`; `Image never renders a style attribute`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Changeset. Commit.


## K5: a route guard before render

Nothing in #852 or #853 to #871 covers this (#852 rules out raw HTTP routes, which this is not: the guard only answers page requests). Today `prepareAppRequest` answers a page request only by the `auth: "required"` 303 or a status probe's 200/404 from route params, with no session and no host.

### Task 10: guard answers and the pure decision

**Files:**
- Create: `packages/ui-kit/src/worker/guard.ts`, `packages/ui-kit/src/worker/guard.test.ts`
- Modify: `packages/ui-kit/src/server/index.ts` (re-export the answers and types)

**Interfaces:**
- Produces, from `/server`:
  - `GuardAnswer = { _tag: 'Render'; status: 200 | 410 } | { _tag: 'NotFound' } | { _tag: 'Redirect'; to: string; status: 301 | 302 | 303 | 307 | 308 } | { _tag: 'SignIn' }`, with constructors `Guard.render({ status? })` (default 200), `Guard.notFound()`, `Guard.redirect({ to, status })`, `Guard.signIn()`.
  - `GuardInput = { url: URL; method: string; route: { _tag: 'Page'; tag: string; params: Readonly<Record<string, string>> } | { _tag: 'NoRoute' }; session: SessionState }` (`url.host` is the request host).
  - `ServerGuard<R> = (input: GuardInput) => Effect.Effect<GuardAnswer, never, R>`.
- Produces, internal: `guardOutcome({ answer, url, signInLocation }): { _tag: 'Respond'; response: Response } | { _tag: 'Render'; status: 200 | 410; page: 'matched' } | { _tag: 'Render'; status: 404; page: 'notFound' }`.

- [ ] **Step 1: Write the failing tests:**
  - `Redirect 301 to a path answers 301 with Location on this origin` → `to: '/trainers/abc'` on `https://next.example.com/t/9` gives status 301, `Location: https://next.example.com/trainers/abc`.
  - `Redirect to an absolute https URL keeps it` → `to: 'https://example.com/trainers'` gives that `Location` (the `next.` handoff).
  - `Redirect refuses an open redirect` → `to: '//evil.example'`, `'https:evil'`, `'javascript:x'` and `'http://example.com'` each throw `guard: redirect target "<to>" must be a path starting with one "/" or an https:// URL.`
  - `SignIn answers 303 to the sign-in location with next` (the same `signInLocation` the `auth: "required"` redirect uses).
  - `NotFound renders the table's NotFound page with 404`; `Render 410 renders the matched page with 410`.
  - Every `Respond` carries `Cache-Control: private, no-store`.
- [ ] **Step 2:** `bun test packages/ui-kit/src/worker/guard.test.ts` → FAIL.
- [ ] **Step 3:** Implement. A 3xx body is empty.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Changeset. Commit.

### Task 11: `defineServerApp({ guard })`, wired before render

**Files:**
- Modify: `packages/ui-kit/src/worker/server-app.ts` (`ServerApp.guard?: ServerGuard<R | CallServices>`, `prepareAppRequest`, `PreparedRequest.status` widened to `200 | 404 | 410`), `packages/ui-kit/src/worker/create-worker.ts` (render the NotFound page for `page: 'notFound'`, set 410), `packages/ui-kit/src/vite/dev-middleware.ts` if it sets status itself
- Test: `packages/ui-kit/src/worker/server-app.test.ts`, `packages/ui-kit/src/worker/create-worker.test.ts`
- Docs: `packages/ui-kit/docs/ui-kit-architecture.md` (a "Before render: auth, guard, status" section in that order), `ui-kit-rules.md` (the app owns the decision; the kit gives the hook, the session and the request), README `/server` row
- Demo: one demo route guarded (an old path that 301s to its new one), with a test

**Interfaces:**
- Consumes: Task 10's types and `guardOutcome`.
- Produces: the order in `prepareAppRequest`: classify → session prelude and `auth: "required"` 303 → guard (page kinds `Page` and `NotFoundPage` only; never static files or server functions) → status probe (skipped unless the guard said `Render` 200).

- [ ] **Step 1: Write the failing tests** (in `server-app.test.ts`, through `prepareAppRequest` with a fake app):
  - `the guard sees the signed-in user id` → with a valid session cookie, the guard's `input.session` is `SignedIn` with that `user_id`; with none, `SignedOut`, and no D1 read happened.
  - `the guard sees the host` → a request to `https://family.example.com/` reaches the guard with `url.host === 'family.example.com'`, and `Guard.redirect({ to: '/trainers', status: 301 })` gives 301 `Location: https://family.example.com/trainers`.
  - `an unknown path reaches the guard as NoRoute` → `/p/old-token` with `Guard.render({ status: 410 })` gives the NotFound page with status 410 (create-worker test reads the status).
  - `Guard.notFound hides a matched page` → `/admin` for a signed-in non-admin renders the NotFound page, 404, and the admin page never rendered.
  - `auth required still runs first` → signed out on an `auth: "required"` route gives the 303 and the guard was not called.
  - `the status probe runs only after Render 200` → after `NotFound` or a redirect, the probe was not called.
  - `a guard defect answers 500 and renders nothing` → the guard dies; status 500, `Cache-Control: private, no-store`, the page module never loaded.
  - `server functions and static files skip the guard` → guard call count 0.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. The guard runs with `app.runner.runWithEnv` and the prelude's resolved session provided as the `Session` service; with no `guard` the session stays lazy (no new D1 read).
- [ ] **Step 4:** Run the kit and demo tests (`vite dev` parity is covered because the dev middleware calls `prepareAppRequest`) → PASS.
- [ ] **Step 5:** Docs as listed. Changeset. Commit.

## After the last task

- [ ] The owner merges the Version PR, which publishes a kit alpha. heartgold-plus's Part 1 needs Tasks 10 and 11 (admin pages, sign-in); its Part 3 needs Tasks 7 to 9; its Part 4 uses Task 11 for old ids, old links and hosts.
