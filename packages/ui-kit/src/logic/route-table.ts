import type { RouteHead } from './head.ts'
import { normalizePathname } from './path.ts'
import {
    decodeSearch,
    isStatic,
    matchPattern,
    splitUrl,
    type ParamsOf,
    type SearchOf,
    type SearchSpec,
} from './route-params.ts'

export * from './route-params.ts'

/**
 * The route table's types and pure helpers. Import-free (no Solid), so the
 * app's `routes.ts` (read by the Worker, the prerender script, the router
 * and `App.tsx`) and route models can use them.
 *
 * A route has a path pattern with typed params (`/plans/:planId`), optional
 * search params decoded by a small data-only decoder (`?tab=gear|stats`), a
 * render mode, an optional `auth: "required"` and a lazy page import. The
 * same pure functions run in the Worker (`routeEntryFor`), in the route
 * model (`matchRoute`, `hrefFor`) and in tests: no Effect, no DOM.
 *
 * @example
 * ```ts
 * export const routes = {
 *   PlanDetail: {
 *     path: "/plans/:planId",
 *     search: { tab: searchParam.oneOf({ values: ["gear", "stats"], fallback: "gear" }) },
 *     render: "ssr",
 *     page: () => import("./features/plan-detail/plan-detail-page.tsx"),
 *   },
 *   NotFound: { path: null, render: "ssr", page: () => import("./not-found-page.tsx") },
 * } as const satisfies RouteTable;
 *
 * matchRoute({ table: routePathsOf(routes), url: "/plans/voltar-main?tab=stats" });
 * // { _tag: "PlanDetail", params: { planId: "voltar-main" }, search: { tab: "stats" } }
 * ```
 */

/** How a route's page is produced. */
export type RenderMode =
    /** Rendered once at build time into a static asset (CSP by script hashes). */
    | 'prerender'
    /** Rendered per request by the Worker (streamed SSR, nonce CSP). */
    | 'ssr'

/**
 * How a per-request SSR page is sent. `whole` (default, owner decision
 * 2026-12-04): the Worker waits for every query and sends finished HTML
 * (Solid's `renderMode: "async"`), so every reader (browsers, crawlers,
 * agents, JS off) gets the full content and its head. `stream` (opt-in):
 * the shell first, each `<Query>` streams in behind it (swapped by inline
 * scripts; invisible with JS off). Use `stream` only for signed-in app
 * pages with slow, non-essential parts.
 */
export type SsrMode = 'stream' | 'whole'

/** What an SSR route without `ssr` gets. */
export const DEFAULT_SSR_MODE: SsrMode = 'whole'

/** Who may see a route. `required`: the Worker redirects to sign-in before any render. */
export type RouteAuth = 'required' | 'public'

/**
 * How a route's page is reached, as data (`RoutePathSpec.navigation`):
 * `document` (a full load) or `client` (the kit's swap, within the
 * route's section).
 */
export type NavigationMode = 'document' | 'client'

/**
 * How links *into* this route are followed (`packages/ui-kit/docs/ui-kit-page-transitions.md`,
 * owner decision "Named sections"):
 * - `"document"` (default): a full page load. With layer 1 (the UI kit's
 *   cross-document view transition and the table's speculation rules) it
 *   is already animated and usually prefetched.
 * - `{ client: "app" }` (opt-in): the route belongs to the named client
 *   section `"app"`. Between two routes of the **same** section, the kit's
 *   navigation runtime fetches the next page, swaps head and body, and
 *   hydrates its islands in a fresh pass, so `persist` islands and
 *   `persist` page models survive. Crossing into another section (or into
 *   a `document` route) is a full load, which resets persisted islands,
 *   page models and held room sockets. Only `render: "ssr"` routes (nonce
 *   CSP) can be in a section (lint `ui-kit/route-navigation`): a hash-CSP
 *   prerendered page can't run the next page's inline scripts.
 *
 * `S` is the app's closed set of section names
 * (`satisfies RouteTable<"app" | "account">`): a typo is a type error.
 */
export type NavigationSpec<S extends string = string> =
    | 'document'
    | { readonly client: S }

/** What `navigation` defaults to. */
export const DEFAULT_NAVIGATION: NavigationMode = 'document'

/**
 * Speculation rules for links to this route (layer 1, zero JS):
 * - `prefetch` (default): the browser fetches the page on hover (200 ms,
 *   Chrome's `moderate` eagerness), so the click is a cache hit.
 * - `prerender` (opt-in): renders it in a hidden tab on hover. Its islands
 *   start only when the page is shown (the kit waits for
 *   `prerenderingchange`), so a prerender opens no socket.
 * - `none`: never. `auth: "required"` routes are always `none` (a personal
 *   page is never fetched speculatively); so are `/_server` and every
 *   non-GET (rules only cover links).
 */
