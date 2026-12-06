import {
    announceViewerChange,
    createRoomHub,
    type RoomHub,
} from './room-hub.ts'

import type { Tagged } from '../logic/result.ts'

/**
 * Plain, framework-free building blocks behind `<AppScope>`: the per-scope
 * query dedupe cache ("Way 1" shared reads), the query outcome channel
 * ("Way 2" outcomes -> Messages) and the invalidation table (`Refetch`,
 * mutation `invalidates`). Zero Solid imports, so they are unit-testable
 * in `bun test` and contain no module-level state: every `createKitScope()`
 * call returns fresh instances (one per SSR request / browser page).
 */

/** How a registry query settled: a success value or a failure (typed or `Unexpected`). */
export type QueryOutcome =
    | { readonly _tag: 'Succeeded'; readonly value: unknown }
    | { readonly _tag: 'Failed'; readonly error: Tagged }

/** One outcome published by a `<Query>` for one query + input. */
export interface QueryOutcomeEvent {
    /** Query id `"<registry>/<name>"` (`createQueryRegistry`), e.g. `"planner/character"`. */
    readonly queryId: string
    /** Serialized input (`inputKeyOf`); `""` for no input. */
    readonly inputKey: string
    /** Dedupe key of the execution (query id + input + generation). */
    readonly key: string
    readonly outcome: QueryOutcome
}

export type QueryOutcomeListener = (event: QueryOutcomeEvent) => void

/**
 * Kit-owned pub/sub for query outcomes, keyed by query id + input key.
 *
 * - `publish` skips an event identical (same key + same serialized outcome)
 *   to the latest one for that query + input, so two panels sharing one
 *   fetch, or the SSR value re-read by several boundaries after hydration,
 *   notify once.
 * - `subscribe` replays the latest outcome of every query + input, oldest
 *   first (so the most recent outcome is heard last), to the new
 *   listener (late subscribers, e.g. a panel streamed in after the query
 *   settled, still learn the current state) and returns an unsubscribe
 *   function. Two inputs of one query keep two latest outcomes: neither
 *   overwrites the other.
 */
export interface QueryOutcomeChannel {
    readonly publish: (event: QueryOutcomeEvent) => void
    readonly subscribe: (listener: QueryOutcomeListener) => () => void
    /** Latest published outcome for a query + input (for tests / debugging). */
    readonly latest: (
        queryId: string,
        inputKey?: string
    ) => QueryOutcomeEvent | undefined
    /**
     * Forgets every latest outcome (listeners stay). A client navigation
     * calls it: the old page's reads are not the new page's truth, and a
     * persisted model's `listens` should hear the new page's outcomes, not a
     * replay of the old ones.
     */
    readonly forget: () => void
}

function outcomeSignature(event: QueryOutcomeEvent): string {
    try {
        return `${event.key}|${JSON.stringify(event.outcome)}`
    } catch {
        return `${event.key}|${event.outcome._tag}|[unserializable]`
    }
}

const slotOf = (queryId: string, inputKey: string): string =>
    `${queryId}\n${inputKey}`

/**
 * Creates an isolated outcome channel (see `QueryOutcomeChannel`).
 *
 * @example
 * ```ts
 * const channel = createQueryOutcomeChannel();
 * const stop = channel.subscribe((e) => console.log(e.queryId, e.inputKey, e.outcome._tag));
 * channel.publish({ queryId: "planner/character", inputKey: '"x"', key: 'planner/character:"x"#0',
 *   outcome: { _tag: "Succeeded", value: 1 } });
 * stop();
 * ```
 */
export function createQueryOutcomeChannel(): QueryOutcomeChannel {
    const latestBySlot = new Map<
        string,
        { readonly event: QueryOutcomeEvent; readonly signature: string }
    >()
    const listeners = new Set<QueryOutcomeListener>()

    return {
        publish: (event) => {
            const slot = slotOf(event.queryId, event.inputKey)
            const signature = outcomeSignature(event)
            if (latestBySlot.get(slot)?.signature === signature) return
            // Re-insert so replay order is publish order: a listener hearing every
            // input of a query ends on the newest outcome, not the first input's.
            latestBySlot.delete(slot)
            latestBySlot.set(slot, { event, signature })
            for (const listener of [...listeners]) listener(event)
        },
        subscribe: (listener) => {
            listeners.add(listener)
            for (const { event } of [...latestBySlot.values()]) listener(event)
            return () => {
                listeners.delete(listener)
            }
        },
        latest: (queryId, inputKey = '') =>
            latestBySlot.get(slotOf(queryId, inputKey))?.event,
        forget: () => {
            latestBySlot.clear()
        },
    }
}

/**
 * Refetch bookkeeping for one scope. `invalidate` bumps a generation; every
 * `<Query>` of that query (optionally only that input) folds the generation
 * into its dedupe key, so all of them move to one fresh execution together
 * (two panels, still one call) while showing the old value in place.
 */
