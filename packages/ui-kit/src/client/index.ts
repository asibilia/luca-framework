import { runIslandsPass, type AnyIslandTable } from './hydration-pass.ts'
import { watchImageFallbacks } from './image-fallback.ts'

import {
    CLIENT_NAV_DATA_TYPE,
    parseClientNavigationData,
} from '../logic/navigation-data.ts'
import { createKitScope, type KitScope } from '../runtime/query-scope.ts'
import type { SiteSettings } from '../view/app-scope.ts'

export {
    createHydrationPass,
    runIslandsPass,
    type AnyIslandTable,
    type IslandRoot,
    type IslandsPass,
} from './hydration-pass.ts'

/** Resolves when the page is shown (at once unless it is being prerendered by speculation rules). */
function whenShown(): Promise<void> {
    const doc = document as Document & { readonly prerendering?: boolean }
    if (!doc.prerendering) return Promise.resolve()
    return new Promise((resolve) =>
        document.addEventListener('prerenderingchange', () => resolve(), {
            once: true,
        })
    )
}

/**
 * The island client entry (`src/entry-client.tsx`): the only JS a page
 * runs. Never renders the app root, the route pages or the shell.
 *
 * 0. Before anything else, watches the page's framed pictures (`Image`
 *    with `fallback`): one that fails, or already failed, has its frame
 *    marked so CSS draws the fallback panel (`watchImageFallbacks`).
 *    Then a page prerendered on hover (speculation rules, `speculate:
 *    "prerender"`) waits until it is shown: no hydration, page model or
 *    socket runs in a hidden tab.
 * 1. Finds the page's island roots (`[data-kit-island]`).
 * 2. Hydrated roots (`wake: "load"`): loads every island module (in
 *    parallel), then hydrates every root in one synchronous loop: one pass,
 *    one task (a root hydrated later would silently replace its server
 *    DOM, solidjs/solid#3845). A module that fails to load leaves its
 *    root's server HTML in place (`data-island-state="failed"`).
 * 3. Once every root has hydrated, starts the page models (their init
 *    Commands, `listens`, `subscriptions`; see `usePageModel`).
 * 4. Lazy roots: client-only renders when their wake trigger fires, never
 *    before the hydration pass has ended (an early `idle` wake waits).
 * 5. On a page in a client-navigation section (the head's client
 *    navigation data block, `<PageNavigation>`), loads the kit's navigation
 *    runtime (its own chunk; other pages never fetch it) and hands it the
 *    page and its section.
 *
 * One `KitScope` per document, shared by every island root: one query
 * dedupe cache, one outcome channel (`listen` across islands), one
 * invalidation table (a mutation in one island refetches a query in
 * another), one set of page models, one room hub.
 *
 * @example
 * ```ts
 * // src/entry-client.tsx
 * startIslands({ table: islands, site: siteSettings });
 * ```
 */
export async function startIslands({
    table,
    site,
}: {
    readonly table: AnyIslandTable
    readonly site: SiteSettings | null
}): Promise<void> {
    watchImageFallbacks(document)
    await whenShown()
    const data = parseClientNavigationData(
        document.querySelector(`script[type="${CLIENT_NAV_DATA_TYPE}"]`)
            ?.textContent
    )
    // The document's section scopes persisted page models (`nextPage`).
    const scope = createKitScope({ section: data?.section })
    const first = runIslandsPass({ table, site, scope })
    if (data) {
        try {
            const nav = await import('./nav-client.ts')
            nav.installClientNavigation({ table, site, scope, first, data })
        } catch (error) {
            // Links stay plain links: full page loads.
            console.error(
                '[nav] client navigation failed to load; links do full page loads:',
                error
            )
        }
    }
    await first.ready
}
