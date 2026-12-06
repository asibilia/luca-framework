import { hydrate, render } from '@solidjs/web'
import {
    createComponent,
    flush,
    onHydrationEnd,
    type Component,
} from 'solid-js'

import {
    ISLAND_ATTR,
    type IslandDef,
    type IslandModule,
    type LazyIslandWake,
    type PageIslandWake,
} from '../logic/island-def.ts'
import {
    onWake,
    recordInteractions,
    replayInto,
} from '../runtime/island-wake.ts'
import { type KitScope } from '../runtime/query-scope.ts'
import type { SiteSettings } from '../view/app-scope.ts'
import { ScopeProviders } from '../view/app-scope.ts'
import { IslandBody, lazyIsland } from '../view/island-root.ts'

/**
 * One hydration pass over a page's island roots: hydrated roots in one
 * synchronous loop, lazy roots on their wake trigger. `startIslands`
 * (`index.ts`) runs it on the first load, and client navigation
 * (`nav-client.ts`) on every swapped-in page.
 */

/** Any island table (`defineIslands`). */
export type AnyIslandTable = {
    readonly [name: string]: IslandDef<any, PageIslandWake>
}

/** A hydrated island root found in the page: element, id, module, props. */
export interface IslandRoot {
    readonly el: HTMLElement
    readonly id: string
    readonly def: IslandDef<unknown>
    /** The island module as a resolved `lazy` (preloaded before the pass). */
    readonly component: Component<object>
    readonly props: unknown
}

function readProps(el: HTMLElement): unknown {
    const text = el.getAttribute(ISLAND_ATTR.props)
    try {
        return text ? (JSON.parse(text) as unknown) : {}
    } catch (error) {
        console.error(
            `[islands] bad props on island "${el.getAttribute(ISLAND_ATTR.name)}":`,
            error
        )
        return {}
    }
}

/**
 * The one hydration pass, as a value that can run once. `hydrateAll` throws
 * if called again (or after the boot task), which is how "late hydration is
 * impossible" holds at runtime too: the kit never calls `hydrate` outside
 * this pass, and the pass cannot be re-entered.
 *
 * Kit-internal; exported for tests.
 */
export function createHydrationPass({
    scope,
    site,
    disposers,
}: {
    readonly scope: KitScope
    readonly site: SiteSettings | null
    /** Where each hydrated root's disposer goes (client navigation disposes them). */
    readonly disposers?: Map<Element, () => void>
}) {
    let used = false
    return {
        hydrateAll(roots: readonly IslandRoot[]): void {
            if (used) {
                throw new Error(
                    '[islands] late hydration: every island root hydrates in the first pass at load (solidjs/solid#3845). A lazy island is a client-only render.'
                )
            }
            used = true
            // Page models start once every root has hydrated (each reports from
            // its `onSettled`) and Solid's hydration phase is over (a write
            // while any root still claims DOM would render into the claim).
            const pageHydrated = () =>
                onHydrationEnd(() => scope.page.markHydrated())
            let waiting = roots.length
            const settledOne = () => {
                waiting -= 1
                if (waiting === 0) pageHydrated()
            }
            if (waiting === 0) {
                pageHydrated()
                return
            }
            // One synchronous loop: every root starts hydrating in this task.
            for (const root of roots) {
                let reported = false
                const report = () => {
                    if (reported) return
                    reported = true
                    settledOne()
                }
                try {
                    const dispose = hydrate(
                        () =>
                            createComponent(IslandBody, {
                                scope,
                                site,
                                component: root.component,
                                props: root.props,
                                onHydrated: report,
                            }),
                        root.el,
                        { renderId: root.id }
                    )
                    disposers?.set(root.el, dispose)
                } catch (error) {
                    console.error(
                        `[islands] hydrating "${root.def.name}" failed; its server HTML stays:`,
                        error
                    )
                    root.el.setAttribute(ISLAND_ATTR.state, 'failed')
                    report()
                }
            }
        },
    }
}