export type Speculation = 'prefetch' | 'prerender' | 'none'

/** What `speculate` defaults to (public routes). */
export const DEFAULT_SPECULATION: Speculation = 'prefetch'
/** A page module: default-exports a component taking `PageProps` (or nothing). */
export type PageModule = { readonly default: (props: any) => unknown }

/**
 * Declares a route's lazy page import: `page: lazyPage(() => import("./x-page.tsx"))`.
 * Identity at runtime. It types the entry as `() => Promise<PageModule>`
 * without TypeScript reading the page's props, so a page can type its
 * props from the table it is listed in (`PageProps<RouteOf<AppRoutes>...>`)
 * without a circular type.
 */
export function lazyPage(
    load: () => Promise<{ readonly default: unknown }>
): () => Promise<PageModule> {
    return load as () => Promise<PageModule>
}

export interface RouteEntry<S extends string = string> {
    /** Path pattern (`/plans/:planId`, normalized form); `null` for `NotFound`. */
    readonly path: string | null
    /** Search params this route reads (`?tab=...`), decoded with fallbacks. */
    readonly search?: SearchSpec
    readonly render: RenderMode
    /** `ssr` pages only: send whole (default) or stream (opt-in, signed-in app pages). */
    readonly ssr?: SsrMode
    /**
     * Title, description, canonical, Open Graph / Twitter, robots, `hreflang`
     * and JSON-LD (see `head.ts`): a spec, or a pure function of the route's
     * params. Required with `title` + `description` on public routes (lint
     * `ui-kit/route-head-required`); used by SSR, prerender, client navigation
     * and the sitemap (a `robots: "noindex"` route is left out of it).
     */
    readonly head?: RouteHead
    /** `"required"`: unauthenticated requests are redirected to sign-in before render. */
    readonly auth?: RouteAuth
    /**
     * How links into this route are followed: `"document"` (default, a full
     * load) or `{ client: "<section>" }` (client navigation within that
     * named section; crossing sections is a full load).
     */
    readonly navigation?: NavigationSpec<S>
    /** Speculation rules for links to this route (default `prefetch`; always `none` with `auth: "required"`). */
    readonly speculate?: Speculation
    /**
     * Live presence on this page ("N people here", the page's `page:<Route>`
     * room): opt-in per route (default `false`), so a page without it ships
     * no presence JS (a page with no other island ships no JS at all). The
     * app shell places the presence island from this flag
     * (`routePresence({ table: paths, route })`); the app's page room keys must be
     * exactly the routes that set it (checked by the app's test).
     */
    readonly presence?: boolean
    /** Lazy page import: `() => import("./features/x/x-page.tsx")`. */
    readonly page: () => Promise<PageModule>
}

/**
 * Every route of the app, by tag. `NotFound` (no path) renders for any
 * unknown path (the Worker answers it with status 404).
 *
 * `S`: the app's client-navigation section names, a closed set
 * (`as const satisfies RouteTable<"app" | "account">`). Lint
 * `ui-kit/route-navigation` requires it once a route names a section.
 */
export type RouteTable<S extends string = string> = {
    readonly [tag: string]: RouteEntry<S>
} & { readonly NotFound: RouteEntry<S> & { readonly path: null } }

/** The client-navigation section names a table uses (`"app" | "account"`). */
export type SectionOf<T> = {
    [K in keyof T]: T[K] extends {
        readonly navigation: { readonly client: infer S extends string }
    }
        ? S
        : never
}[keyof T]

/**
 * A route's client-navigation section, or `undefined` for a full-load
 * (`document`) route. A prerendered route never has one in effect (hash
 * CSP; lint `ui-kit/route-navigation` reports writing it).
 *
 * @example
 * ```ts
 * routeSection({ render: "ssr", navigation: { client: "app" } }); // "app"
 * routeSection({ render: "prerender", navigation: { client: "app" } }); // undefined
 * routeSection({ render: "ssr" });                                  // undefined
 * ```
 */
export function routeSection(
    entry: Pick<RouteEntry, 'navigation' | 'render'>
): string | undefined {
    const nav = entry.navigation
    if (nav === undefined || nav === 'document' || entry.render !== 'ssr')
        return undefined
    return nav.client
}

