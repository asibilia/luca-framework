import { isServer } from '@solidjs/web'
import {
    createEffect,
    createMemo,
    isHydrating,
    onCleanup,
    onSettled,
    untrack,
    type Accessor,
} from 'solid-js'

import {
    UNEXPECTED_QUERY_MESSAGE,
    type UnexpectedQueryError,
} from '../logic/query-types.ts'
import type { Result as ResultValue, Tagged } from '../logic/result.ts'
import type { KitScope, QueryOutcome } from '../runtime/query-scope.ts'

/**
 * Client-side side effects of `<Query>` (outcome publishing and Unexpected
 * recovery), kept JSX-free so `tests/probes/query-hydration-ids.probe.ts`
 * can run them under both the server and the browser build of Solid.
 *
 * Hydration rule: every primitive here is created on BOTH server and client.
 * Solid 2 names owners (and DOM hydration keys) by their position among the
 * parent owner's children, and the server's `createEffect` / `onSettled`
 * allocate an id too. Gating creation on `isServer` shifts the ids of
 * everything created after it under the same owner, and the client then
 * misses the server's DOM ("Hydration key miss", detached, inert subtree).
 * Gate the WORK inside the callbacks instead; effect halves never run on the
 * server anyway.
 *
 * `ssrSource: "client"` would also keep ids aligned and skip the server
 * compute, but in solid-js 2.0.4 its hydration wrapper calls an
 * `{ effect, error }` bundle as a function ("effectFn is not a function").
 */

/**
 * The async read behind `<Query>`: an async memo over `run()` that shares
 * one execution per `cacheKey` through the scope's dedupe cache (Way 1).
 * Re-runs when `cacheKey` or `attempt` changes; releases its lease on
 * re-run / disposal.
 *
 * While hydrating, Solid runs the compute only to track dependencies (with
 * `fetch` / `Promise` mocked) and adopts the server's serialized answer, so
 * the promise `run()` returns then never settles. It is NOT cached: a later
 * `<Query>` sharing the key would otherwise receive that dead promise and
 * stay pending forever. (Such a reader makes its own call instead.)
 *
 * @param scope - The nearest `<AppScope>`'s scope, or `null` (no dedupe).
 * @param cacheKey - Dedupe key accessor (query id + input + generation).
 * @param attempt - Retry counter; bumping it re-runs the read.
 * @param run - Executes the query (a server function call).
 * @returns The memo accessor (pending under `<Loading>`, throws to `<Errored>`).
 *
 * @example
 * ```ts
 * const data = createSharedRead(scope, cacheKey, attempt, () => def.execute(input));
 * ```
 */
export function createSharedRead<V>(
    scope: KitScope | null,
    cacheKey: Accessor<string>,
    attempt: Accessor<number>,
    run: () => Promise<V> | V
): Accessor<V> {
    return createMemo(() => {
        void attempt()
        const key = cacheKey()
        if (!scope || isHydrating()) return run()
        const lease = scope.queries.acquire(key, run)
        onCleanup(lease.release)
        // A fresh promise per reader: Solid stamps a settled promise it has
        // seen, and a memo handed an already-stamped promise adopts it
        // synchronously without serializing it. A reader inside an island
        // sharing a read with the static page around it (or another island)
        // must still put the value in its own hydration payload.
        const value = lease.value as unknown
        return isThenable(value) ? (value.then((v) => v) as V) : (value as V)
    })
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
    return typeof (value as { then?: unknown } | null)?.then === 'function'
}

/** The `{ _tag: "Unexpected" }` value `<Query>` reports for thrown failures. */
export const UNEXPECTED: UnexpectedQueryError = {
    _tag: 'Unexpected',
    message: UNEXPECTED_QUERY_MESSAGE,
}

function toOutcome(result: ResultValue<unknown, Tagged>): QueryOutcome {
    return result._tag === 'Ok'
        ? { _tag: 'Succeeded', value: result.value }
        : { _tag: 'Failed', error: result.error }
}

/**
 * Publishes every settled outcome of a `<Query>` read on the scope's
 * channel (Way 2). Client only: the effect half never runs during SSR, and
 * the first client publish happens after hydration with the hydrated value.
 *
 * @param scope - The nearest `<AppScope>`'s scope.
 * @param queryId - Query id (`"<registry>/<name>"`).
 * @param inputKey - Serialized input accessor.
 * @param cacheKey - Dedupe key accessor (query id + input + generation).
 * @param data - The `<Query>`'s async result memo.
 *
 * @example
 * ```ts
 * createOutcomePublisher(scope, "planner/character", inputKey, cacheKey, data);
 * ```
 */
export function createOutcomePublisher(
    scope: KitScope,
    queryId: string,
    inputKey: Accessor<string>,
    cacheKey: Accessor<string>,
    data: Accessor<ResultValue<unknown, Tagged>>
): void {
    createEffect(
        () => ({ key: cacheKey(), input: inputKey(), result: data() }),
        {
            effect: ({ key, input, result }) => {
                scope.outcomes.publish({
                    queryId,
                    inputKey: input,
                    key,
                    outcome: toOutcome(result),
                })
            },
            error: () => {
                scope.outcomes.publish({
                    queryId,
                    inputKey: untrack(inputKey),
                    key: untrack(cacheKey),
                    outcome: { _tag: 'Failed', error: UNEXPECTED },
                })
            },
        }
    )
}

/**
 * Wiring for a `<Query>`'s Unexpected (thrown) failure view, created inside
 * the `<Errored>` fallback:
 * - publishes `{ _tag: "Failed", error: Unexpected }` once settled (client
 *   only, and only inside `<AppScope>`);
 * - resets the boundary when `cacheKey` moves off `failedKey` (a Message
 *   moved on: a `Refetch` Command or a new `input`: that is how app code
 *   retries).
 *
 * @param scope - The nearest `<AppScope>`'s scope, or `null` outside one.
 * @param queryId - Query id (`"<registry>/<name>"`).
 * @param failedInputKey - The input key that failed (read once, untracked).
 * @param cacheKey - Live dedupe key accessor.
 * @param failedKey - The key that failed (read once, untracked).
 * @param reset - The `<Errored>` fallback's `reset`.
 *
 * @example
 * ```ts
 * createUnexpectedWatchers(scope, "planner/simStats", untrack(inputKey), cacheKey, untrack(cacheKey), reset);
 * ```
 */
export function createUnexpectedWatchers(
    scope: KitScope | null,
    queryId: string,
    failedInputKey: string,
    cacheKey: Accessor<string>,
    failedKey: string,
    reset: () => void
): void {
    onSettled(() => {
        if (isServer || !scope) return
        scope.outcomes.publish({
            queryId,
            inputKey: failedInputKey,
            key: failedKey,
            outcome: { _tag: 'Failed', error: UNEXPECTED },
        })
    })
    createEffect(cacheKey, (key) => {
        if (key !== failedKey) reset()
    })
}
