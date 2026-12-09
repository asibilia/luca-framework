/**
 * The app's security table (`src/security.ts`): its Content Security Policy
 * options, declared once. Pure data: the Worker (through
 * `defineServerApp({ security })`) and `ui-kit prerender` (which imports the
 * file) build the same policy from it.
 */

/**
 * Third-party origins a page may use, by kind, each added to the kit's
 * defaults (`'self'`, and Cloudflare Web Analytics for `script` and
 * `connect`). Every entry is an exact `https://` origin (`connect` also
 * takes `wss://`), and needs the owner's approval.
 */
export interface CspHosts {
    /** `script-src`. */
    readonly script?: readonly string[]
    /** `connect-src` (`https://` or `wss://`). */
    readonly connect?: readonly string[]
    /** `img-src`. */
    readonly img?: readonly string[]
    /** `style-src`. */
    readonly style?: readonly string[]
    /** `font-src`. */
    readonly font?: readonly string[]
    /** `frame-src` (what the page may embed; `frame-ancestors` stays `'none'`). */
    readonly frame?: readonly string[]
}

/** The host lists a {@link CspHosts} may hold. */
export type CspHostList = keyof CspHosts

/** What `defineSecurity` takes: every option is optional. */
export interface SecuritySpec {
    readonly cspHosts?: CspHosts
    /** Adds `'wasm-unsafe-eval'` to `script-src` (default `false`). */
    readonly wasm?: boolean
    /** Adds `blob:` to `worker-src` (default `false`). */
    readonly blobWorkers?: boolean
    /**
     * Adds `'unsafe-inline'` to `style-src` on prerendered pages only (default
     * `false`). Opt in only when a prerendered page mounts a client island that
     * injects `<style>` elements without a nonce (such as
     * `@alecsibilia/ui-kit/elements/editor`). SSR pages always use a per-request
     * nonce and never emit `'unsafe-inline'`.
     */
    readonly prerenderedInlineStyles?: boolean
}

/** The app's security table, checked and with its defaults filled in. */
export interface SecurityTable {
    readonly cspHosts: CspHosts
    readonly wasm: boolean
    readonly blobWorkers: boolean
    readonly prerenderedInlineStyles: boolean
}

/** Every host list, in the order the policy writes them. */
export const CSP_HOST_LISTS: readonly CspHostList[] = [
    'script',
    'connect',
    'img',
    'style',
    'font',
    'frame',
]

const HOST = '[a-z0-9-]+(?:\\.[a-z0-9-]+)*(?::\\d+)?'
const HTTPS_ORIGIN = new RegExp(`^https://${HOST}$`, 'i')
const CONNECT_ORIGIN = new RegExp(`^(?:https|wss)://${HOST}$`, 'i')

/**
 * Declares the app's security table. Throws when a host entry is not an
 * exact origin (a wildcard, a bare scheme, a path, or `wss://` outside
 * `connect`).
 */
export function defineSecurity(spec: SecuritySpec): SecurityTable {
    const cspHosts = spec.cspHosts ?? {}
    for (const list of CSP_HOST_LISTS) {
        const origin = list === 'connect' ? CONNECT_ORIGIN : HTTPS_ORIGIN
        for (const entry of cspHosts[list] ?? []) {
            if (!origin.test(entry)) {
                throw new Error(
                    `cspHosts.${list}: "${entry}" is not an exact https:// origin. Wildcards and bare schemes are not allowed.`
                )
            }
        }
    }
    return {
        cspHosts,
        wasm: spec.wasm ?? false,
        blobWorkers: spec.blobWorkers ?? false,
        prerenderedInlineStyles: spec.prerenderedInlineStyles ?? false,
    }
}

/** The kit's defaults: no app hosts, no WASM, no blob workers, strict styles everywhere. */
export const DEFAULT_SECURITY: SecurityTable = defineSecurity({})
