import { isServer } from '@solidjs/web'
import {
    createComponent,
    lazy,
    onSettled,
    type Component,
    type Element as SolidElement,
} from 'solid-js'

import { ScopeProviders, type SiteSettings } from './app-scope.ts'

import type { IslandModule } from '../logic/island-def.ts'
import type { KitScope } from '../runtime/query-scope.ts'

/**
 * Kit-internal: what an island root renders, the same on both sides so the
 * hydration ids match. The server renders it inside `<Hydration id>`; the
 * browser hydrates it with `hydrate(() => <IslandBody/>, el, { renderId: id })`
 * (`startIslands`).
 *
 * `component` is a Solid `lazy` of the island module on both sides (one
 * owner each side): on the server it registers the chunk for the page
 * (modulepreload); in the browser the client entry has already resolved it
 * (`preload()`), so it renders synchronously during the hydration pass.
 *
 * `onSettled` runs on both sides (it allocates an id); in the browser it
 * reports that this root has hydrated (`onHydrated`), which is how the
 * client entry knows when every island is live and page models may start.
 */
export function IslandBody(props: {
    readonly scope: KitScope
    readonly site: SiteSettings | null
    readonly component: Component<object>
    readonly props: unknown
    readonly onHydrated?: () => void
}): SolidElement {
    return createComponent(ScopeProviders, {
        scope: props.scope,
        site: props.site,
        get children() {
            onSettled(() => {
                if (isServer) return
                props.onHydrated?.()
            })
            return createComponent(props.component, props.props as object)
        },
    })
}

/** Kit-internal: the island module as a Solid `lazy` component (see `IslandBody`). */
export function lazyIsland(
    load: () => Promise<IslandModule<unknown>>
): Component<object> & {
    readonly preload: () => Promise<unknown>
} {
    return lazy(load as () => Promise<{ default: Component<object> }>)
}
