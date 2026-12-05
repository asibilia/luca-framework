/**
 * Dedupe-cache probe for `<Query>`'s shared read (`createSharedRead`), on
 * the browser build of Solid (`bun --conditions=browser <this file>`);
 * `query-shared-read.test.ts` asserts on the JSON it prints.
 *
 * While hydrating, Solid runs a memo's compute only to track dependencies
 * (fetch/Promise mocked) and adopts the server answer, so the promise the
 * query returns then never settles. The probe stands that in with a
 * never-settling promise and checks it is not left in the dedupe cache,
 * where a later same-key `<Query>` would pick it up and hang.
 */
import * as solid from 'solid-js'
import { createRoot, flush } from 'solid-js'

import { createSharedRead } from './query-effects.ts'

import { createKitScope } from '../runtime/query-scope.ts'

function mountRead(hydrating: boolean) {
    const scope = createKitScope()
    let runs = 0
    const run = () => {
        runs += 1
        return new Promise<number>(() => {})
    }
    // `sharedConfig` is a runtime export of the client build that the public
    // typings omit; it holds the `hydrating` flag `isHydrating()` reads.
    const config = (
        solid as unknown as { sharedConfig: { hydrating?: boolean } }
    ).sharedConfig
    const previous = config.hydrating
    config.hydrating = hydrating
    let dispose = () => {}
    try {
        createRoot((d) => {
            dispose = d
            const read = createSharedRead(
                scope,
                () => 'character:"x"@',
                () => 0,
                run
            )
            try {
                read()
            } catch {
                // pending: no value yet
            }
        })
        flush()
    } finally {
        config.hydrating = previous
    }
    const cachedAfterMount = scope.queries.size()
    // A later reader of the same key (e.g. a panel mounted after hydration).
    const later = scope.queries.acquire('character:"x"@', run)
    later.release()
    dispose()
    return { cachedAfterMount, runs }
}

console.log(
    JSON.stringify({ hydrating: mountRead(true), client: mountRead(false) })
)
