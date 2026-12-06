import { routeEntryFor, type RouteTable } from '../logic/route-table.ts'

/**
 * Which paths the Worker renders, and how: read from the app's route table
 * (path, render mode, lazy page, NotFound). The Worker, `ui-kit prerender`
 * and the router all read that one table.
 *
 * Unknown paths are a 404 two ways (`classifyPath`): a page-shaped path
 * renders the table's `NotFound` page with status 404 (the app's own page,
 * no data queries); an asset-shaped path (a file extension, `/assets/`), a
 * non-GET request, or an unknown `/_server/*` id gets a short static 404
 * with no render. The dev server uses the same function, so `/nope`
 * behaves the same on `vite dev` and workerd.
 */

/** How a page is produced (the table's `render`). */
export const RenderMode = {
    /** Rendered once at build time into a static asset (`ui-kit prerender`). */
    Prerender: 'prerender',
    /** Rendered per request by the Worker (whole by default, streamed when the route opts in; nonce CSP). */
    Ssr: 'ssr',
} as const

export type RenderMode = (typeof RenderMode)[keyof typeof RenderMode]

export interface PageRoute {
    /** The route table tag (`"Account"`). */
    readonly tag: string
    readonly mode: RenderMode
    /** `"required"`: the Worker redirects to sign-in, before any render, when there is no session. */
    readonly auth: 'required' | 'public'
    /** `"whole"` (the default: one complete document) or `"stream"` (opt-in). */
    readonly ssr: 'stream' | 'whole'
}

/** Solid's server-function endpoint (`/_server`, and its data paths). */
export const SERVER_FUNCTION_PATH = '/_server'

/** The page at `pathname`, or `undefined` (the table's NotFound: a 404). */
export function pageRoute({
    routes,
    pathname,
}: {
    readonly routes: RouteTable
    readonly pathname: string
}): PageRoute | undefined {
    const entry = routeEntryFor({ table: routes, url: pathname })
    if (entry.path === null) return undefined
    return {
        tag: entry.tag,
        mode: entry.render,
        auth: entry.auth ?? 'public',
        ssr: entry.ssr,
    }
}

/** The app's sign-in page: its route tag and its "where to go after" search param. */
export interface SignInSpec {
    readonly route: string
    readonly nextParam: string
}

/** What `signIn` defaults to: the `SignIn` route and `?next=`. */
export const DEFAULT_SIGN_IN: SignInSpec = {
    route: 'SignIn',
    nextParam: 'next',
}

/**
 * Where an unauthenticated request for `url` goes: the sign-in page with
 * the original path and search as `?next=` (same-origin path only).
 *
 * @example
 * ```ts
 * signInLocation({ routes, signIn: DEFAULT_SIGN_IN, url: new URL('https://x.example/account?tab=1') })
 * // "/sign-in?next=%2Faccount%3Ftab%3D1"
 * ```
 */
export function signInLocation({
    routes,
    signIn,
    url,
}: {
    readonly routes: RouteTable
    readonly signIn: SignInSpec
    readonly url: URL
}): string {
    const path = routes[signIn.route]?.path
    if (typeof path !== 'string') {
        throw new Error(
            `The route table has no "${signIn.route}" route with a static path (the sign-in page)`
        )
    }
    const next = new URLSearchParams({
        [signIn.nextParam]: `${url.pathname}${url.search}`,
    })
    return `${path}?${next}`
}

/** Whether `pathname` is Solid's server-function endpoint. */
export function isServerFunctionPath(pathname: string): boolean {
    return (
        pathname === SERVER_FUNCTION_PATH ||
        pathname.startsWith(`${SERVER_FUNCTION_PATH}/`)
    )
}

/** Hashed build output lives here; anything under it is an asset, never a page. */
const ASSET_PREFIX = '/assets/'

/** A last path segment with a file extension (`/favicon.png`): an asset, not a page. */
const FILE_EXTENSION = /\/[^/]*\.[a-z0-9]+$/i

/** What the Worker (and the dev server) does with a request path. */
export type PathKind =
    /** Solid's server functions (`/_server`); Solid answers unknown ids with its own short 404. */
    | { readonly _tag: 'ServerFunction' }
    /** A page in the route table. */
    | { readonly _tag: 'Page'; readonly route: PageRoute }
    /** An unknown page-shaped path: the table's `NotFound` page, SSR, status 404. */
    | { readonly _tag: 'NotFoundPage' }
    /** An unknown asset path or a non-GET to an unknown path: a short static 404, no render. */
    | { readonly _tag: 'NotFoundStatic' }

/**
 * Classifies a request path for the Worker and the dev server.
 *
 * @example
 * ```ts
 * classifyPath({ routes, pathname: '/nope', method: 'GET' }) // { _tag: "NotFoundPage" }
 * classifyPath({ routes, pathname: '/assets/x.js', method: 'GET' }) // { _tag: "NotFoundStatic" }
 * ```
 */
export function classifyPath({
    routes,
    pathname,
    method,
}: {
    readonly routes: RouteTable
    readonly pathname: string
    readonly method: string
}): PathKind {
    if (isServerFunctionPath(pathname)) return { _tag: 'ServerFunction' }
    const route = pageRoute({ routes, pathname })
    if (route) return { _tag: 'Page', route }
    const renders = method === 'GET' || method === 'HEAD'
    if (
        !renders ||
        pathname.startsWith(ASSET_PREFIX) ||
        FILE_EXTENSION.test(pathname)
    ) {
        return { _tag: 'NotFoundStatic' }
    }
    return { _tag: 'NotFoundPage' }
}

/**
 * Solid's render mode for a classified request: streaming only for pages
 * that opt into `ssr: "stream"`; everything else is sent whole (`"async"`).
 */
export function renderModeFor(kind: PathKind): 'stream' | 'async' {
    return kind._tag === 'Page' && kind.route.ssr === 'stream'
        ? 'stream'
        : 'async'
}
