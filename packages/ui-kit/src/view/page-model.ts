import { isServer } from '@solidjs/web'
import {
    createRoot,
    createSignal,
    onCleanup,
    runWithOwner,
    untrack,
    type Accessor,
} from 'solid-js'

import { useKitScope } from './app-scope.ts'
import { createModelIn, pageStarter, type AnyModelOptions } from './model.ts'
import { currentUrl } from './router.ts'

import type { PageInfo } from '../logic/page-model-def.ts'
import type { PageModelDef, PageModelPeers } from '../logic/page-model-def.ts'
import type { Tagged } from '../logic/result.ts'
import type { KitScope, PageLifecycle } from '../runtime/query-scope.ts'

type Instance<Model, Msg> = readonly [
    state: Accessor<Model>,
    send: (msg: Msg) => void,
]

/**
 * A page model's `init` as `createModel` takes it: a function `init` gets
 * the page (`{ url }`: path and query, the same on the server and in the
 * browser), so page models need no view import to read the URL.
 */
function pageInit<T>(init: T | ((page: PageInfo) => T)): T | (() => T) {
    if (typeof init !== 'function') return init
    // `init` is the spec's function form (a value form is never a function).
    const read = init as (page: PageInfo) => T
    return () => read({ url: currentUrl() })
}

/** The model `init` describes (without its Commands): what the server rendered. */
function initModelOf<Model>(init: unknown): Model {
    const out =
        typeof init === 'function' ? untrack(init as () => unknown) : init
    const isTuple =
        Array.isArray(out) &&
        out.length === 2 &&
        Array.isArray(out[1]) &&
        !Array.isArray(out[0])
    return (isTuple ? out[0] : out) as Model
}

/**
 * A persisted page model as a later page's islands see it during that
 * page's hydration pass: `init` until the pass ends (the server rendered
 * the new page from `init`, so hydration matches), then the live state.
 * One mask per instance per page (`scope.pageModelMasks`).
 */
function maskedUntilHydrated<Model>(
    scope: KitScope,
    page: PageLifecycle,
    def: object,
    live: Accessor<Model>,
    init: unknown
): Accessor<Model> {
    let masks = scope.pageModelMasks.get(page)
    if (!masks) {
        masks = new Map()
        scope.pageModelMasks.set(page, masks)
    }
    const existing = masks.get(def)
    if (existing) return existing as Accessor<Model>
    const initView = initModelOf<Model>(init)
    // Detached: a signal created under the asking island's owner must not
    // cost it a hydration id (the server never masks).
    const [shown, setShown] = runWithOwner(null, () =>
        createSignal<'init' | 'live'>('init')
    )!
    page.afterHydration(() => setShown('live'))
    const masked: Accessor<Model> = () =>
        shown() === 'live' ? live() : initView
    masks.set(def, masked as Accessor<unknown>)
    return masked
}

/**
 * Kit-internal: the page's instance of `def` in `scope`, created on first
 * use in a detached root named `pm-<name>`.
 *
 * Why detached: an island root's owner ids must be the same on the server
 * and in the browser. Which island asks first can differ (the server renders
 * islands in tree order; the browser hydrates them in DOM order; a lazy
 * island may ask later), so creating the model under the asking island's
 * owner would shift that island's ids. A detached root with its own id
 * namespace allocates nothing in any island.
 */
export function pageModelIn<Model, Msg, Cmd extends Tagged>({
    scope,
    def,
}: {
    readonly scope: KitScope
    readonly def: PageModelDef<Model, Msg, Cmd>
}): Instance<Model, Msg> {
    const existing = scope.pageModels.get(def) as
        | Instance<Model, Msg>
        | undefined
    if (existing) {
        // A persisted model from an earlier page, asked for during this page's
        // hydration pass: show `init` until the pass ends.
        const life = scope.pageModelLives.get(def)
        if (life && life.page !== scope.page && !scope.page.isHydrated()) {
            return [
                maskedUntilHydrated(
                    scope,
                    scope.page,
                    def,
                    existing[0],
                    pageInit(def.spec.init)
                ),
                existing[1],
            ]
        }
        return existing
    }
    const spec = def.spec
    const peers: PageModelPeers = {
        send: (other, msg) =>
            pageModelIn({
                scope,
                def: other as unknown as PageModelDef<
                    unknown,
                    typeof msg,
                    Tagged
                >,
            })[1](msg),
    }
    const options: AnyModelOptions<Model, Msg, Cmd> = {
        init: pageInit(spec.init),
        update: spec.update,
        commands: spec.commands,
        listens: spec.listens,
        urlChanged: spec.urlChanged,
        subscriptions: spec.subscriptions,
        onTrace: spec.onTrace
            ? (entry) => spec.onTrace?.(entry, peers)
            : undefined,
    }
    const page = scope.page
    const created = runWithOwner(null, () =>
        createRoot(
            (dispose) => {
                if (isServer)
                    return createModelIn(options, scope, pageStarter(scope))
                // Browser: disposable (client navigation disposes every page model
                // that isn't `persist`), and what its start returned (listens,
                // subscriptions) stops with it.
                const stops: Array<() => void> = []
                let alive = true
                onCleanup(() => {
                    alive = false
                    for (const stop of stops.splice(0)) stop()
                })
                scope.pageModelLives.set(def, {
                    dispose,
                    persist: spec.persist === true,
                    page,
                    section: scope.section,
                })
                return createModelIn(
                    options,
                    scope,
                    pageStarter(scope, { stops, alive: () => alive })
                )
            },
            { id: `pm-${spec.name}` }
        )
    )
    scope.pageModels.set(def, created)
    return created
}

/**
 * The page's shared model for `def`: `[state, send]`, the same pair in
 * every island (and in the static HTML around them) on this page.
 *
 * - Server (SSR, prerender): created once per request from `init`; the
 *   static HTML and every island render from that state.
 * - Browser: created once per page, by the first island that asks, from
 *   the same `init` (so hydration matches). Its init Commands, `listens`,
 *   `subscriptions` and `urlChanged` start after every island on the page
 *   has hydrated (never during the hydration pass).
 * - Static HTML outside islands is rendered once on the server and never
 *   updates: put what changes with the model in an island.
 *
 * @throws Outside `<AppScope>` (the page root, or an island root).
 *
 * @example
 * ```tsx
 * export default function TraceIsland() {
 *   const [trace, sendTrace] = usePageModel(tracePage);
 *   const [plan] = usePageModel(plannerPage);
 *   return <Badge>{traceBadge(trace(), plan())}</Badge>;
 * }
 * ```
 */
export function usePageModel<Model, Msg, Cmd extends Tagged>(
    def: PageModelDef<Model, Msg, Cmd>
): Instance<Model, Msg> {
    const scope = useKitScope()
    if (!scope) {
        throw new Error(
            `usePageModel(${def.spec.name}) needs <AppScope> (the page root) or an island root.`
        )
    }
    return pageModelIn({ scope, def })
}
