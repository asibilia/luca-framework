# Content Security Policy needs of real kit apps

Research note, 2026-12-06, for ticket #840 (map #834, "UI kit gaps for the
armory move"). It answers: what CSP directives and values do real kit apps need
beyond script and connect hosts? Facts with citations only. The builder's
design is decided in #841.

Local context read (not cited as authority, just to say what exists):

- The kit's builder: `packages/ui-kit/src/worker/security.ts`
  (`contentSecurityPolicy`, `CspHosts`), used by `worker/create-worker.ts`
  (SSR pages, nonce policy) and `build/prerender.ts` (prerendered pages, hash
  policy, written to `_headers`).
- The armory's CSP: `packages/armory/src/security.ts` and
  `packages/armory/public/_headers` in the turbo repo. The browser sim it runs
  is `packages/sim/src/{loader,pool,worker}.js|ts` in the same repo.

## TL;DR

- **The kit's builder can express only script and connect hosts.** Its
  `img-src` is fixed at `'self' data:`, its `style-src` has no host list, and
  it writes no `worker-src` and no `'wasm-unsafe-eval'`. The armory needs all
  of these: an image host, a stylesheet host, `'wasm-unsafe-eval'`, a
  `wss:` connect host, and a worker rule.
- **A dedicated worker loaded from a URL has its own CSP**, taken from the
  worker script's response headers, not the page's. A `blob:` worker inherits
  the page's CSP. Chrome only got this right in Chrome 97; Safari's behaviour
  for URL workers is not confirmed by a primary source.
- **`'wasm-unsafe-eval'` must be in the CSP of the realm that compiles the
  WASM.** Main thread: the page's `script-src`. A URL worker: the worker
  script's own response CSP (or that response carries no CSP at all). A
  `blob:` worker: the page's `script-src`, since it inherits.
- **Who may start a worker is the page's `worker-src`** (falling back to
  `child-src`, then `script-src`, then `default-src`). The kit sets none, so
  today it falls back to `script-src 'self' …`: a same-origin worker URL
  passes, `blob:` workers are blocked, and nonces and hashes never help (worker
  requests carry no nonce).
- **Solid's client-side `style` updates are not blocked by CSP** (it writes
  through the CSSOM). Server-rendered `style="…"` attributes are, unless
  `style-src-attr` (or `style-src`) allows them. The kit already handles this.
- **On Workers static assets, only `_headers` can put a CSP on static files**
  (like a worker script or an extra folder of files); Worker-generated
  responses need the header set in code. Two matching `_headers` rules for the
  same header are joined with a comma, which for CSP means two policies that
  must both pass. Limits: 100 rules, 2,000 characters a line.

## 1. `img-src`