export interface QueryInvalidations {
    /** Marks a query stale: every input, or only `inputKey`. */
    readonly invalidate: (queryId: string, inputKey?: string) => void
    /** Current generation of a query + input (starts at 0). */
    readonly generation: (queryId: string, inputKey: string) => number
    /** Called on every `invalidate` (`inputKey` undefined = every input). */
    readonly subscribe: (
        listener: (queryId: string, inputKey: string | undefined) => void
    ) => () => void
}

/**
 * Creates an isolated invalidation table (see `QueryInvalidations`).
 *
 * @example
 * ```ts
 * const inv = createQueryInvalidations();
 * inv.invalidate("planner/plan");
 * inv.generation("planner/plan", '"voltar-main"'); // 1
 * ```
 */
export function createQueryInvalidations(): QueryInvalidations {
    const allInputs = new Map<string, number>()
    const oneInput = new Map<string, number>()
    const listeners = new Set<
        (queryId: string, inputKey: string | undefined) => void
    >()
    return {
        invalidate: (queryId, inputKey) => {
            if (inputKey === undefined) {
                allInputs.set(queryId, (allInputs.get(queryId) ?? 0) + 1)
            } else {
                const slot = slotOf(queryId, inputKey)
                oneInput.set(slot, (oneInput.get(slot) ?? 0) + 1)
            }
            for (const listener of [...listeners]) listener(queryId, inputKey)
        },
        generation: (queryId, inputKey) =>
            (allInputs.get(queryId) ?? 0) +
            (oneInput.get(slotOf(queryId, inputKey)) ?? 0),
        subscribe: (listener) => {
            listeners.add(listener)
            return () => {
                listeners.delete(listener)
            }
        },
    }
}

/** Handle returned by `QueryCache.acquire`; call `release()` exactly once. */
export interface QueryCacheLease<R> {
    readonly value: R
    readonly release: () => void
}

/**
 * Ref-counted, in-flight + settled dedupe cache for query executions.
 *
 * - `acquire(key, run)` returns the existing entry's value when one is held
 *   for `key` (no second `run()`), otherwise calls `run()` once and stores it.
 * - `release()` drops one reference; an entry with zero references is removed
 *   on the next microtask, so a `<Query>` that re-runs with the same key in
 *   the same tick (e.g. `<Errored>` reset) re-uses it instead of refetching.
 * - `evict(key)` forgets the entry immediately (explicit retry).
 */
export interface QueryCache {
    readonly acquire: <R>(key: string, run: () => R) => QueryCacheLease<R>
    readonly evict: (key: string) => void
    /** Number of live entries (for tests / debugging). */
    readonly size: () => number
}

interface CacheEntry {
    readonly value: unknown
    refs: number
}

/**
 * Creates an isolated dedupe cache (see `QueryCache`). Never module-global:
 * `<AppScope>` creates one per SSR request and one per browser page.
 *
 * @example
 * ```ts
 * const cache = createQueryCache();
 * const a = cache.acquire("character:\"x\"@", () => fetchCharacter("x"));
 * const b = cache.acquire("character:\"x\"@", () => fetchCharacter("x")); // no second fetch
 * a.value === b.value; // true
 * ```
 */
export function createQueryCache(): QueryCache {
    const entries = new Map<string, CacheEntry>()

    const scheduleCollect = (key: string, entry: CacheEntry) => {
        queueMicrotask(() => {
            if (entry.refs === 0 && entries.get(key) === entry)
                entries.delete(key)
        })
    }

    return {
        acquire: <R>(key: string, run: () => R): QueryCacheLease<R> => {
            let entry = entries.get(key)
            if (!entry) {
                entry = { value: run(), refs: 0 }
                entries.set(key, entry)
            }
            const held = entry
            held.refs += 1
            let released = false
            return {
                value: held.value as R,
                release: () => {
                    if (released) return
                    released = true
                    held.refs -= 1
                    if (held.refs === 0) scheduleCollect(key, held)
                },
            }
        },
        evict: (key) => {
            entries.delete(key)
        },
        size: () => entries.size,
    }
}

/**
 * The page's lifecycle as the kit's page models see it. Page models are
 * created outside every island root, so Solid's `onSettled` (per owner)
 * can't tell them when the page is interactive: the island client entry
 * calls `markHydrated()` once every island root on the page has hydrated,
 * and only then do page models start their init Commands, `listens`,
 * `subscriptions` and `urlChanged`. On the server it is never called, so
 * nothing starts there.
 */
export interface PageLifecycle {
    /** Runs `start` once the page has hydrated (at once, on a microtask, if it already has). */
    readonly afterHydration: (start: () => void) => void
    /** Called once by the island client entry after the one hydration pass. */
    readonly markHydrated: () => void
    readonly isHydrated: () => boolean
}

