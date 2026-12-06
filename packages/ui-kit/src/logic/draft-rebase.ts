/**
 * Edit forms over server data: what to do when a save loses a race.
 *
 * The kit's pattern (an edit form is a draft over a `<Query>` value):
 * 1. A save is a mutation with optimistic concurrency: the input carries the
 *    version the draft is based on, and the server fails with a typed
 *    `SaveConflict { expected_version, actual_version }` when it moved on.
 * 2. On `SaveConflict`, `update` keeps the draft (never throws the user's
 *    edits away), shows a notice, and returns a kit `Refetch` of the query.
 * 3. When the refetched value (version >= `actual_version`) arrives as a
 *    Message (`listen`), `update` calls `rebaseDraft({ base, mine, theirs })`:
 *    a three-way merge per field. Fields the user changed keep the user's
 *    value (their edits on top); fields they didn't touch take the server's
 *    new value. The merged draft is based on the new version and is saved
 *    again (last writer wins per field the user touched).
 *
 * Pure and framework-free (`@alecsibilia/ui-kit/logic`), so a `.model.ts` uses it and
 * `bun test` covers it.
 */

/** The typed failure a versioned save returns when the server moved on. */
export interface SaveConflictError {
    readonly _tag: 'SaveConflict'
    readonly expected_version: number
    readonly actual_version: number
    readonly message: string
}

/** What `rebaseDraft` did, field by field (field names of the record). */
export interface Rebased<T> {
    /** The user's edits on top of the server's new value. */
    readonly merged: T
    /** Fields the user changed: their value wins. */
    readonly kept: readonly (keyof T & string)[]
    /** Fields the user changed that the server also changed (the user's value won). */
    readonly overrode: readonly (keyof T & string)[]
    /** Fields the user didn't touch that the server changed (the server's value taken). */
    readonly took: readonly (keyof T & string)[]
    /** Nothing left to save: the merge equals the server's value. */
    readonly unchanged: boolean
}

function same(a: unknown, b: unknown): boolean {
    return a === b || JSON.stringify(a) === JSON.stringify(b)
}

/**
 * Three-way merge of a flat record: `base` is what the draft started from
 * (the server's value at the draft's version), `mine` the draft, `theirs`
 * the server's newer value. Fields compare by value (`===`, then JSON).
 *
 * @example
 * ```ts
 * const r = rebaseDraft({ base: {
 *     base: { head: "a", hands: "b" },
 *     mine: { head: "x", hands: "b" },
 *     theirs: { head: "a", hands: "y" },
 * } });
 * r.merged; // { head: "x", hands: "y" }: my head edit on top, their hands change kept
 * r.kept;   // ["head"]
 * r.took;   // ["hands"]
 * ```
 */
export function rebaseDraft<T extends Readonly<Record<string, unknown>>>({
    base,
    mine,
    theirs,
}: {
    readonly base: T
    readonly mine: T
    readonly theirs: T
}): Rebased<T> {
    const merged: Record<string, unknown> = { ...theirs }
    const kept: string[] = []
    const overrode: string[] = []
    const took: string[] = []
    const keys = new Set([
        ...Object.keys(base),
        ...Object.keys(mine),
        ...Object.keys(theirs),
    ])
    for (const key of keys) {
        const mineChanged = !same(mine[key], base[key])
        const theirsChanged = !same(theirs[key], base[key])
        if (mineChanged) {
            merged[key] = mine[key]
            kept.push(key)
            if (theirsChanged && !same(theirs[key], mine[key]))
                overrode.push(key)
        } else if (theirsChanged) {
            took.push(key)
        }
    }
    const unchanged = [...keys].every((key) => same(merged[key], theirs[key]))
    return {
        merged: merged as T,
        kept: kept as (keyof T & string)[],
        overrode: overrode as (keyof T & string)[],
        took: took as (keyof T & string)[],
        unchanged,
    }
}

/** Whether a refetched server value is new enough to rebase a conflicted draft on. */
export function caughtUpWith({
    conflict,
    server,
}: {
    readonly conflict: { readonly actual_version: number }
    readonly server: { readonly version: number }
}): boolean {
    return server.version >= conflict.actual_version
}