- Scope: `img-src` "specifies valid sources of images and favicons"
  ([MDN img-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/img-src)).
  In CSP3 every request whose destination is `"image"` maps to `img-src`
  ([CSP3 §6.8.1, effective directive for a request](https://www.w3.org/TR/CSP3/#effective-directive-for-a-request)),
  so CSS `url()` images are covered as well as `<img>`.
- `data:` is needed whenever Vite inlines small assets: "By default, during
  build, Vite inlines small assets as data URIs. Allowing `data:` for related
  directives (e.g. `img-src`, `font-src`), or, disabling it by setting
  `build.assetsInlineLimit: 0` is necessary"
  ([Vite features: CSP](https://vite.dev/guide/features#content-security-policy-csp)).
  This applies to `font-src` too, which the kit sets to `'self'` only.
- `blob:` is needed only if the app shows object URLs (for example
  `URL.createObjectURL` of a canvas export) as images. The armory's policy does
  not list it.
- What the armory sends: `img-src 'self' data: https://wow.zamimg.com`
  (turbo `packages/armory/src/security.ts`). The kit's builder has no way to
  add `https://wow.zamimg.com`: `img-src 'self' data:` is a fixed string in
  `contentSecurityPolicy`.
- Support: universal (Chrome 25, Firefox 23, Safari 7, [MDN BCD](https://github.com/mdn/browser-compat-data/blob/main/http/headers/Content-Security-Policy.json); "MDN BCD" below means this file).

## 2. `style-src`, inline styles and Solid

**What CSP governs.** `style-src` governs stylesheet requests (`<link>`,
`@import`, `Link` header) and inline `<style>` blocks; an inline block runs
only if every policy allows inline style by `'unsafe-inline'`, a nonce or a
hash ([CSP3 §6.1.13](https://www.w3.org/TR/CSP3/#directive-style-src)).
`style-src-attr` governs `style` attributes
([CSP3 §6.1.15](https://www.w3.org/TR/CSP3/#directive-style-src-attr)). Both
an HTML `style="…"` attribute and `setAttribute("style", …)` are blocked, but
"styles properties that are set directly on the element's `style` property
will not be blocked"
([MDN style-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/style-src),
[MDN style-src-attr](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/style-src-attr)).

**CSSOM and `'unsafe-eval'`.** CSP3 says `insertRule` and `cssText` setters
are gated on `'unsafe-eval'` (CSP3 §6.1.13, item 4), but MDN notes "no browser
currently blocks these methods, so there is no need to apply `unsafe-eval`"
(MDN style-src). Constructed stylesheets (`adoptedStyleSheets`) are not covered
either way; the kit's code editor relies on that
(`packages/ui-kit/src/ui/code-editor/index.tsx`).

**Solid 2 (`@solidjs/web` 2.0.4, the kit's installed version):**

- Client: the `style` prop is applied by `style()` in `dist/web.js` through
  `node.style.setProperty`, `removeProperty` and `node.style.cssText`. All of
  these are CSSOM writes, so CSP does not block them (per MDN above).
- Server: `ssrStyle()` in `dist/server.js` serialises the `style` prop into a
  `style="…"` attribute in the HTML. That attribute is governed by
  `style-src-attr`, falling back to `style-src`. Solid skips the client write
  while hydrating (`if (isHydrating(node)) return`), so the server attribute
  is what applies.
- Client templates: Solid builds DOM from compiled HTML strings through
  `template.innerHTML` (`create()` in `dist/web.js`). A static `style="…"`
  attribute in a JSX template is therefore parsed from HTML and is governed by
  `style-src-attr` too.
- So an app with any `style` prop needs `style-src-attr 'unsafe-inline'` (nonces
  and hashes do not apply to attributes without `'unsafe-hashes'`), which the
  kit's nonce policy already sets. The kit's hash policy for prerendered pages
  uses `style-src 'self' 'unsafe-inline'`, which covers attributes as well.

**Hosts.** The armory loads styles from a third party:
`style-src 'self' 'unsafe-inline' https://wow.zamimg.com`. The kit's builder
cannot add a style host.

Support is in §6. A browser that ignores `style-src-attr` or `style-src-elem`
falls back to `style-src`, so `style-src` must stay valid on its own.

## 3. `worker-src`, and how CSP applies to workers

### 3.1 Who may start a worker (the page's policy)

- `worker-src` "restricts the URLs which may be loaded as a `Worker`,
  `SharedWorker`, or `ServiceWorker`"
  ([CSP3 §6.2.2](https://www.w3.org/TR/CSP3/#directive-worker-src)). Its
  fallback list is `worker-src`, `child-src`, `script-src`, `default-src`
  ([CSP3 §6.8.3](https://www.w3.org/TR/CSP3/#directive-fallback-list)).
  `script-src-elem` is not in it (CSP3 §6.1.11).
- Worker scripts are fetched with an empty nonce: "Let options be a script
  fetch options whose cryptographic nonce is the empty string"
  ([HTML, fetch a worklet/module worker script graph](https://html.spec.whatwg.org/multipage/webappapis.html#fetch-a-worklet/module-worker-script-graph)).
  So a `script-src` nonce or hash never authorises a worker; the URL has to
  match a source (`'self'`, a host, `blob:`).
- With the kit's current policy (no `worker-src`), `new Worker("/x.js")` falls
  back to `script-src 'self' …` and is allowed; `new Worker(blobUrl)` is
  blocked, because `blob:` is not in `script-src`.

### 3.2 Which policy runs inside the worker

- The worker's policy container comes from its own script response, except
  for local URLs: "If workerGlobalScope's url is local but its scheme is not
  `blob`", clone the owner's policy container; "Otherwise, set
  workerGlobalScope's policy container to the result of creating a policy
  container from a fetch response"
  ([HTML, initialize a worker global scope's policy container](https://html.spec.whatwg.org/multipage/browsers.html#initialize-worker-policy-container)).
  And for a response whose URL scheme is `blob`, that algorithm returns "a
  clone of response's URL's blob URL entry's environment's policy container",
  that is, the CSP of the document that made the blob URL
  ([HTML, creating a policy container from a fetch response](https://html.spec.whatwg.org/multipage/browsers.html#creating-a-policy-container-from-a-fetch-response)).
  Otherwise the CSP list is parsed from the response's own headers.
- MDN says the same in plain words: workers "are, in general, not governed by
  the content security policy of the document … To specify a content security
  policy for the worker, set a Content-Security-Policy response header for the
  request which delivered the worker script itself. The exception to this is
  if the worker script's origin is a globally unique identifier (for example,
  if its URL has a scheme of data or blob). In this case, the worker does
  inherit the CSP"
  ([MDN, Using web workers § Content security policy](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers#content_security_policy)).
- Consequence: a same-origin worker script served with **no** CSP header runs
  unrestricted (it can `eval`, compile WASM, fetch anywhere), whatever the page
  says.

### 3.3 Module workers vs classic workers

- `new Worker(url, { type: "module" })` fetches the worker's module graph with
  the **owner page** as fetch client and destination `"worker"` (HTML, run a
  worker, step "Obtain script": "Fetch a module worker script graph given url,
  outside settings, destination, …"; and "fetch the descendants of and link"
  carries the same fetchClient and destination,
  [HTML](https://html.spec.whatwg.org/multipage/webappapis.html#fetch-the-descendants-of-and-link-a-module-script)).
  Destination `"worker"` maps to `worker-src` (CSP3 §6.8.1). So, per spec, the
  module worker's **static imports** are checked against the page's
  `worker-src`, not the worker's own policy.
- A classic worker's `importScripts()` and any worker's dynamic `import()` are
  fetched by the worker itself with destination `"script"`, so the worker's own
  `script-src` applies. (The armory's sim worker is classic and calls
  `importScripts(wasm_exec.js)`.)
- Vite: `new Worker(new URL("./w.js", import.meta.url), { type: "module" })`
  is emitted as a separate same-origin chunk; `?worker&inline` inlines the
  worker "as base64 strings" ([Vite features: Web Workers](https://vite.dev/guide/features#web-workers)),
  and Vite's inline-worker code turns it into a `blob:` URL at run time
  (`createObjectURL` in Vite 8's `dist/node/chunks/node.js`). An inline worker
  therefore needs `worker-src blob:` and inherits the page's CSP.
- The armory's sim (turbo `packages/sim/src/pool.ts`) starts
  `new Worker(new URL("worker.js", root))`: a classic, same-origin URL worker
  under `/sim/`. No `blob:` worker appears in the sim or the armory page code,
  so the `blob:` in the armory's `worker-src 'self' blob:` looks unused
  (observation from the code, not verified in a browser).

### 3.4 Support

Support is in §6. Chrome Status links a WebKit position that is not publicly
readable (403). WebKit's own test names
(`worker-blob-inherits-csp`, `worker-inherits-blocks-xhr`, seen in bug 235260)
show WebKit tests inheritance, but no primary source found here states which
policy Safari applies to a same-origin URL worker. Until checked in Safari, the
safe assumption is "either policy may apply", so whatever the worker does should
be allowed by both the page's CSP and the worker script's own CSP.

## 4. `'wasm-unsafe-eval'`, and where it must be set

- The gate: WebAssembly's `HostEnsureCanCompileWasmBytes()` is implemented by
  CSP as "EnsureCSPDoesNotBlockWasmByteCompilation(realm)", which takes the
  **realm's global object's** CSP list and, for each policy, reads
  `script-src` (else `default-src`); if that list has neither `'unsafe-eval'`
  nor `'wasm-unsafe-eval'`, compilation throws `WebAssembly.CompileError`
  ([CSP3 §4.5.1](https://www.w3.org/TR/CSP3/#can-compile-wasm-bytes)). It
  reads `script-src`, never `script-src-elem` or `worker-src`.
- Gated calls: `new WebAssembly.Module()`, `WebAssembly.compile()`,
  `compileStreaming()`, `instantiate()`, `instantiateStreaming()`
  ([CSP3 §6.1.10, item 5](https://www.w3.org/TR/CSP3/#directive-script-src)).
  `'wasm-unsafe-eval'` "only permits WebAssembly and does not affect
  JavaScript" (same section). MDN: "If a page has a CSP header and
  `'wasm-unsafe-eval'` isn't specified in the `script-src` directive,
  WebAssembly is blocked"
  ([MDN script-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src#wasm-unsafe-eval)).
- So, where WASM is compiled decides which header needs the keyword:

  | Where the bytes are compiled | Policy that is checked | Where to put `'wasm-unsafe-eval'` |
  | --- | --- | --- |
  | Main thread | The page's CSP | Page `script-src` (or `default-src` if no `script-src`) |
  | Same-origin URL worker (classic or module) | The worker script response's CSP (§3.2) | That response's `script-src`, or send that response with no CSP |
  | `blob:` worker | Inherited page CSP | Page `script-src` |

- The armory does both: `loader.ts` calls `WebAssembly.compile(bytes)` on the
  main thread and posts the `Module` to each worker, and `worker.js` falls back
  to compiling the bytes itself when a runtime can't post a module
  (`need-bytes`). So the page CSP needs the keyword, and the worker script's
  response must either carry no CSP or one that has it. The armory's `_headers`
  rule `/*` gives `worker.js` the same full policy, which has it.
- Open point: the normative hook (§4.5.1) runs on byte compilation;
  `WebAssembly.instantiate(module)` with an already compiled `Module` compiles
  no bytes, but §6.1.10 lists `instantiate()` as gated. Whether a browser blocks
  instantiating a posted `Module` in a worker whose CSP lacks the keyword was
  not verified. Putting the keyword in every policy that covers a realm running
  WASM avoids depending on the answer.
- Support is in §6. Older browsers need `'unsafe-eval'`, which also
  re-enables JavaScript `eval`.

## 5. Static assets from a sub-path on Workers

- **A folder under the asset root** (what the armory does: the sim's files are
  copied to `build/client/sim/` and served at `/sim/…`, turbo
  `packages/armory/vite-plugin-sim.ts`) needs nothing special: static assets
  are served by path. Header rules for them go in `_headers` with that path,
  for example `/sim/*`.
- **The whole app on a sub-path**: `assets.base_path` "serve[s] static assets
  from a URL subpath. The files remain at the root of `assets.directory`"
  (Wrangler 4.148.0 or later). "Paths in `_headers`, `_redirects`, and
  `assets.run_worker_first` use the public URL path", the Worker's routes must
  include the base path, and with the Cloudflare Vite plugin Vite's `base` must
  match
  ([Cloudflare: Serving a subdirectory](https://developers.cloudflare.com/workers/static-assets/routing/advanced/serving-a-subdirectory/)).
- **Headers on static assets only come from `_headers`**: "Custom headers
  defined in the `_headers` file are not applied to responses generated by your
  Worker code … If you use a server-side rendered (SSR) framework, have
  configured `assets.run_worker_first`, or otherwise use a Worker script, you
  will likely need to attach any custom headers … directly within that Worker
  script"
  ([Cloudflare: Headers](https://developers.cloudflare.com/workers/static-assets/headers/)).
  So the CSP of a worker script served as a static asset (§3.2, §4) is set by
  `_headers`, and the CSP of an SSR page by the Worker.
- **Multiple matching rules are joined**: "An incoming request which matches
  multiple rules' URL patterns will inherit all rules' headers … If a header is
  applied twice in the `_headers` file, the values are joined with a comma
  separator" (Cloudflare: Headers). A comma-separated CSP header is a CSP
  *list* ([CSP3 §2.2, serialized CSP list](https://www.w3.org/TR/CSP3/#serialized-csp-list)),
  and every policy in it is enforced, so the effective result is the
  intersection. A `/*` CSP plus a per-page CSP makes both apply. To replace a
  header for a narrower path, detach it first (`! Content-Security-Policy`),
  in a rule placed after the broader one (same page). Cloudflare adds no CSP to
static assets by default.
- **Limits**: "You may define up to 100 header rules. Each line in the
  `_headers` file has a 2,000 character limit" (same page). The kit's
  `prerender` writes 4 fixed rules plus one CSP rule per prerendered page, and
  each page's CSP (with its script hashes and hosts) is a single line.
## 6. Browser support gaps, in one place

| Item | Gap | Source |
| --- | --- | --- |
| `worker-src` | Safari before 15.5 ignores it ("Unrecognized … directive") and uses `child-src`, then `script-src` | MDN BCD, [WebKit bug 235260](https://bugs.webkit.org/show_bug.cgi?id=235260) |
| Worker's own CSP | Chrome before 97 applied the page's CSP to dedicated workers; Firefox ships it; Safari's behaviour is not confirmed | [Chrome Status 5715844005888000](https://www.chromestatus.com/feature/5715844005888000) |
| `'wasm-unsafe-eval'` | Needs Chrome 97, Firefox 102, Safari 16 | MDN BCD |
| Module workers | Chrome 80, Firefox 114, Safari 15 | [MDN BCD api/Worker](https://github.com/mdn/browser-compat-data/blob/main/api/Worker.json) |
| `style-src-attr` | Chrome 75, Firefox 108, Safari 15.4 | MDN BCD |
| `style-src-elem` | Safari only from 26.2 (parsed with no effect 15.4–26.1) | MDN BCD, WebKit bug 276931 |
| CSSOM `cssText`/`insertRule` | Spec gates them on `'unsafe-eval'`; no browser does | CSP3 §6.1.13, MDN style-src |

## What the builder must be able to express

Facts the design in #841 has to cover. Not a design.

1. **Host lists for more directives**: at least `img-src` and `style-src`
   (the armory's image and stylesheet host), and likely `font-src`, beside
   today's `script` and `connect`. `connect-src` must accept `wss:` hosts.
2. **`'wasm-unsafe-eval'` in `script-src`**, as an opt-in for apps that run
   WASM, on both nonce (SSR) and hash (prerendered) policies.
3. **A `worker-src` directive** with `'self'` and, opt-in, `blob:` (needed for
   Vite `?worker&inline` and other blob workers). Without it, the fallback is
   `script-src`, and the opt-ins for workers leak into `script-src`.
4. **A CSP for static worker scripts**: a `_headers` rule for the path the
   worker is served from (for example `/sim/*` or `/assets/*`) whose
   `script-src`, `connect-src` and `'wasm-unsafe-eval'` cover what the worker
   does, or a deliberate "no CSP" on it. It must not stack with another CSP
   rule by accident (comma-joined rules both enforce).
5. **Paths that include an `assets.base_path`**, for `_headers` rules, if an
   app is mounted on a sub-path.
6. **`data:` (and opt-in `blob:`) for `img-src` and `font-src`**, matching
   Vite's asset inlining.
7. **A size budget**: each CSP is one `_headers` line (2,000 characters) and
   each prerendered page uses one of 100 rules.
8. **Keep `style-src-attr 'unsafe-inline'` (or equivalent)** for Solid's
   server-rendered `style` attributes, and keep `style-src` valid alone for
   browsers that ignore the `-attr`/`-elem` split.
