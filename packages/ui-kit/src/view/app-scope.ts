import {
    createComponent,
    createContext,
    NoHydration,
    useContext,
    type Element as SolidElement,
} from 'solid-js'

import type { SiteHead } from '../logic/head.ts'
import type { SiteSettings } from '../logic/site.ts'
import { createKitScope, type KitScope } from '../runtime/query-scope.ts'

const KitScopeContext = createContext<KitScope | null>(null, {
    name: 'KitScope',
})

export type { AgentSurfaceFlag, SiteSettings } from '../logic/site.ts'

const SiteContext = createContext<SiteSettings | null>(null, { name: 'Site' })

/**
 * The page root. Wrap the app once (inside the root component, so it is
 * created per SSR request — never shared across requests through module
 * state). Everything inside renders as static server HTML
 * (`<NoHydration>`): only `<Island of={...}>` roots ship JS and hydrate
 * (see `island.tsx`); the browser never renders the app root itself.
 *
 * Provides:
 * - the site's head defaults and agent-surface flag (`site`), read by the
 *   route pages' head, `<Head>` and `<AgentActions>`;
 * - Way 1 shared reads: `<Query>`s with the same registry query, input and
 *   revision share one execution (one server call) while any of them holds it.
 * - Way 2 outcome channel: `<Query>` publishes each settled outcome by
 *   registry query name; `createModel({ listens })` turns them into Messages.
 * - page models (`usePageModel`): one instance per definition per page.
 *
 * In the browser the island client entry (`startIslands`) creates one
 * scope per page and gives it to every island root, so islands share
 * reads, outcomes, invalidations and page models.
 *
 * @example
 * ```tsx
 * export default function App() {
 *   return <AppScope site={siteSettings}><Page>...</Page></AppScope>;
 * }
 * ```
 */
export function AppScope(props: {
    /** Site head defaults and the agent-surface flag (`src/site.ts`). */
    readonly site?: SiteSettings
    readonly children: SolidElement
}): SolidElement {
    const scope = createKitScope()
    return createComponent(ScopeProviders, {
        scope,
        // Read once: site settings are constant for the app instance.
        site: props.site ?? null,
        get children() {
            return createComponent(NoHydration, {
                get children() {
                    return props.children
                },
            })
        },
    })
}

/**
 * Kit-internal: the scope and site contexts, without `<NoHydration>`. The
 * page root (`AppScope`) and every island root (`IslandBody`, on the server
 * inside `<Hydration>`, in the browser under `hydrate`) render it, so both
 * sides create the same owners.
 */
export function ScopeProviders(props: {
    readonly scope: KitScope
    readonly site: SiteSettings | null
    readonly children: SolidElement
}): SolidElement {
    return createComponent(SiteContext, {
        value: props.site,
        get children() {
            return createComponent(KitScopeContext, {
                value: props.scope,
                get children() {
                    return props.children
                },
            })
        },
    })
}

/** The nearest `<AppScope site>`'s settings, or `null`. Kit-internal. */
export function useSite(): SiteSettings | null {
    return useContext(SiteContext) ?? null
}

/** The nearest `<AppScope>`'s scope, or `null` outside one. Kit-internal. */
export function useKitScope(): KitScope | null {
    return useContext(KitScopeContext) ?? null
}
