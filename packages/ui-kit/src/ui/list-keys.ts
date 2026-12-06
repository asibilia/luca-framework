/**
 * List identity helpers for `<For>` in the UI kit.
 *
 * Every kit list is keyed by a stable id (`keyed={byId}`), so a row is
 * mounted once per id and updated in place when its data changes. Callers
 * may rebuild the array (fresh objects from a selector) on every change
 * without remounting rows: Solid's `<For keyed={fn}>` keeps the row and swaps
 * the item behind its accessor.
 *
 * Pure (no Solid import), so probes under `bun --conditions=browser` can use
 * the exact key function the components use.
 */

/** Key function for items with a stable `id`. */
export function byId(item: { readonly id: string | number }): string | number {
    return item.id
}

/**
 * A live read-only view over a row accessor: every property read goes
 * through `read()`, so bindings created once per row (e.g. by a
 * `DataTable` column `render`) stay reactive while the row is kept.
 *
 * @param read - Accessor of the current row value (an object).
 * @returns A proxy that reads through `read()`.
 *
 * @example
 * ```ts
 * const row = liveView(() => rows()[0]);
 * row.name; // always the current row's name
 * ```
 */
export function liveView<T extends object>(read: () => T): T {
    return new Proxy({} as T, {
        get: (_target, key) => Reflect.get(read(), key),
        has: (_target, key) => key in read(),
        ownKeys: () => Reflect.ownKeys(read()),
        getOwnPropertyDescriptor: (_target, key) => {
            const descriptor = Reflect.getOwnPropertyDescriptor(read(), key)
            return descriptor
                ? { ...descriptor, configurable: true }
                : undefined
        },
        set: () => false,
        deleteProperty: () => false,
    })
}
