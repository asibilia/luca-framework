import type {
    AnyQueryRegistry,
    QueryDef,
    RegistryIdOf,
    RegistryInputOf,
} from './query-def.ts'
import { inputKeyOf, queryIdOf } from './query-key.ts'
import type { QueryError } from './query-types.ts'
import type { Tagged } from './result.ts'

import type { QueryOutcome } from '../runtime/query-scope.ts'

export type { AnyQueryRegistry } from './query-def.ts'

/** Per-query Message mapping: which Message to send when it fails / succeeds. */
export interface QueryListener<Msg, T, E extends Tagged, Input = unknown> {
    /** Receives the typed failure or `{ _tag: "Unexpected" }`. */
    readonly failed?: (error: QueryError<E>) => Msg
    readonly succeeded?: (value: T) => Msg
    /**
     * Only hear this input. Omitted: every input of the query (each input's
     * outcome is delivered separately; none overwrites another).
     */
    readonly input?: Input
}

/** Listener object accepted by `listen<Msg, typeof registry>(id)(...)`. */
export type ListenSpec<Msg, R extends AnyQueryRegistry> = {
    readonly [K in keyof R & string]?: R[K] extends QueryDef<
        any,
        infer T,
        infer E
    >
        ? QueryListener<Msg, T, E, RegistryInputOf<R, K>>
        : never
}

declare const LISTENS_BRAND: unique symbol

interface CompiledListener<Msg> {
    readonly failed?: (error: Tagged) => Msg
    readonly succeeded?: (value: unknown) => Msg
    /** `undefined` = every input. */
    readonly inputKey: string | undefined
}

/**
 * Type-erased, branded listener table produced only by `listen(...)` and
 * consumed by `createModel({ ..., listens })`. Keyed by query id
 * (`"<registry>/<name>"`).
 */
export interface Listens<Msg> {
    readonly [LISTENS_BRAND]: Msg
    readonly byQueryId: ReadonlyMap<string, CompiledListener<Msg>>
    /**
     * Heard for a failure of ANY query (after its own listener, if any, gave
     * no Message). Kit-internal: the route model uses it to hear
     * `Unauthorized` from every read (`routerListens`).
     */
    readonly anyFailed?: (error: Tagged) => Msg | undefined
}

/**
 * Kit-internal: a `Listens` table from compiled parts (`routerListens`).
 */
export function compiledListens<Msg>(
    byQueryId: ReadonlyMap<string, CompiledListener<Msg>>,
    anyFailed?: (error: Tagged) => Msg | undefined
): Listens<Msg> {
    return { byQueryId, anyFailed } as unknown as Listens<Msg>
}

/** Kit-internal: one compiled listener (`routerListens`). */
export type { CompiledListener }

/**
 * Declares, as plain data in a `.model.ts` file, which Messages a model wants
 * when registry queries fail or succeed anywhere on the page ("Way 2":
 * query outcomes become Messages to models).
 *
 * Curried so the Message and registry types are given explicitly while the
 * object is checked. Import the registry with `import type` so the model
 * file stays pure; the registry id string is checked against that type.
 *
 * Delivery: every `<Query>` inside `<AppScope>` publishes its outcome keyed
 * by query id + input. Models created with `createModel({ listens })`
 * receive the mapped Messages on the client only, after hydration settles
 * (never during SSR). The latest outcome per query + input is replayed when
 * a model subscribes, so a model that mounts after the query settled still
 * hears it. Another registry's query of the same name never matches.
 *
 * @param registry - The registry id given to `createQueryRegistry({ id, queries })`.
 * @returns A function taking the listener object (`{ queryName: { failed?, succeeded?, input? } }`).
 *
 * @example
 * ```ts
 * import type { plannerQueries } from "../../server/planner.queries.ts";
 *
 * export const plannerListens = listen<PlanMessage, typeof plannerQueries>("planner")({
 *   character: {
 *     failed: (e) => ({ _tag: "CharacterUnavailable", reason: e._tag, detail: e.message }),
 *     succeeded: () => ({ _tag: "CharacterAvailable" }),
 *   },
 *   plan: { input: "voltar-main", succeeded: (plan) => ({ _tag: "PlanRefetched", plan }) },
 * });
 * ```
 */
export function listen<Msg, R extends AnyQueryRegistry = AnyQueryRegistry>(
    registry: RegistryIdOf<R>
): (spec: ListenSpec<Msg, R>) => Listens<Msg> {
    return (spec) => {
        const byQueryId = new Map<string, CompiledListener<Msg>>()
        for (const [name, raw] of Object.entries(spec)) {
            if (!raw) continue
            const listener = raw as QueryListener<Msg, unknown, Tagged>
            byQueryId.set(queryIdOf({ registry, name }), {
                failed: listener.failed as ((error: Tagged) => Msg) | undefined,
                succeeded: listener.succeeded,
                inputKey:
                    'input' in listener
                        ? inputKeyOf(listener.input)
                        : undefined,
            })
        }
        return { byQueryId } as unknown as Listens<Msg>
    }
}

/**
 * Maps one published outcome to the listening model's Message, or
 * `undefined` when the model does not listen to that query / input /
 * outcome. Pure; used by `createModel` and unit tests.
 *
 * @example
 * ```ts
 * messageForOutcome({ listens: plannerListens, event: {
 *   queryId: "planner/character", inputKey: '"voltar-main"',
 *   outcome: { _tag: "Failed", error: { _tag: "CharacterNotFound", message: "..." } },
 * } }); // { _tag: "CharacterUnavailable", ... }
 * ```
 */
export function messageForOutcome<Msg>({
    listens,
    event,
}: {
    readonly listens: Listens<Msg> | readonly Listens<Msg>[]
    readonly event: {
        readonly queryId: string
        readonly inputKey: string
        readonly outcome: QueryOutcome
    }
}): Msg | undefined {
    const tables = Array.isArray(listens) ? listens : [listens as Listens<Msg>]
    for (const table of tables) {
        const handlers = table.byQueryId.get(event.queryId)
        const heard =
            handlers !== undefined &&
            (handlers.inputKey === undefined ||
                handlers.inputKey === event.inputKey)
        const msg = !heard
            ? undefined
            : event.outcome._tag === 'Failed'
              ? handlers.failed?.(event.outcome.error)
              : handlers.succeeded?.(event.outcome.value)
        if (msg !== undefined) return msg
        if (event.outcome._tag === 'Failed' && table.anyFailed) {
            const any = table.anyFailed(event.outcome.error)
            if (any !== undefined) return any
        }
    }
    return undefined
}
