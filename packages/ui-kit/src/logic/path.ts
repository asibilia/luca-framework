/**
 * Import-free URL path helpers. Safe for `.model.ts` files (no Solid, no
 * DOM, no Effect): route models use them to turn a pathname into a route.
 */

/**
 * `locals` key the Worker (and `vite dev`) sets when a route guard answers
 * the NotFound page for a matched path: the router then reads
 * {@link NOT_FOUND_PATH}, so the matched page never renders or loads.
 */
export const NOT_FOUND_PAGE_LOCAL = 'notFoundPage'

/** A path no route matches (`%` is no valid percent-encoding, nor a static path). */
export const NOT_FOUND_PATH = '/%'

/**
 * Normalizes a pathname: drops query/hash, ensures a leading slash and
 * removes a trailing slash (except for the root).
 *
 * @param raw - A pathname or URL path (`/architecture/?x=1#y`).
 * @returns The normalized pathname (`/architecture`).
 *
 * @example
 * ```ts
 * normalizePathname("architecture/"); // "/architecture"
 * ```
 */
export function normalizePathname(raw: string): string {
    const withoutQuery = raw.split('?')[0]?.split('#')[0] ?? '/'
    const trimmed = withoutQuery.trim()
    if (!trimmed || trimmed === '/') return '/'
    const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
    return withLeading.length > 1 && withLeading.endsWith('/')
        ? withLeading.slice(0, -1)
        : withLeading
}

/**
 * Picks the route whose normalized path equals the normalized `pathname`.
 *
 * @param args.pathname - The current pathname.
 * @param args.routes - Known route paths.
 * @param args.fallback - Returned when no route matches.
 * @returns The matching route path, else `fallback`.
 *
 * @example
 * ```ts
 * resolveRoute({ pathname: "/architecture/", routes: ["/", "/architecture"], fallback: "/" }); // "/architecture"
 * ```
 */
export function resolveRoute<R extends string>({
    pathname,
    routes,
    fallback,
}: {
    readonly pathname: string
    readonly routes: readonly R[]
    readonly fallback: R
}): R {
    const normalized = normalizePathname(pathname)
    for (const route of routes) {
        if (normalizePathname(route) === normalized) {
            return route
        }
    }
    return fallback
}