/** A route as data: its tag, decoded path params and decoded search params. */
export type RouteOf<T> = {
    [K in keyof T & string]: {
        readonly _tag: K
        readonly params: ParamsOf<
            T[K] extends { readonly path: infer P } ? P : null
        >
        readonly search: SearchOf<T[K]>
    }
}[keyof T & string]

/** Routes that have a path (every route but `NotFound`): what links and `Navigated` target. */
export type PathRouteOf<T> = Exclude<RouteOf<T>, { readonly _tag: 'NotFound' }>

/** The tags of a table that have a path. */
export type PathTagOf<T> = {
    [K in keyof T & string]: T[K] extends { readonly path: string } ? K : never
}[keyof T & string]

/** One route's matching data: plain, clonable (no page import). */
export interface RoutePathSpec {
    readonly path: string | null
    readonly search: SearchSpec
    readonly auth: RouteAuth
    readonly render: RenderMode
    readonly ssr: SsrMode
    readonly navigation: NavigationMode
    /** The route's client-navigation section (`null`: a full-load route). */
    readonly section: string | null
    readonly speculate: Speculation
    readonly presence: boolean
}

/**
 * The speculation a route gets: its `speculate` (default `prefetch`),
 * `none` for `auth: "required"` routes whatever they say.
 */
export function effectiveSpeculation(
    entry: Pick<RouteEntry, 'auth' | 'speculate'>
): Speculation {
    if (entry.auth === 'required') return 'none'
    return entry.speculate ?? DEFAULT_SPECULATION
}

/**
 * The table without its page imports: plain data a route model holds as
 * `init` flags (a `.model.ts` cannot import the table at runtime, since its
 * lazy page imports reach Solid). Typed by the table it came from.
 */
export type RoutePaths<T = RouteTable> = {
    readonly [K in keyof T & string]: RoutePathSpec
} & { readonly __table?: T }

/**
 * The table's matching data (paths, search specs, auth, render mode).
 *
 * @example
 * ```ts
 * const paths = routePathsOf(routes);
 * initRouteModel(paths, currentUrl());
 * ```
 */
export function routePathsOf<T extends RouteTable>(table: T): RoutePaths<T> {
    const paths: Record<string, RoutePathSpec> = {}
    for (const [tag, entry] of Object.entries(table)) {
        paths[tag] = {
            path: entry.path === null ? null : normalizePathname(entry.path),
            search: entry.search ?? {},
            auth: entry.auth ?? 'public',
            render: entry.render,
            ssr: entry.ssr ?? DEFAULT_SSR_MODE,
            navigation:
                routeSection(entry) === undefined
                    ? DEFAULT_NAVIGATION
                    : 'client',
            section: routeSection(entry) ?? null,
            speculate: effectiveSpeculation(entry),
            presence: entry.presence === true,
        }
    }
    return paths as RoutePaths<T>
}

type MatchSource = {
    readonly [tag: string]: {
        readonly path: string | null
        readonly search?: SearchSpec
    }
}

/**
 * The route for a URL: its tag, decoded path params and search params.
 * Static paths win over param paths (`/plans/new` before `/plans/:planId`);
 * a path that matches nothing (or has a param that is not valid
 * percent-encoding) is `NotFound`. Pure, server-safe.
 *
 * @param table - The table's `routePathsOf` data.
 * @param url - A path with optional query (`/plans/x?tab=stats`) or a full URL.
 *
 * @example
 * ```ts
 * matchRoute({ table: paths, url: "/plans/voltar-main?tab=stats&x=1" });
 * // { _tag: "PlanDetail", params: { planId: "voltar-main" }, search: { tab: "stats" } }
 * ```
 */
export function matchRoute<T>({
    table,
    url,
}: {
    readonly table: RoutePaths<T>
    readonly url: string
}): RouteOf<T> {
    const source = table as unknown as MatchSource
    const { pathname, query } = splitUrl(url)
    const normalized = normalizePathname(pathname)
    const tags = Object.keys(source).filter((tag) => source[tag]!.path !== null)
    const ordered = [
        ...tags.filter((tag) => isStatic(source[tag]!.path!)),
        ...tags.filter((tag) => !isStatic(source[tag]!.path!)),
    ]
    for (const tag of ordered) {
        const entry = source[tag]!
        const params = matchPattern({
            pattern: normalizePathname(entry.path!),
            pathname: normalized,
        })
        if (params) {
            return {
                _tag: tag,
                params,
                search: decodeSearch({ spec: entry.search ?? {}, query }),
            } as RouteOf<T>
        }
    }
    return { _tag: 'NotFound', params: {}, search: {} } as RouteOf<T>
}

