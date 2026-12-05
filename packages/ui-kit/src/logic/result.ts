export interface Tagged {
    readonly _tag: string
}

export type TagHandlers<T extends Tagged, R> = {
    readonly [K in T['_tag']]: (value: Extract<T, { readonly _tag: K }>) => R
}

/**
 * Exhaustive discriminated-union matcher over `_tag`.
 * Zero runtime dependency on Effect — safe for browser bundles.
 */
export function matchTag<T extends Tagged, R>(
    value: T,
    handlers: {
        readonly [K in T['_tag']]: (
            value: Extract<T, { readonly _tag: K }>
        ) => R
    }
): R {
    const handler = handlers[value._tag as T['_tag']] as unknown as
        | ((v: T) => R)
        | undefined
    if (!handler) {
        throw new Error(`Unhandled tag: ${String(value._tag)}`)
    }
    return handler(value)
}

export type Ok<T> = {
    readonly _tag: 'Ok'
    readonly value: T
}

export type Err<E extends Tagged> = {
    readonly _tag: 'Err'
    readonly error: E
}

export type Result<T, E extends Tagged> = Ok<T> | Err<E>

export function ok<T>(value: T): Ok<T> {
    return { _tag: 'Ok', value }
}

export function err<E extends Tagged>(error: E): Err<E> {
    return { _tag: 'Err', error }
}

export function isOk<T, E extends Tagged>(
    result: Result<T, E>
): result is Ok<T> {
    return result._tag === 'Ok'
}

export function isErr<T, E extends Tagged>(
    result: Result<T, E>
): result is Err<E> {
    return result._tag === 'Err'
}
