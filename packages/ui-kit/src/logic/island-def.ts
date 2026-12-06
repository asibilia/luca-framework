/**
 * The island table: every island root a page may render, by name, with how
 * it wakes. Plain data (lazy imports are thunks), so the server and the
 * island client entry both import it without loading any island.
 *
 * - `wake: "load"`: **hydrated** at page load. The server renders the
 *   island's real component (inside `<Hydration id>`), and the browser
 *   hydrates every such root in one pass, in one task, right after the
 *   page loads (solidjs/solid#3845: a root hydrated later silently replaces
 *   its server DOM).
 * - `wake: "visible" | "interaction" | "idle"`: **client-only**. The server
 *   renders the use site's `fallback` (real, semantic HTML); when the wake
 *   trigger fires, the browser renders the island fresh over it. Never a
 *   late hydrate. Its module may be client-only code (`*-island.lazy.tsx`,
 *   CodeMirror): the server never loads it.
 *
 * The wake is part of the table entry, not the use site, so a hydrated
 * island cannot be woken late and a lazy one cannot be hydrated: the API
 * has no way to ask for a late hydrate.
 */

/** When a page-level island starts: `load` hydrates at load; the rest are client-only renders. */
export type PageIslandWake = 'load' | 'visible' | 'interaction' | 'idle'

/** The lazy wakes (client-only renders over the server fallback). */
export type LazyIslandWake = Exclude<PageIslandWake, 'load'>

/**
 * JSON-only check for island props: every function (at any depth) becomes
 * `never`, so passing a callback is a type error. Plain data (records,
 * arrays, strings, numbers, booleans, null) passes through unchanged.
 */
export type Json<T> = T extends (...args: never[]) => unknown
    ? never
    : T extends object
      ? { readonly [K in keyof T]: Json<T[K]> }
      : T

/** An island module: its default export is the island component. */
export interface IslandModule<P> {
    readonly default: (props: P) => unknown
}

/** One table entry as written in `defineIslands({...})`. */
export interface IslandSpec<
    P = any,
    W extends PageIslandWake = PageIslandWake,
> {
    readonly wake: W
    readonly load: () => Promise<IslandModule<P>>
}

/** A table entry with its name: what `<Island of={...}>` takes. */
export interface IslandDef<P, W extends PageIslandWake = PageIslandWake> {
    readonly _tag: 'IslandDef'
    readonly name: string
    readonly wake: W
    readonly load: () => Promise<IslandModule<P>>
}

type PropsOfSpec<S> = S extends {
    readonly load: () => Promise<{
        readonly default: (props: infer P) => unknown
    }>
}
    ? P
    : never

type WakeOfSpec<S> = S extends { readonly wake: infer W extends PageIslandWake }
    ? W
    : never

/** The island table `defineIslands` returns. */
export type IslandTable<T extends Record<string, IslandSpec>> = {
    readonly [K in keyof T]: IslandDef<PropsOfSpec<T[K]>, WakeOfSpec<T[K]>>
}

/**
 * Declares the app's island table (`src/islands.ts`). Read by pages
 * (`<Island of={islands.planner} props={...} />`) and by the island client
 * entry (`startIslands({ table: islands, site })`), which finds each root's module by
 * its name. Like the route table, every lazy import is a thunk: each island
 * is its own client chunk, loaded only on pages that render it.
 *
 * @example
 * ```ts
 * export const islands = defineIslands({
 *   planner: { wake: "load", load: () => import("./features/planner/planner-island.tsx") },
 *   dpsChart: { wake: "interaction", load: () => import("./islands/live-demo-dps-chart-island.lazy.tsx") },
 * });
 * ```
 */
export function defineIslands<const T extends Record<string, IslandSpec>>(
    specs: T
): IslandTable<T> {
    const table: Record<string, IslandDef<unknown>> = {}
    for (const [name, spec] of Object.entries(specs)) {
        table[name] = {
            _tag: 'IslandDef',
            name,
            wake: spec.wake,
            load: spec.load,
        }
    }
    return table as IslandTable<T>
}

/** Island root element attributes (server markup, read by the client entry). */
export const ISLAND_ATTR = {
    name: 'data-kit-island',
    id: 'data-kit-island-id',
    props: 'data-kit-props',
    wake: 'data-kit-wake',
    state: 'data-island-state',
    /** `<Island persist>`: the key (island name + JSON props) a client navigation keeps it by. */
    persist: 'data-kit-persist',
} as const

/** The class every island root element carries (`display: contents` in `@alecsibilia/ui-kit/ui`). */
export const ISLAND_CLASS = 'kit-island'
