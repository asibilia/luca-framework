import { Cause, Effect, Exit, Layer, Option } from 'effect'

import { err, ok, type Result, type Tagged } from '../logic/result.ts'

/**
 * Runs Effect programs for server functions and turns their outcome into the
 * plain `Result` that crosses the wire.
 */

/**
 * Converts a tagged error (including Effect `Schema.TaggedError` class instances)
 * into a plain, JSON/seroval-serializable tagged object so it crosses Solid's
 * `"use server"` boundary with zero Effect runtime in the browser. `name`
 * is the `Error` name and is dropped, unless the class declares it as a
 * field and marks that with `declare readonly '~nameIsData': true`.
 */
export type PlainTaggedError<E extends Tagged> = E extends Tagged
    ? { readonly [K in keyof E as WireKey<E, K>]: E[K] } & {
          readonly _tag: E['_tag']
      }
    : never

/** Keys an `Error` carries that never cross the wire. */
type ErrorOnlyKey =
    | symbol
    | `~${string}`
    | 'stack'
    | 'cause'
    | 'toJSON'
    | 'toString'

/** `K` when it crosses the wire as a field of `E`, else `never`. */
type WireKey<E, K extends keyof E> = K extends 'name'
    ? E extends { readonly '~nameIsData': true }
        ? K
        : never
    : K extends ErrorOnlyKey
      ? never
      : E[K] extends (...args: never[]) => unknown
        ? never
        : K

const OMITTED_ERROR_KEYS: ReadonlySet<string> = new Set([
    'name',
    'stack',
    'cause',
    'toJSON',
    'toString',
])

function isForwardableKey(key: string): boolean {
    return !OMITTED_ERROR_KEYS.has(key) && !key.startsWith('~')
}

/** A schema-declared `name` field is data (a file's name), not the `Error` name. */
function isForwardableField(key: string): boolean {
    return key === 'name' || isForwardableKey(key)
}

/**
 * Field names declared by an Effect `Schema.TaggedError` class (exposed as the
 * static `fields` record), or `undefined` for plain tagged objects.
 */
function declaredFieldNames(error: object): readonly string[] | undefined {
    const ctor = (
        error as { readonly constructor?: { readonly fields?: unknown } }
    ).constructor
    const fields = ctor?.fields
    return fields !== null && typeof fields === 'object'
        ? Object.keys(fields)
        : undefined
}

/**
 * Copies ONLY `_tag`, `message`, and the schema-declared fields of a tagged
 * error into a fresh plain object (a declared `name` field included). Never
 * forwards `stack`, `cause`, the `Error` `name`,
 * symbol keys, Effect internals (keys starting with `~`), engine extras (`line`, `sourceURL`, ...)
 * or functions. Plain (non-class) tagged objects fall back to their own
 * enumerable keys with the same exclusions.
 */
function toPlainTaggedError<E extends Tagged>(error: E): PlainTaggedError<E> {
    const source = error as unknown as Record<string, unknown>
    const plain: Record<string, unknown> = { _tag: error._tag }
    const declared = declaredFieldNames(error)
    const forwardable = declared ? isForwardableField : isForwardableKey
    for (const key of declared ?? Object.keys(error)) {
        if (key === '_tag' || !forwardable(key)) continue
        const val = source[key]
        if (val !== undefined && typeof val !== 'function') {
            plain[key] = val
        }
    }
    const maybeMessage = source.message
    if (typeof maybeMessage === 'string' && maybeMessage.length > 0) {
        plain.message = maybeMessage
    }
    return plain as PlainTaggedError<E>
}

/** Message carried by the sanitized error thrown for unexpected defects. */
export const UNEXPECTED_SERVER_ERROR_MESSAGE = 'Unexpected server error'

/**
 * Runs an Effect 4.2 program with the provided Layer, catches expected typed
 * failures (`_tag`), and returns a plain JSON-serializable `Result<A, E>`.
 * Expected failures are reduced to `_tag`, `message` and their schema-declared
 * fields (see `toPlainTaggedError`) so no stack, cause or Effect internals
 * cross the `"use server"` boundary.
 *
 * `layer` is meant to be built once at module level (it holds no
 * per-request value); `requestLayer`, when given, is the one thing built
 * per call, typically `Layer.succeed(Bindings, env)` for this request's
 * Worker bindings, which `layer`'s services read when they run.
 *
 * Unexpected defects / interruptions are logged server-side with the full
 * cause, then rethrown as a fresh `Error(UNEXPECTED_SERVER_ERROR_MESSAGE)`
 * with no stack details or cause attached, so `<Query>` shows its
 * `{ _tag: "Unexpected" }` error without leaking server internals.
 *
 * @example
 * ```ts
 * const result = await runEffectResult({ effect: getPlanProgram("x"), layer: AppLayer, requestLayer: Bindings.layer(env) });
 * // { _tag: "Err", error: { _tag: "PlanNotFound", planId: "x", message: "..." } }
 * ```
 */
export async function runEffectResult<A, E extends Tagged, R, R2 = never>({
    effect,
    layer,
    requestLayer,
}: {
    readonly effect: Effect.Effect<A, E, R | R2>
    readonly layer: Layer.Layer<R>
    readonly requestLayer?: Layer.Layer<R2>
}): Promise<Result<A, PlainTaggedError<E>>> {
    const withServices = Effect.provide(effect, layer) as Effect.Effect<
        A,
        E,
        R2
    >
    const provided = (
        requestLayer === undefined
            ? withServices
            : Effect.provide(withServices, requestLayer)
    ) as Effect.Effect<A, E>
    const exit = await Effect.runPromiseExit(provided)

    if (Exit.isSuccess(exit)) {
        return ok(exit.value)
    }

    const failureOpt = Cause.findErrorOption(exit.cause)
    if (Option.isSome(failureOpt)) {
        return err(toPlainTaggedError(failureOpt.value))
    }

    console.error(
        '[runEffectResult] Unexpected defect:\n' + Cause.pretty(exit.cause)
    )
    const sanitized = new Error(UNEXPECTED_SERVER_ERROR_MESSAGE)
    // Drop server stack frames so they can't be serialized to the browser.
    sanitized.stack = `Error: ${UNEXPECTED_SERVER_ERROR_MESSAGE}`
    throw sanitized
}
