/**
 * Import-free query identity helpers, shared by registries (`query-def.ts`),
 * the scope (`query-scope.ts`), `listen(...)` and the `Refetch` Command.
 * Safe for `.model.ts` files.
 *
 * - A **query id** is `"<registry id>/<query name>"` (e.g. `"planner/plan"`):
 *   unique across registries, so two features that both name a query `plan`
 *   never cross-talk.
 * - An **input key** is the query input serialized as JSON (`""` for no
 *   input): two inputs of one query are two separate outcomes / caches.
 */

/** `"<registry>/<name>"`. */
export function queryIdOf({
    registry,
    name,
}: {
    readonly registry: string
    readonly name: string
}): string {
    return `${registry}/${name}`
}

/**
 * Serializes a query input for keys. `undefined` (no input) is `""`;
 * anything JSON cannot encode is `"[unserializable]"`.
 *
 * @example
 * ```ts
 * inputKeyOf({ simulateOverload: true }); // '{"simulateOverload":true}'
 * inputKeyOf(undefined); // ""
 * ```
 */
export function inputKeyOf(input: unknown): string {
    if (input === undefined) return ''
    try {
        return JSON.stringify(input) ?? ''
    } catch {
        return '[unserializable]'
    }
}
