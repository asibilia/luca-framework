/**
 * Security headers for the Worker's responses and the prerendered pages'
 * `_headers`. Pure functions: `createWorker` and `ui-kit prerender` share
 * them.
 */

import {
    CSP_HOST_LISTS,
    DEFAULT_SECURITY,
    type CspHostList,
    type CspHosts,
    type SecurityTable,
} from '../logic/security.ts'

export type { CspHosts } from '../logic/security.ts'

/** Every host list, filled in. */
export type ResolvedCspHosts = Required<CspHosts>

/**
 * Cloudflare Web Analytics (the beacon script and where it reports): the
 * only third party by default. An app's `src/security.ts` lists any other
 * host, added to these, and only with the owner's approval.
 */
export const DEFAULT_CSP_HOSTS: ResolvedCspHosts = {
    script: ['https://static.cloudflareinsights.com'],
    connect: ['https://cloudflareinsights.com'],
    img: [],
    style: [],
    font: [],
    frame: [],
}

/** The security table's host lists added to the kit defaults. */
export function cspHostsOf(security: SecurityTable): ResolvedCspHosts {
    const merged = (list: CspHostList) => [
        ...new Set([
            ...DEFAULT_CSP_HOSTS[list],
            ...(security.cspHosts[list] ?? []),
        ]),
    ]
    const hosts: Record<CspHostList, readonly string[]> = {
        ...DEFAULT_CSP_HOSTS,
    }
    for (const list of CSP_HOST_LISTS) hosts[list] = merged(list)
    return hosts
}

/** The asset file a prerendered path is written to (`/docs` → `docs.html`). */
export function prerenderedFile(path: string): string {
    return `${path.slice(1)}.html`
}

/** A fresh base64 nonce (128 bits) for one request's CSP. */
export function makeNonce(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    return btoa(binary)
}

/** What a page's inline scripts and styles are allowed by. */
export type InlinePolicy =
    /** A per-request SSR page: one nonce for `<script>` and `<style>`. */
    | { readonly _tag: 'Nonce'; readonly nonce: string }
    /**
     * A prerendered page: its inline scripts' hashes. Styles there are
     * `'unsafe-inline'`: CodeMirror injects `<style>` elements on
     * a prerendered page and a static page has no nonce to give it.
     */
    | { readonly _tag: 'Hashes'; readonly scriptHashes: readonly string[] }

/**
 * The CSP for one page. Never `'unsafe-inline'` for scripts. On SSR pages
 * `style-src` takes the nonce and `style-src-attr 'unsafe-inline'` allows
 * the UI kit's `style` attributes (live cursor positions), which nonces and
 * hashes can't cover.
 *
 * `security` is the app's table (`src/security.ts`; default: the kit's):
 * its host lists are added to the kit defaults, `wasm` adds
 * `'wasm-unsafe-eval'` to `script-src` and `blobWorkers` adds `blob:` to
 * `worker-src`.
 */
export function contentSecurityPolicy({
    policy,
    security = DEFAULT_SECURITY,
}: {
    readonly policy: InlinePolicy
    readonly security?: SecurityTable
}): string {
    const hosts = cspHostsOf(security)
    const scriptSources =
        policy._tag === 'Nonce'
            ? [`'nonce-${policy.nonce}'`]
            : policy.scriptHashes
    const styleDirectives =
        policy._tag === 'Nonce'
            ? [
                  [
                      "style-src 'self'",
                      `'nonce-${policy.nonce}'`,
                      ...hosts.style,
                  ].join(' '),
                  "style-src-attr 'unsafe-inline'",
              ]
            : [["style-src 'self' 'unsafe-inline'", ...hosts.style].join(' ')]
    return [
        "default-src 'self'",
        "base-uri 'none'",
        "object-src 'none'",
        "frame-ancestors 'none'",
        "form-action 'self'",
        [
            "script-src 'self'",
            ...scriptSources,
            ...(security.wasm ? ["'wasm-unsafe-eval'"] : []),
            ...hosts.script,
        ].join(' '),
        ...styleDirectives,
        ["img-src 'self' data:", ...hosts.img].join(' '),
        ["font-src 'self' data:", ...hosts.font].join(' '),
        ["connect-src 'self'", ...hosts.connect].join(' '),
        ...(hosts.frame.length > 0
            ? [["frame-src 'self'", ...hosts.frame].join(' ')]
            : []),
        security.blobWorkers ? "worker-src 'self' blob:" : "worker-src 'self'",
    ].join('; ')
}

/**
 * The CSP for a worker script the browser-task table declares (its own
 * `_headers` rule): its own scripts only, `'wasm-unsafe-eval'` when the
 * worker compiles WebAssembly, and the app's `connect` hosts.
 */
export function workerScriptPolicy({
    security = DEFAULT_SECURITY,
    wasm,
}: {
    readonly security?: SecurityTable
    readonly wasm: boolean
}): string {
    return [
        "default-src 'self'",
        "base-uri 'none'",
        "object-src 'none'",
        ["script-src 'self'", ...(wasm ? ["'wasm-unsafe-eval'"] : [])].join(
            ' '
        ),
        ["connect-src 'self'", ...cspHostsOf(security).connect].join(' '),
    ].join('; ')
}

/** Cloudflare's `_headers` limits (over the whole written file). */
export const HEADERS_LIMITS = { lineLength: 2000, rules: 100 } as const

/** A `_headers` rule's URL line: not indented, not blank, not a comment. */
function isRuleLine(line: string): boolean {
    return line.trim() !== '' && !/^\s/.test(line) && !line.startsWith('#')
}

