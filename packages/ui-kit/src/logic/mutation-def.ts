import type { QueryDef } from './query-def.ts'
import { queryIdOf } from './query-key.ts'
import type { Result as ResultValue, Tagged } from './result.ts'

const MUTATION_BRAND: unique symbol = Symbol('our.kit.mutation')

/**
 * Branded write definition produced only by `createMutationRegistry(...)`.
 * Command handlers run it with `ctx.mutate({ mutation: def, input, toMessage })`; on
 * success the kit refetches every query in `invalidates`.
 */
export interface MutationDef<
    Input,
    T,
    E extends Tagged,
    Id extends string = string,
> {
    readonly [MUTATION_BRAND]: true
    /** `"<registry id>/<name>"`, e.g. `"planner/saveDraft"`. */
    readonly id: Id
    readonly name: string
    readonly run: (
        input: Input
    ) => Promise<ResultValue<T, E>> | ResultValue<T, E>
    /**
     * The server function's plain-HTTP form address (Solid's reference
     * `url`): where `<Form mutation={...}>` posts without JS. `""` when the
     * function is not a server function (tests).
     */
    readonly url: string
    /** Queries refetched (every input) after an `Ok` result. */
    readonly invalidates: readonly QueryDef<any, any, any>[]
    /**
     * After an `Ok` result, who is looking or what they may do changed
     * (sign-in, sign-out, rename, a membership change by the actor): the kit
     * reopens the page's live room sockets and tells this origin's other tabs
     * to reopen theirs, so rooms see the new identity and re-run
     * `authorize(...)`.
     */
    readonly changesAccess: boolean
}

/** A server function reference's form address (`fn.url`), or `""`. */
function formUrlOf(fn: unknown): string {
    const url = (fn as { readonly url?: unknown }).url
    return typeof url === 'string' ? url : ''
}

type AnyMutationFn = (
    input: any
) => Promise<ResultValue<any, any>> | ResultValue<any, any>

/** One entry of `createMutationRegistry`: the server function and what it makes stale. */
export interface MutationSpec<Fn extends AnyMutationFn> {
    readonly run: Fn
    readonly invalidates: readonly QueryDef<any, any, any>[]
    /** Sign-in / sign-out / rename / membership: reopen live rooms after `Ok` (see `MutationDef.changesAccess`). */
    readonly changesAccess?: true
}

type ResultOf<Fn extends AnyMutationFn> = Awaited<ReturnType<Fn>>

export type MutationRegistry<
    Id extends string,
    Specs extends Record<string, MutationSpec<AnyMutationFn>>,
> = {
    readonly [K in keyof Specs & string]: MutationDef<
        Parameters<Specs[K]['run']>[0],
        ResultOf<Specs[K]['run']> extends ResultValue<infer T, any> ? T : never,
        ResultOf<Specs[K]['run']> extends ResultValue<any, infer E> ? E : never,
        `${Id}/${K}`
    >
}

/**
 * Declares a feature's writes next to its reads (the mirror of
 * `createQueryRegistry`). Each entry is a `"use server"` function and the
 * queries it makes stale. Command handlers call `ctx.mutate(...)`; the
 * result returns as a Message and, after `Ok`, the kit refetches the
 * invalidated queries in the page's `<AppScope>` (like a Remix action
 * revalidating loaders).
 *
 * @example
 * ```ts
 * export const plannerMutations = createMutationRegistry({ id: "planner", mutations: {
 *   saveDraft: { run: saveDraft, invalidates: [plannerQueries.plan] },
 * } });
 *
 * // planner.commands.ts
 * PersistDraft: (cmd, ctx) =>
 *   ctx.mutate({ mutation: plannerMutations.saveDraft, input: { planId, version, slots }, toMessage: (result) =>
 *     result._tag === "Ok" ? { _tag: "SaveSucceeded", ... } : { _tag: "SaveFailed", ... } }),
 * ```
 */
export function createMutationRegistry<
    const Id extends string,
    const Specs extends Record<string, MutationSpec<AnyMutationFn>>,
>({
    id,
    mutations: specs,
}: {
    readonly id: Id
    readonly mutations: Specs
}): MutationRegistry<Id, Specs> {
    const registry: Record<string, MutationDef<unknown, unknown, Tagged>> = {}
    for (const name of Object.keys(specs)) {
        const spec = specs[name]!
        registry[name] = {
            [MUTATION_BRAND]: true,
            id: queryIdOf({ registry: id, name }),
            name,
            run: spec.run,
            url: formUrlOf(spec.run),
            invalidates: spec.invalidates,
            changesAccess: spec.changesAccess === true,
        }
    }
    return registry as MutationRegistry<Id, Specs>
}
