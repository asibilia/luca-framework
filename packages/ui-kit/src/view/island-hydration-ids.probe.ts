import { isServer } from '@solidjs/web'
/**
 * Hydration-id parity probe for island roots and page models. Run it twice:
 * `bun <this file>` (server build of Solid) and
 * `bun --conditions=browser <this file>` (client build);
 * `island-hydration-ids.test.ts` compares the two JSON outputs.
 *
 * An island root is `<Hydration id>` + `IslandBody` on the server and
 * `hydrate(() => IslandBody, el, { renderId: id })` in the browser: both are
 * an id-bearing root running `IslandBody`. Each scenario runs `IslandBody`
 * under `createRoot(..., { id })` and records the id of an owner created
 * inside the island component and of the next sibling after the body.
 *
 * Page models (`usePageModel`) are created on first use in a detached root
 * (`pm-<name>`), so whether the island creates the page model or finds it
 * already made (another island asked first; on the server, the static page
 * did) must not change the island's ids.
 */
import { createMemo, createRoot, getOwner } from 'solid-js'

import { IslandBody } from './island-root.ts'
import { componentStarter, createModelIn } from './model.ts'
import { pageModelIn, usePageModel } from './page-model.ts'

import { listen } from '../logic/listen.ts'
import { definePageModel } from '../logic/page-model-def.ts'
import { every } from '../logic/subscriptions.ts'
import { createKitScope } from '../runtime/query-scope.ts'

type Msg = { readonly _tag: 'Tick' } | { readonly _tag: 'Heard' }

function counterInit(): readonly [
    { readonly n: number },
    readonly { readonly _tag: 'Refetch'; readonly queryId: string }[],
] {
    return [{ n: 0 }, [{ _tag: 'Refetch', queryId: 'demo/q' }]]
}

/** A page model with everything that starts later: init Commands, listens, subscriptions. */
const counterPage = definePageModel<
    { readonly n: number },
    Msg,
    { readonly _tag: 'Refetch'; readonly queryId: string }
>({
    name: 'counter',
    init: () => counterInit(),
    update: (model, msg) => [
        msg._tag === 'Tick' ? { n: model.n + 1 } : model,
        [],
    ],
    listens: listen<Msg, never>('demo')({} as never),
    subscriptions: () => [
        every({ ms: 1000, toMessage: () => ({ _tag: 'Tick' }) as const }),
    ],
})

const otherPage = definePageModel<number, Msg>({
    name: 'other',
    init: 0,
    update: (n) => n,
})

function resolve(out: unknown): void {
    let value = out
    while (typeof value === 'function') value = (value as () => unknown)()
    if (Array.isArray(value)) value.forEach(resolve)
}

function islandIds(
    preCreate: boolean,
    models: 'one' | 'two' | 'attached'
): { inner?: string; after?: string } {
    const scope = createKitScope()
    if (preCreate) pageModelIn({ scope, def: counterPage })
    const ids: { inner?: string; after?: string } = {}
    createRoot(
        (dispose) => {
            const out = IslandBody({
                scope,
                site: null,
                component: () => {
                    if (models === 'attached') {
                        // The bug class: a shared model created under whichever island
                        // asks first (not detached) shifts that island's ids.
                        if (!preCreate)
                            createModelIn(
                                {
                                    ...counterPage.spec,
                                    init: counterInit,
                                    onTrace: undefined,
                                },
                                scope,
                                componentStarter
                            )
                    } else {
                        usePageModel(counterPage)
                    }
                    if (models === 'two') usePageModel(otherPage)
                    ids.inner =
                        createMemo(() => getOwner()?.id ?? undefined)() ??
                        undefined
                    return 'island'
                },
                props: {},
            })
            resolve(out)
            ids.after =
                createMemo(() => getOwner()?.id ?? undefined)() ?? undefined
            dispose()
        },
        { id: 'i3_' }
    )
    return ids
}

const created = islandIds(false, 'one')
const found = islandIds(true, 'one')
const twoModels = islandIds(false, 'two')
const attachedCreated = islandIds(false, 'attached')
const attachedFound = islandIds(true, 'attached')

console.log(
    JSON.stringify({
        build: isServer ? 'server' : 'client',
        createdInner: created.inner,
        createdAfter: created.after,
        foundInner: found.inner,
        foundAfter: found.after,
        twoInner: twoModels.inner,
        twoAfter: twoModels.after,
        attachedCreatedInner: attachedCreated.inner,
        attachedFoundInner: attachedFound.inner,
    })
)
