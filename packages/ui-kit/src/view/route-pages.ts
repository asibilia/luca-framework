import { createComponent, lazy, type Element as SolidElement } from 'solid-js'

import { RouteHeadTags } from './head-view.ts'
import { Match, type MatchCases } from './match.ts'

import type { RoutePaths, RouteTable } from '../logic/route-table.ts'

/**
 * What every page component receives from the route table (all optional
 * to use: a page that needs nothing declares no props).
 *
 * - `route`: this page's route as data, narrowed to its tag. Read params
 *   where used (`props.route.params.planId`, `props.route.search.tab`):
 *   a navigation to new params of the same route updates them in place
 *   (fine-grained, the page stays mounted).
 * - `paths`: the table's matching data, for selectors that build links
 *   (`hrefFor({ table: paths, route })`).
 * - `sendNav`: the route model's `send`, so a page can navigate with a
 *   Message (`sendNav({ _tag: "Navigated", to })`).
 */
export interface PageProps<Route, Paths = RoutePaths, NavMsg = never> {
    readonly route: Route
    readonly paths: Paths
    readonly sendNav: (msg: NavMsg) => void
}

type PageComponent = (props: object) => SolidElement

/** A page module as `lazy` reads it; on the server the Solid plugin adds `$$moduleUrl`. */
interface PageComponentModule {
    readonly default: PageComponent
    readonly $$moduleUrl?: unknown
}

/**
 * A route's page as a lazy component whose CSS reaches the page's
 * `<head>` (#947). Pages render inside `<NoHydration>` (`AppScope`), and
 * Solid registers a non-hydrated `lazy()`'s assets (the CSS its module and
 * the components it imports pull in) only when the call names the module:
 * its `$$moduleUrl` fallback is for hydrated lazies alone. So once the page
 * module has loaded on the server, its `$$moduleUrl` (the Solid plugin
 * appends one to every SSR module of the app) names an inner `lazy` over
 * the loaded module. That asks the manifest for the page's CSS: `vite
 * dev`'s dev manifest (inlined in the head of the first response) and a
 * build's client manifest alike. In the browser, and for a module with no
 * `$$moduleUrl`, the page renders as before.
 *
 * @example
 * ```ts
 * const Page = lazyStaticPage(() => import('./pages/card-page.tsx'))
 * ```
 */
function lazyStaticPage(
    load: () => Promise<PageComponentModule>
): PageComponent {
    let withAssets: PageComponent | undefined
    return lazy(async () => {
        const module = await load()
        const key = module.$$moduleUrl
        if (typeof key !== 'string') return module
        withAssets ??= lazy(async () => module, undefined, key)
        return { default: withAssets }
    })
}

/**
 * Turns the route table into one lazy component per route (per-route code
 * splitting: each page is its own chunk, loaded on first render) and
 * returns `<RoutePage route={...} paths={...} sendNav={...} />`, which
 * renders the current route's page and its head (the table's `head`, via
 * Solid's `useHead`: in the SSR / prerendered `<head>`, replaced on client
 * navigation) through `<Match>` (one mounted page per
 * tag; switching tags swaps pages, new params of the same tag keep it and
 * update `props.route` in place).
 *
 * SSR waits for the page module before flushing the shell; the browser
 * preloads it for hydration (Solid's `lazy` + the Vite plugin's module
 * manifest). Call it inside the root component (not at module scope).
 *
 * @example
 * ```tsx
 * const RoutePage = createRoutePages(routes);
 * <RoutePage route={nav().route} paths={nav().paths} sendNav={sendNav} />
 * ```
 */
export function createRoutePages<T extends RouteTable>(
    table: T
): <Route extends { readonly _tag: keyof T & string }, Paths, NavMsg>(
    props: PageProps<Route, Paths, NavMsg>
) => SolidElement {
    const pages: Record<string, PageComponent> = {}
    for (const [tag, entry] of Object.entries(table)) {
        pages[tag] = lazyStaticPage(
            entry.page as () => Promise<PageComponentModule>
        )
    }
    return (props) => {
        const cases: Record<string, (route: unknown) => SolidElement> = {}
        for (const tag of Object.keys(pages)) {
            const Page = pages[tag]!
            const entry = table[tag]!
            cases[tag] = (route) => [
                // The route's head (title, description, canonical, OG, JSON-LD).
                createComponent(RouteHeadTags, {
                    path: entry.path,
                    head: entry.head,
                    route: route as Parameters<
                        typeof RouteHeadTags
                    >[0]['route'],
                }),
                createComponent(Page, {
                    route,
                    get paths() {
                        return props.paths
                    },
                    get sendNav() {
                        return props.sendNav
                    },
                }),
            ]
        }
        return createComponent(Match, {
            get on() {
                return props.route
            },
            children: cases as unknown as MatchCases<{ readonly _tag: string }>,
        })
    }
}