/**
 * Fails when the app's own `_headers` (Vite's copy of `public/_headers`)
 * sets a `Content-Security-Policy`: the kit writes every CSP.
 */
export function checkAppHeaders(text: string): void {
    for (const line of text.split('\n')) {
        if (/^\s+content-security-policy\s*:/i.test(line)) {
            throw new Error(
                "The app's _headers sets a Content-Security-Policy. The kit writes every CSP; remove it and use src/security.ts."
            )
        }
    }
}

/**
 * Fails when the written `_headers` (`file`, as the message names it) goes
 * over Cloudflare's limits: 2,000 characters a line, 100 rules.
 */
export function checkHeadersLimits({
    text,
    file,
}: {
    readonly text: string
    readonly file: string
}): void {
    const lines = text.split('\n')
    lines.forEach((line, i) => {
        if (line.length > HEADERS_LIMITS.lineLength) {
            throw new Error(
                `${file}: line ${i + 1} is ${line.length} characters; Cloudflare's _headers limit is 2,000 characters a line.`
            )
        }
    })
    const rules = lines.filter(isRuleLine).length
    if (rules > HEADERS_LIMITS.rules) {
        throw new Error(
            `${file}: ${rules} rules; Cloudflare's _headers limit is 100 rules.`
        )
    }
}

/**
 * Hashed build output (`/assets/<name>-<hash>.js|css`): a new build gets
 * new names, so browsers and the edge may keep these forever.
 */
export const IMMUTABLE_ASSET_HEADERS: Readonly<Record<string, string>> = {
    'Cache-Control': 'public, max-age=31536000, immutable',
}

/** `sitemap.xml` / `robots.txt` (rebuilt each deploy): an hour at the edge and in browsers. */
export const SEO_FILE_HEADERS: Readonly<Record<string, string>> = {
    'Cache-Control': 'public, max-age=3600',
}

/** Headers every response carries, Worker or static asset. */
export const BASE_HEADERS: Readonly<Record<string, string>> = {
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
}

const INLINE_SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi

/**
 * The bodies of the HTML's inline, executable `<script>` elements (no
 * `src`, not a JSON data block), which a hash-based CSP must list.
 */
export function inlineScripts(html: string): string[] {
    const scripts: string[] = []
    for (const match of html.matchAll(INLINE_SCRIPT)) {
        const attributes = match[1] ?? ''
        const body = match[2] ?? ''
        if (/\bsrc\s*=/i.test(attributes)) continue
        if (/\btype\s*=\s*["']?application\/(ld\+)?json/i.test(attributes))
            continue
        if (body.length === 0) continue
        scripts.push(body)
    }
    return scripts
}

/** `'sha256-…'` CSP sources for each distinct inline script in `html`. */
export async function scriptHashes(html: string): Promise<string[]> {
    const hashes = new Set<string>()
    for (const body of inlineScripts(html)) {
        const digest = await crypto.subtle.digest(
            'SHA-256',
            new TextEncoder().encode(body)
        )
        let binary = ''
        for (const byte of new Uint8Array(digest))
            binary += String.fromCharCode(byte)
        hashes.add(`'sha256-${btoa(binary)}'`)
    }
    return [...hashes]
}

/** Copies `response` with `headers` added (Worker responses' headers may be immutable). */
export function withHeaders({
    response,
    headers,
}: {
    readonly response: Response
    readonly headers: Readonly<Record<string, string>>
}): Response {
    const copy = new Response(response.body, response)
    for (const [name, value] of Object.entries(headers)) {
        copy.headers.set(name, value)
    }
    return copy
}

/** The same response with another status (the body still streams). */
export function withStatus({
    response,
    status,
}: {
    readonly response: Response
    readonly status: number
}): Response {
    return new Response(response.body, { status, headers: response.headers })
}

/**
 * Response headers the deployed Worker drops: Solid's runtime writes
 * `Server-Timing` (`solid-shell`, `solid-boundary`, and `solid-invocation`
 * naming each server function by id) for the dev performance tracks.
 * Production shouldn't tell visitors its server function ids and timings.
 * `vite dev` keeps them.
 */
export const PRODUCTION_STRIPPED_HEADERS: readonly string[] = ['Server-Timing']

/** Drops {@link PRODUCTION_STRIPPED_HEADERS} from a (mutable) response's headers. */
export function stripDevHeaders(response: Response): Response {
    for (const name of PRODUCTION_STRIPPED_HEADERS)
        response.headers.delete(name)
    return response
}

/** The Worker's fixed 500 (a route guard's defect): no render, never cached. */
export function serverErrorResponse(): Response {
    return new Response(
        '<!doctype html><meta charset="utf-8"><title>Server error</title><h1>Server error</h1><p>Something went wrong. Try again later.</p>',
        {
            status: 500,
            headers: {
                ...BASE_HEADERS,
                'Content-Type': 'text/html; charset=utf-8',
                'Content-Security-Policy':
                    "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
                'Cache-Control': 'private, no-store',
            },
        }
    )
}

/** The Worker's short static 404 (unknown asset paths, non-GET): no render, a short static body, the base headers. */
export function notFoundResponse(): Response {
    return new Response(
        '<!doctype html><meta charset="utf-8"><title>Not found</title><h1>Not found</h1><p><a href="/">Back to the home page</a></p>',
        {
            status: 404,
            headers: {
                ...BASE_HEADERS,
                'Content-Type': 'text/html; charset=utf-8',
                'Content-Security-Policy':
                    "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
                'Cache-Control': 'public, max-age=300',
            },
        }
    )
}
