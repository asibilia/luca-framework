import { inputKeyOf, queryIdOf } from './query-key.ts'
import type { Result as ResultValue, Tagged } from './result.ts'

const QUERY_BRAND: unique symbol = Symbol('our.kit.query')

/**
 * Branded, framework-controlled query definition produced exclusively by
 * `createQueryRegistry(...)`. Raw functions cannot satisfy `QueryDef` and are
 * rejected by `<Query query={...} />` at compile time.
 */
export interface QueryDef<
    Input,
    T,
    E extends Tagged,
    Id extends string = string,
> {
    readonly [QUERY_BRAND]: true
    /** `"<registry id>/<name>"`, e.g. `"planner/plan"`. */
    readonly id: Id
    /** Registry key, e.g. `"plan"`. */
    readonly name: string
    /** Serialized input (`inputKeyOf`). */
    readonly inputKey: (input: Input) => string
    readonly execute: (
        input: Input
    ) => Promise<ResultValue<T, E>> | ResultValue<T, E>
}

export type AnyQueryFn =
    | (() => Promise<ResultValue<any, any>> | ResultValue<any, any>)
    | ((input: any) => Promise<ResultValue<any, any>> | ResultValue<any, any>)

type QueryResultOf<Fn extends AnyQueryFn> = Awaited<ReturnType<Fn>>
export type QueryValueOf<Fn extends AnyQueryFn> =
    QueryResultOf<Fn> extends ResultValue<infer T, any> ? T : never
export type QueryErrorOf<Fn extends AnyQueryFn> =
    QueryResultOf<Fn> extends ResultValue<any, infer E> ? E : never

export type QueryInputOf<Fn extends AnyQueryFn> =
    Parameters<Fn> extends []
        ? void
        : Parameters<Fn> extends [infer Input]
          ? Input
          : Parameters<Fn> extends [(infer Input)?]
            ? Input | undefined
            : never

export type QueryRegistry<
    Id extends string,
    Defs extends Record<string, AnyQueryFn>,
> = {
    readonly [K in keyof Defs & string]: QueryDef<
        QueryInputOf<Defs[K]>,
        QueryValueOf<Defs[K]>,
        QueryErrorOf<Defs[K]>,
        `${Id}/${K}`
    >
}

/** Any `createQueryRegistry(...)` result. */
export type AnyQueryRegistry = {
    readonly [name: string]: QueryDef<any, any, any>
}

/** The registry id of a registry type (`"planner"` for `typeof plannerQueries`). */
export type RegistryIdOf<R extends AnyQueryRegistry> =
    R[keyof R]['id'] extends `${infer Id}/${string}` ? Id : string

/** The input type of query `K` of registry `R`. */
export type RegistryInputOf<R extends AnyQueryRegistry, K extends keyof R> =
    R[K] extends QueryDef<infer Input, any, any> ? Input : never

/**
 * Registers a per-feature set of server functions as branded `QueryDef`s
 * accepted by `<Query query={...} input={...} />`.
 *
 * `id` names the registry (unique per app, e.g. the feature name). Each
 * query's id is `"<id>/<key>"`: `listen(...)`, `refetch(...)` and mutation
 * `invalidates` lists refer to queries by it, so two registries that both
 * have a `plan` query never cross-talk.
 *
 * Scoped per feature (e.g. `plannerQueries`) so unused route registries stay
 * tree-shakeable across bundles.
 *
 * @example
 * ```ts
 * export const plannerQueries = createQueryRegistry({ id: "planner", queries: {
 *   plan: loadPlan,
 *   character: loadCharacter,
 * } });
 * plannerQueries.plan.id; // "planner/plan"
 * ```
 */
export function createQueryRegistry<
    const Id extends string,
    const Defs extends Record<string, AnyQueryFn>,
>({
    id,
    queries: defs,
}: {
    readonly id: Id
    readonly queries: Defs
}): QueryRegistry<Id, Defs> {
    const registry: Record<string, QueryDef<unknown, unknown, Tagged>> = {}

    for (const name of Object.keys(defs)) {
        const run = defs[name] as (
            input?: unknown
        ) =>
            | Promise<ResultValue<unknown, Tagged>>
            | ResultValue<unknown, Tagged>
        registry[name] = {
            [QUERY_BRAND]: true,
            id: queryIdOf({ registry: id, name }),
            name,
            inputKey: inputKeyOf,
            execute: (input: unknown) =>
                input === undefined ? run() : run(input),
        }
    }

    return registry as QueryRegistry<Id, Defs>
}
