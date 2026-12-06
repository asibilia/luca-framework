import { isServer } from '@solidjs/web'
/**
 * Hydration-id parity probe for `<Query>`'s side effects. Run it twice:
 * `bun <this file>` (server build of Solid) and
 * `bun --conditions=browser <this file>` (client build);
 * `query-hydration-ids.test.ts` compares the two JSON outputs.
 *
 * Solid 2 names owners and DOM hydration keys by position among the parent
 * owner's children, and the server's effects / `onSettled` allocate ids too.
 * Each scenario creates the kit's effects under an id-bearing root, then
 * records the id of the next sibling: server and client must agree, or the
 * client misses the server-rendered DOM after it ("Hydration key miss").
 * The `gatedControl` scenario reproduces the old bug (an `isServer`-gated
 * effect) so the test proves it can detect drift.
 */
import { createEffect, createMemo, createRoot, getOwner } from 'solid-js'

import {
    createOutcomePublisher,
    createUnexpectedWatchers,
} from './query-effects.ts'

import { createKitScope } from '../runtime/query-scope.ts'

function nextSiblingId(setup: () => void): string | undefined {
    let id: string | undefined
    createRoot(
        (dispose) => {
            setup()
            createMemo(() => {
                id = getOwner()?.id ?? undefined
                return id
            })()
            dispose()
        },
        { id: 'q' }
    )
    return id
}

const scope = createKitScope()
const key = () => 'planner/simStats:{}#0'

console.log(
    JSON.stringify({
        build: isServer ? 'server' : 'client',
        publisher: nextSiblingId(() =>
            createOutcomePublisher(
                scope,
                'planner/simStats',
                () => '{}',
                key,
                () => ({ _tag: 'Ok', value: 1 })
            )
        ),
        unexpectedWatchers: nextSiblingId(() =>
            createUnexpectedWatchers(
                scope,
                'planner/simStats',
                '{}',
                key,
                key(),
                () => {}
            )
        ),
        gatedControl: nextSiblingId(() => {
            if (!isServer) createEffect(key, () => {})
        }),
    })
)
