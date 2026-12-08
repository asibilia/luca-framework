import { getRequestEvent, isServer } from '@solidjs/web'

import { NOT_FOUND_PAGE_LOCAL, NOT_FOUND_PATH } from '../logic/path.ts'
import { NOT_FOUND_PAGE_ATTRIBUTE } from '../runtime/not-found-page.ts'

export { normalizePathname, resolveRoute } from '../logic/path.ts'

/**
 * The kit router. Navigation is app state: a route model (`.model.ts`) turns
 * a `Navigated` Message into the new route plus the kit's `Navigate`
 * Command. This file holds the only URL side effects:
 *
 * - `currentUrl()` seeds the route model (`init`). On the server it reads
 *   the request URL (`getRequestEvent()`), so a deep link with params
 *   renders the right route on first byte; in the browser it reads
 *   `location`, so hydration sees the same route.
 * - `navigateTo` runs the `Navigate` kit Command: a full page load (pages
 *   are static HTML + islands), or, between routes of one client section,
 *   the kit's client navigation (`nav-client.ts`). Any model can navigate
 *   (a form that signed in goes to `/account`).
 * - `subscribeUrlChanges` feeds same-document history changes (Back /
 *   Forward between entries of this document) to models as a Message;
 *   `createModel({ urlChanged })` wires it.
 *
 * @example
 * ```ts
 * const [nav, sendNav] = createModel({
 *   init: () => initRouteModel(routePathsOf(routes), currentUrl()),
 *   update: updateRoute,
 *   urlChanged,
 * });
 * ```
 */

/** DOM event a same-document URL change dispatches on `window` (kit-internal). */
const NAVIGATED_EVENT = 'kit:navigated'

/**
 * The path + query of the page being rendered: the request URL during SSR,
 * `location` in the browser, `/` otherwise.
 *
 * One exception: after a route guard's `Guard.notFound()` for a matched
 * path, it is `'/%'`, a path no route matches, so route models (and every
 * page model's `init({ url })`) resolve the NotFound route. For the URL the
 * visitor asked for (a `next=` link, a share link, a log line), read
 * `location` in the browser, never this.
 *
 * @example
 * ```ts
 * currentUrl(); // "/plans/voltar-main?tab=stats"
 * ```
 */
export function currentUrl(): string {
    // A route guard answered the NotFound page for this matched path: the
    // server reads the request's marker, the browser the `html` attribute
    // `DocumentShell` wrote from it.
    if (isServer) {
        if (getRequestEvent()?.locals?.[NOT_FOUND_PAGE_LOCAL] === true) {
            return NOT_FOUND_PATH
        }
    } else if (
        typeof document !== 'undefined' &&
        document.documentElement.hasAttribute(NOT_FOUND_PAGE_ATTRIBUTE)
    ) {
        return NOT_FOUND_PATH
    }
    return requestUrl()
}

/**
 * Kit-internal: the path + query the visitor asked for, even when a route
 * guard answered the NotFound page for it (a no-JS `Form` returns there).
 */
export function requestUrl(): string {
    if (isServer) {
        const event = getRequestEvent()
        if (!event) return '/'
        const url = new URL(event.request.url)
        return `${url.pathname}${url.search}`
    }
    return typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : '/'
}

/** @deprecated Use `currentUrl()` (it keeps the query string for search params). */
export function currentPathname(): string {
    return currentUrl().split('?')[0] ?? '/'
}

/** Set on `window` while a kit navigation is leaving this document (reset on `pageshow`). */
const LEAVING = '__kitLeaving'

/** Set on `window` by the client navigation runtime (`nav-client.ts`) on pages in a client-navigation section. */
const CLIENT_NAVIGATOR = '__kitClientNavigator'

/** Follows `href` by client navigation; `false` when it is not a client route (then a full load). */
type ClientNavigator = (href: string, replace: boolean) => boolean

/**
 * Kit-internal: the client navigation runtime registers itself, so the
 * `Navigate` Command takes the same path a link click does.
 */
export function setClientNavigator(navigator: ClientNavigator): void {
    if (typeof window === 'undefined') return
    ;(window as unknown as Record<string, unknown>)[CLIENT_NAVIGATOR] =
        navigator
}

/**
 * Runs the `Navigate` kit Command: a full document navigation
 * (`location.assign`, or `location.replace` with `replace`). Pages are
 * static server HTML plus islands, so a new page is a new document: the
 * Worker renders (or the CDN serves) it, and its islands hydrate. There is
 * no client-side page swap (see `packages/ui-kit/docs/ui-kit-architecture.md`, Navigation).
 *
 * The first `Navigate` of a page wins: once the document is leaving, later
 * ones are dropped (a sign-out navigates home, then the refetch its
 * invalidation started fails `Unauthorized` and the auth guard would send
 * the visitor to sign-in instead). Same URL: no-op. No-op on the server.
 */
export function navigateTo(cmd: {
    readonly href: string
    readonly replace?: boolean
}): void {
    if (typeof window === 'undefined') return
    const host = window as unknown as Record<string, unknown>
    if (host[LEAVING] === true) return
    // A page in a client-navigation section: the kit's runtime follows hrefs in its
    // section without a full load (it answers false for anything else).
    const client = host[CLIENT_NAVIGATOR] as ClientNavigator | undefined
    if (client?.(cmd.href, cmd.replace === true)) return
    const here = `${window.location.pathname}${window.location.search}`
    if (here === cmd.href) return
    host[LEAVING] = true
    // Back to this document from the back/forward cache: navigable again.
    window.addEventListener(
        'pageshow',
        () => {
            host[LEAVING] = false
        },
        { once: true }
    )
    if (cmd.replace) window.location.replace(cmd.href)
    else window.location.assign(cmd.href)
}

/**
 * Calls `onChange(url)` (path + query) on Back / Forward and after every
 * `Navigate` Command. Kit-internal: used by `createModel({ urlChanged })`
 * after hydration settles.
 *
 * @returns Unsubscribe function.
 */
export function subscribeUrlChanges(
    onChange: (url: string) => void
): () => void {
    if (typeof window === 'undefined') return () => {}
    const notify = () =>
        onChange(`${window.location.pathname}${window.location.search}`)
    window.addEventListener('popstate', notify)
    window.addEventListener(NAVIGATED_EVENT, notify)
    return () => {
        window.removeEventListener('popstate', notify)
        window.removeEventListener(NAVIGATED_EVENT, notify)
    }
}
