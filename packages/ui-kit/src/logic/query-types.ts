import type { Tagged } from './result.ts'

/**
 * Minimum shape every expected `<Query>` failure must have: a `_tag`
 * discriminant plus a user-safe `message`. Effect `Schema.TaggedError`s that
 * declare `message: Schema.String` satisfy this once they pass through
 * `runEffectResult` (as `PlainTaggedError<E>`).
 */
export interface QueryFailure extends Tagged {
    readonly message: string
}

/**
 * Synthetic error `<Query>` hands to its `error` cases when loading failed in
 * a way the query's typed `E` does not describe: a thrown error, an Effect
 * defect, or a network/RPC failure. The original error is logged to the
 * console and never shown to the user.
 */
export interface UnexpectedQueryError {
    readonly _tag: 'Unexpected'
    readonly message: string
}

/** Message shown for every `Unexpected` query error. */
export const UNEXPECTED_QUERY_MESSAGE = 'Something went wrong.'

/** The one `Unexpected` value the kit reports for a thrown failure. */
export const UNEXPECTED_QUERY_ERROR: UnexpectedQueryError = {
    _tag: 'Unexpected',
    message: UNEXPECTED_QUERY_MESSAGE,
}

/**
 * Everything a `<Query>` can fail with: the query's typed failures `E` plus
 * `UnexpectedQueryError`. Discriminated by `_tag`, so `<Query error={...}>`
 * case objects and `listen(...)` `failed` handlers must cover `Unexpected`.
 */
export type QueryError<E extends Tagged> = E | UnexpectedQueryError
