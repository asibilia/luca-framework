import { ok, type Result, type Tagged } from '../logic/result.ts'

/**
 * Read caching: the cache policy a GET read declares, and the headers it
 * becomes.
 */

// ---------------------------------------------------------------------------
// Read caching: per-query cache policy for GET server functions.
// ---------------------------------------------------------------------------

/**
 * How a GET read's answer may be cached. Declared per read on the server
 * (next to the program), applied by the app's `runRead`.
 *
 * - `Shared`: public, non-personal data. Edge-cached by Workers Cache for
 *   `maxAgeSec`, then served stale for up to `staleWhileRevalidateSec` while
 *   one request refreshes it. Tagged (`Cache-Tag`) so the mutations that
 *   change it purge it (`ctx.cache.purge({ tags })`). Browsers revalidate
 *   every time (`Cache-Control: no-cache`): the edge TTL rides on
 *   `CDN-Cache-Control`, which browsers ignore, so a purge reaches every
 *   copy and a writer never re-reads its own stale answer from its browser.
 * - `Private`: depends on who is asking (the session) or must always be
 *   fresh. `Cache-Control: private, no-store`.
 */
export type ReadCachePolicy<A> =
    | {
          readonly _tag: 'Shared'
          readonly maxAgeSec: number
          readonly staleWhileRevalidateSec: number
          /** Purge tags for an `Ok` value (letters, digits, `:`, `-`, `_`, `.`, `/` only). */
          readonly tags: (value: A) => readonly string[]
      }
    | { readonly _tag: 'Private' }

/** Header values for a cache policy (pure; `runRead` applies them). */
export const CACHE_CONTROL = {
    /** Personal or session-dependent: nobody but this browser, and not even stored there. */
    PRIVATE: 'private, no-store',
    /** Errors and anything else that must not be stored anywhere. */
    NO_STORE: 'no-store',
    /** Browsers keep shared reads but revalidate (at the edge) every time. */
    BROWSER_REVALIDATE: 'no-cache',
} as const

const CACHE_TAG = /^[A-Za-z0-9:_./-]{1,128}$/

/**
 * The response headers for one GET read's outcome.
 *
 * Rules, in order:
 * 1. the read touched the session (`sessionRead`): `private, no-store`,
 *    whatever the policy says (a session read is never shared-cached);
 * 2. `Private` policy: `private, no-store`;
 * 3. an `Err` outcome: `no-store` (errors aren't cached);
 * 4. `Shared` + `Ok`: `Cache-Control: no-cache`, `CDN-Cache-Control:
 *    public, max-age=N, stale-while-revalidate=M`, `Cache-Tag: a,b`.
 *
 * @example
 * ```ts
 * readCacheHeaders({ policy, result: ok(plan), read: { sessionRead: false } });
 * // { "Cache-Control": "no-cache", "CDN-Cache-Control": "public, max-age=10, stale-while-revalidate=60", "Cache-Tag": "plan,plan:voltar-main" }
 * ```
 */
export function readCacheHeaders<A>({
    policy,
    result,
    read,
}: {
    readonly policy: ReadCachePolicy<A>
    readonly result: Result<A, Tagged>
    readonly read: { readonly sessionRead: boolean }
}): Record<string, string> {
    if (read.sessionRead || policy._tag === 'Private') {
        return { 'Cache-Control': CACHE_CONTROL.PRIVATE }
    }
    if (result._tag === 'Err')
        return { 'Cache-Control': CACHE_CONTROL.NO_STORE }
    const tags = policy.tags(result.value).filter((tag) => CACHE_TAG.test(tag))
    return {
        'Cache-Control': CACHE_CONTROL.BROWSER_REVALIDATE,
        'CDN-Cache-Control': `public, max-age=${policy.maxAgeSec}, stale-while-revalidate=${policy.staleWhileRevalidateSec}`,
        ...(tags.length > 0 ? { 'Cache-Tag': tags.join(',') } : {}),
    }
}

/**
 * A `Shared` policy: edge-cached `maxAgeSec`, served stale up to
 * `staleWhileRevalidateSec` while it refreshes, purged by `tags`.
 *
 * @example
 * ```ts
 * export const READ_CACHE = {
 *     loadCharacter: sharedRead<Character>({ maxAgeSec: 60, staleWhileRevalidateSec: 300, tags: (c) => [`character:${c.id}`] }),
 *     loadPlan: PRIVATE_READ,
 * } as const
 * ```
 */
export function sharedRead<A>({
    maxAgeSec,
    staleWhileRevalidateSec,
    tags,
}: {
    readonly maxAgeSec: number
    readonly staleWhileRevalidateSec: number
    readonly tags: (value: A) => readonly string[]
}): ReadCachePolicy<A> {
    return { _tag: 'Shared', maxAgeSec, staleWhileRevalidateSec, tags }
}

/** The `Private` policy: never shared-cached. */
export const PRIVATE_READ: { readonly _tag: 'Private' } = { _tag: 'Private' }