export function createPageLifecycle(): PageLifecycle {
    let hydrated = false
    const waiting: Array<() => void> = []
    return {
        afterHydration: (start) => {
            if (hydrated) queueMicrotask(start)
            else waiting.push(start)
        },
        markHydrated: () => {
            if (hydrated) return
            hydrated = true
            for (const start of waiting.splice(0)) {
                try {
                    start()
                } catch (error) {
                    console.error('[page model] start failed:', error)
                }
            }
        },
        isHydrated: () => hydrated,
    }
}

/** How a page model instance lives in its scope (kit-internal, `usePageModel`). */
export interface PageModelLife {
    /** Disposes the model's detached root: stops its subscriptions, listens, timers. */
    readonly dispose: () => void
    /** Declared `persist: true`: survives client navigation. */
    readonly persist: boolean
    /** The page it was created on (a later page hydrates its islands against `init`). */
    readonly page: PageLifecycle
    /** The client-navigation section it was created in (`undefined`: a document route). A persisted model survives only within it. */
    readonly section: string | undefined
}

/** Everything `<AppScope>` provides to `<Query>` and `createModel`. */
export interface KitScope {
    readonly queries: QueryCache
    readonly outcomes: QueryOutcomeChannel
    readonly invalidations: QueryInvalidations
    /**
     * The page's models (`usePageModel`), one instance per definition per
     * scope (per SSR request, per browser page). Keys are the module-level
     * definitions; values are the created `[state, send]` pairs.
     */
    readonly pageModels: Map<object, unknown>
    /** Lifecycle of each page model in `pageModels` (browser only; same keys). */
    readonly pageModelLives: Map<object, PageModelLife>
    /** Persisted page models as a later page's islands see them during its pass (`usePageModel`). */
    readonly pageModelMasks: WeakMap<PageLifecycle, Map<object, unknown>>
    /**
     * The current page's lifecycle. One per document content: a client
     * navigation (`nextPage`) starts a new one for the next page's pass.
     */
    readonly page: PageLifecycle
    /**
     * The document's client-navigation section (`undefined` on a document
     * route, and on the server). Persisted page models and islands are
     * scoped to it: crossing sections is a full load.
     */
    readonly section: string | undefined
    /** Island roots rendered on this page so far (server: for unique ids). */
    readonly islands: { count: number }
    /**
     * The page's live room hub: one shared socket per room (`presence`,
     * `roomSaved`, `<LiveCursors>`, the collab part). Created on first use;
     * browser only (the kit never calls it on the server).
     */
    readonly rooms: () => RoomHub
    /**
     * The viewer changed (a `changesAccess` mutation succeeded): reopen this
     * page's room sockets and tell this origin's other tabs. No-op on the server.
     */
    readonly viewerChanged: () => void
    /**
     * Keeps every open room socket open (a room whose last user leaves is
     * parked, not closed) until the returned release runs; then rooms nobody
     * took back are closed. A client navigation holds the rooms across the
     * swap, so the next page's islands pick up a shared room without a
     * reconnect, and rooms only the old page used close. No-op without a hub.
     */
    readonly holdRooms: () => () => void
    /**
     * Client navigation only: the old page is gone, the next one is in
     * `section`. Disposes every page model not declared `persist: true` and
     * every model of another section (the runtime never swaps across
     * sections; this keeps the rule in the scope too), forgets the old
     * page's query outcomes, and starts a new page lifecycle for the next
     * pass. The scope itself (query cache, invalidations, persisted models,
     * room hub) lives as long as the document.
     */
    readonly nextPage: (section: string | undefined) => void
}

/**
 * Creates a fresh `KitScope`: one per SSR request, and one per browser
 * document (shared by every island root, and kept across client
 * navigations; see `nextPage`).
 */
export function createKitScope(
    options: { readonly section?: string | undefined } = {}
): KitScope {
    let hub: RoomHub | undefined
    let page = createPageLifecycle()
    let section = options.section
    const pageModels = new Map<object, unknown>()
    const pageModelLives = new Map<object, PageModelLife>()
    const outcomes = createQueryOutcomeChannel()
    return {
        queries: createQueryCache(),
        outcomes,
        invalidations: createQueryInvalidations(),
        pageModels,
        pageModelLives,
        pageModelMasks: new WeakMap(),
        get page() {
            return page
        },
        get section() {
            return section
        },
        islands: { count: 0 },
        rooms: () => {
            hub ??= createRoomHub()
            return hub
        },
        holdRooms: () => (hub ? hub.hold() : () => {}),
        nextPage: (nextSection) => {
            section = nextSection
            for (const [def, life] of [...pageModelLives]) {
                if (
                    life.persist &&
                    life.section !== undefined &&
                    life.section === nextSection
                )
                    continue
                pageModelLives.delete(def)
                pageModels.delete(def)
                try {
                    life.dispose()
                } catch (error) {
                    console.error('[page model] dispose failed:', error)
                }
            }
            outcomes.forget()
            page = createPageLifecycle()
        },
        viewerChanged: () => {
            if (typeof window === 'undefined') return
            if (hub) hub.viewerChanged()
            else announceViewerChange()
        },
    }
}