/**
 * The URL of a route: params percent-encoded into the pattern, search
 * params in spec order, omitted when equal to their fallback (so the
 * default tab's URL is the bare path). `matchRoute({ table: t, url: hrefFor({ table: t, route: r }) })`
 * gives back `r`.
 *
 * @example
 * ```ts
 * hrefFor({ table: paths, route: { _tag: "PlanDetail", params: { planId: "a b" }, search: { tab: "stats" } } });
 * // "/plans/a%20b?tab=stats"
 * ```
 */
export function hrefFor<T>({
    table,
    route,
}: {
    readonly table: RoutePaths<T>
    readonly route: PathRouteOf<T>
}): string {
    const source = table as unknown as MatchSource
    const value = route as unknown as {
        readonly _tag: string
        readonly params: Readonly<Record<string, string>>
        readonly search: Readonly<Record<string, string | number>>
    }
    const entry = source[value._tag]
    if (!entry || entry.path === null)
        throw new Error(`No path for route ${value._tag}`)
    const path = normalizePathname(entry.path)
        .split('/')
        .map((segment) =>
            segment.startsWith(':')
                ? encodeURIComponent(value.params[segment.slice(1)] ?? '')
                : segment
        )
        .join('/')
    const spec = entry.search ?? {}
    const query = new URLSearchParams()
    for (const name of Object.keys(spec)) {
        const v = value.search[name]
        if (v !== undefined && v !== spec[name]!.fallback)
            query.set(name, String(v))
    }
    const qs = query.toString()
    return qs ? `${path}?${qs}` : path
}

/** Whether two routes are the same URL (same tag, params and search). */
export function sameRoute<T>({
    table,
    a,
    b,
}: {
    readonly table: RoutePaths<T>
    readonly a: RouteOf<T>
    readonly b: RouteOf<T>
}): boolean {
    if (a._tag !== b._tag) return false
    if (a._tag === 'NotFound') return true
    return (
        hrefFor({ table, route: a as PathRouteOf<T> }) ===
        hrefFor({ table, route: b as PathRouteOf<T> })
    )
}

/**
 * The table entry for a URL, with the matched tag and route (the `NotFound`
 * entry when nothing matches). What the Worker reads before rendering:
 * render mode, `auth`, params.
 *
 * @example
 * ```ts
 * const hit = routeEntryFor({ table: routes, url: "/plans/x?tab=stats" });
 * hit.render; // "ssr"
 * hit.auth;   // undefined (public)
 * hit.route;  // { _tag: "PlanDetail", params: { planId: "x" }, search: { tab: "stats" } }
 * ```
 */
export function routeEntryFor<T extends RouteTable>({
    table,
    url,
}: {
    readonly table: T
    readonly url: string
}): RouteMatch<T> {
    const route = matchRoute({ table: routePathsOf(table), url })
    const entry = table[route._tag] as RouteEntry
    return {
        ...entry,
        auth: entry.auth ?? 'public',
        ssr: entry.ssr ?? DEFAULT_SSR_MODE,
        tag: route._tag,
        route,
    }
}

/** What `routeEntryFor` returns: the entry (auth defaulted) plus the matched tag and route. */
export type RouteMatch<T extends RouteTable> = RouteEntry & {
    readonly auth: RouteAuth
    readonly ssr: SsrMode
    readonly tag: keyof T & string
    readonly route: RouteOf<T>
}

/**
 * Paths whose render mode is `prerender` (what the prerender step writes).
 * A prerendered route cannot have path params (there is no list of values
 * to render at build time).
 */
export function prerenderedPathsOf(table: RouteTable): readonly string[] {
    return Object.entries(table)
        .filter(
            ([, entry]) => entry.render === 'prerender' && entry.path !== null
        )
        .map(([tag, entry]) => {
            const path = normalizePathname(entry.path as string)
            if (!isStatic(path))
                throw new Error(
                    `Route ${tag} is prerendered but has params (${path})`
                )
            return path
        })
}

/**
 * Whether a route shows live page presence (`presence: true` in the table).
 * `NotFound` never does. Pure: a route model's selector can call it.
 *
 * @example
 * ```ts
 * routePresence({ table: paths, route: matchRoute({ table: paths, url: "/plans/x" }) }); // true when PlanDetail sets `presence: true`
 * ```
 */
export function routePresence<T>({
    table,
    route,
}: {
    readonly table: RoutePaths<T>
    readonly route: RouteOf<T>
}): boolean {
    const spec = (
        table as unknown as Record<string, RoutePathSpec | undefined>
    )[(route as { _tag: string })._tag]
    return spec?.path !== null && spec?.presence === true
}