/** Client-only render of a lazy page island over its fallback, when it wakes. */
function wakeLazy(
    el: HTMLElement,
    def: IslandDef<unknown>,
    wake: LazyIslandWake,
    scope: KitScope,
    site: SiteSettings | null,
    disposers: Map<Element, () => void>
): void {
    const recorder = recordInteractions(el)
    let disposed = false
    let disposeRender: (() => void) | undefined
    const cancelWake = onWake(el, wake, () => {
        def.load().then(
            // A client render while Solid's hydration phase is open (an `idle`
            // wake can fire before slow hydrated roots settle) would take the
            // hydration path and throw: render only once the page has hydrated.
            (mod: IslandModule<unknown>) =>
                scope.page.afterHydration(() => {
                    if (disposed) return
                    recorder.stop()
                    const props = readProps(el)
                    el.replaceChildren()
                    disposeRender = render(
                        () =>
                            createComponent(ScopeProviders, {
                                scope,
                                site,
                                get children() {
                                    return createComponent(
                                        mod.default as (p: object) => never,
                                        props as object
                                    )
                                },
                            }),
                        el
                    )
                    flush()
                    el.setAttribute(ISLAND_ATTR.state, 'active')
                    replayInto(el, recorder.last())
                }),
            (error: unknown) => {
                console.error(
                    `[islands] failed to load "${def.name}"; keeping its fallback:`,
                    error
                )
                recorder.stop()
                el.setAttribute(ISLAND_ATTR.state, 'failed')
            }
        )
    })
    disposers.set(el, () => {
        disposed = true
        cancelWake()
        recorder.stop()
        disposeRender?.()
    })
}

/** What one islands pass leaves running (kit-internal; the client navigation runtime disposes it). */
export interface IslandsPass {
    /** Each island root element of the pass, with its disposer (hydrated root, lazy render, or pending wake). */
    readonly roots: Map<Element, () => void>
    /** Resolves once every hydrated root has hydrated and the page's models have started. */
    readonly ready: Promise<void>
}

/**
 * One islands pass over `root` (default: the document) in `scope`: loads
 * every hydrated island module, hydrates every root in one synchronous
 * loop, arms the lazy ones, and starts the page models once all have
 * hydrated. Roots in `skip` (persisted islands, already live) are left
 * alone. Kit-internal: `startIslands` runs it at load; the client
 * navigation runtime runs it once per swap, after `reopenHydration()`.
 */
export function runIslandsPass({
    table,
    site,
    scope,
    root,
    skip,
}: {
    readonly table: AnyIslandTable
    readonly site: SiteSettings | null
    readonly scope: KitScope
    readonly root?: ParentNode
    readonly skip?: ReadonlySet<Element>
}): IslandsPass {
    const roots = new Map<Element, () => void>()
    const ready = new Promise<void>((resolve) =>
        scope.page.afterHydration(resolve)
    )
    void hydrateRootsIn(table, site, scope, roots, root ?? document, skip)
    return { roots, ready }
}

export async function hydrateRootsIn(
    table: AnyIslandTable,
    site: SiteSettings | null,
    scope: KitScope,
    disposers: Map<Element, () => void>,
    rootNode: ParentNode,
    skip: ReadonlySet<Element> | undefined
): Promise<void> {
    const pass = createHydrationPass({ scope, site, disposers })
    const found = [
        ...rootNode.querySelectorAll<HTMLElement>(`[${ISLAND_ATTR.name}]`),
    ].filter((el) => !skip?.has(el))
    const eager: Array<{
        readonly el: HTMLElement
        readonly def: IslandDef<unknown>
    }> = []
    for (const el of found) {
        const name = el.getAttribute(ISLAND_ATTR.name) ?? ''
        const def = table[name] as IslandDef<unknown> | undefined
        if (!def) {
            console.error(`[islands] no island "${name}" in the island table`)
            continue
        }
        const wake = el.getAttribute(ISLAND_ATTR.wake)
        if (wake === null) {
            if (def.wake !== 'load') {
                console.error(
                    `[islands] "${name}" is a lazy island but its root has no wake`
                )
                continue
            }
            eager.push({ el, def })
        } else {
            // Lazy: the server HTML is its fallback; never hydrated.
            wakeLazy(
                el,
                def,
                def.wake === 'load' ? 'visible' : def.wake,
                scope,
                site,
                disposers
            )
        }
    }

    // One resolved `lazy` per island kind, preloaded: during the pass it
    // renders synchronously (a pending module would defer the root).
    const components = new Map<string, ReturnType<typeof lazyIsland>>()
    const componentOf = (def: IslandDef<unknown>) => {
        let component = components.get(def.name)
        if (!component) {
            component = lazyIsland(def.load)
            components.set(def.name, component)
        }
        return component
    }
    const loaded = await Promise.allSettled(
        eager.map((root) => componentOf(root.def).preload())
    )
    const roots: IslandRoot[] = []
    loaded.forEach((outcome, i) => {
        const root = eager[i]!
        if (outcome.status === 'rejected') {
            console.error(
                `[islands] failed to load "${root.def.name}"; its server HTML stays:`,
                outcome.reason
            )
            root.el.setAttribute(ISLAND_ATTR.state, 'failed')
            return
        }
        roots.push({
            el: root.el,
            id: root.el.getAttribute(ISLAND_ATTR.id) ?? '',
            def: root.def,
            component: componentOf(root.def),
            props: readProps(root.el),
        })
    })
    pass.hydrateAll(roots)
}
