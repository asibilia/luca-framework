/** @jsxImportSource @solidjs/web */

import { isServer } from '@solidjs/web'
import {
    createMemo,
    createSignal,
    Errored,
    isPending,
    Loading,
    onCleanup,
    Show,
    untrack,
    type Accessor,
    type Element as SolidElement,
} from 'solid-js'

import { useKitScope } from './app-scope.ts'
import { Match, type MatchCases } from './match.ts'
import {
    createOutcomePublisher,
    createSharedRead,
    createUnexpectedWatchers,
    UNEXPECTED,
} from './query-effects.ts'
import { renderOkBranch, type QueryMeta } from './query-ok.ts'

import type { QueryDef } from '../logic/query-def.ts'
import type { QueryError, QueryFailure } from '../logic/query-types.ts'
import type { Result as ResultValue } from '../logic/result.ts'
import type { KitScope } from '../runtime/query-scope.ts'
import { Button, Notice } from '../ui/index.ts'

export {
    UNEXPECTED_QUERY_MESSAGE,
    type QueryError,
    type QueryFailure,
    type UnexpectedQueryError,
} from '../logic/query-types.ts'

export type { QueryMeta } from './query-ok.ts'

/**
 * Exhaustive error case object for `<Query error={...}>`: one render function
 * per typed failure tag of `E` plus `Unexpected`, each narrowed to its
 * variant like `<Match on={...}>{{ ... }}</Match>` (and rendered through
 * `<Match>`, so a same-tag error with new fields updates in place). The
 * second argument is the same `meta` the `ok` view gets: while a `Refetch`
 * (retry) of the same input runs, the error stays on screen and
 * `meta.isPending()` is true, so a case can show "Retrying..." or disable
 * its button. `E` is inferred from `query`, never from the cases.
 */
export type QueryErrorCases<E extends QueryFailure> = {
    readonly [K in NoInfer<QueryError<E>>['_tag']]: (
        error: NoInfer<Extract<QueryError<E>, { readonly _tag: K }>>,
        meta: QueryMeta
    ) => SolidElement
}

type QueryInputProp<Input> = [Input] extends [void]
    ? { readonly input?: void }
    : undefined extends Input
      ? { readonly input?: Input }
      : { readonly input: Input }

export type QueryProps<
    Input,
    T,
    E extends QueryFailure,
> = QueryInputProp<Input> & {
    readonly query: QueryDef<Input, T, E>
    readonly pending: SolidElement
    /**
     * Success view. Runs once per Ok mount: for record values it receives a
     * live read-only view that refetches update in place (fine-grained, DOM
     * kept), so read fields where used and never destructure. See
     * `renderOkBranch`.
     */
    readonly ok: (value: T, meta: QueryMeta) => SolidElement
    /**
     * Optional exhaustive error cases `{ SomeTag: (e, meta) => ..., Unexpected: (e, meta) => ... }`.
     * Omit it to get the kit's default danger `<Notice>` with a "Try again"
     * button. App code never retries directly: to retry from a custom case,
     * send a Message whose `update` returns a kit `Refetch` Command.
     */
    readonly error?: QueryErrorCases<E>
}

/**
 * Default `<Query>` error view: a danger notice showing the error's safe
 * `message` and a "Try again" button wired to the kit's internal retry.
 * `Unauthorized` (the request has no session) is the one special case: a
 * warning without "Try again" (retrying would fail the same way). Apps
 * rarely show it: the kit's route model (`routerListens`) hears any read
 * failing `Unauthorized` and sends the visitor on a protected route to
 * sign-in (the client half of the Worker's auth redirect).
 */
export function QueryErrorNotice(props: {
    readonly error: QueryError<QueryFailure>
    readonly retry: () => void
}): SolidElement {
    const unauthorized = (): boolean => props.error._tag === 'Unauthorized'
    return (
        <Show
            when={unauthorized()}
            fallback={
                <Notice
                    tone="danger"
                    title="Couldn't load this section"
                    description={props.error.message}
                    action={
                        <Button
                            size="sm"
                            variant="primary"
                            onClick={() => props.retry()}
                        >
                            Try again
                        </Button>
                    }
                />
            }
        >
            <Notice
                tone="warning"
                title="Sign in to see this"
                description={props.error.message}
            />
        </Show>
    )
}

/**
 * Render-nothing child that publishes this `<Query>`'s outcomes (Way 2). It
 * sits inside `<Loading>` so its effect's pending read is owned by that
 * boundary; see `createOutcomePublisher` for the hydration-id rule.
 */
function QueryOutcomePublisher(props: {
    readonly scope: KitScope
    readonly queryId: string
    readonly inputKey: Accessor<string>
    readonly cacheKey: Accessor<string>
    readonly data: Accessor<ResultValue<unknown, QueryFailure>>
}): SolidElement {
    createOutcomePublisher(
        props.scope,
        props.queryId,
        props.inputKey,
        props.cacheKey,
        props.data
    )
    return null
}

/**
 * Framework-enforced async data-loading boundary.
 *
 * Accepts ONLY branded `QueryDef<Input, T, E>` entries produced by
 * `createQueryRegistry({ ... })` — never raw functions or closures.
 * Internally owns `createMemo`, `<Errored>`, `<Loading>` and `isPending`.
 *
 * Errors: typed failures (`Err<E>`) and anything thrown while loading
 * (reported as `{ _tag: "Unexpected", message: "Something went wrong." }`)
 * render through the optional exhaustive `error` case object (via `<Match>`,
 * so a same-tag error with new fields updates in place). Omit it to get the
 * kit's default `QueryErrorNotice` (whose "Try again" is kit-internal).
 *
 * Inside `<AppScope>`:
 * - Shared reads: queries with the same id + serialized input + generation
 *   share one execution while any `<Query>` holds it (per SSR request on the
 *   server, per page on the client) — two panels, one server call.
 * - Refetch: a `Refetch` Command, a mutation's `invalidates`, or the default
 *   notice's "Try again" bumps the query's generation in the scope; every
 *   `<Query>` of it moves to one fresh execution, keeping the old value on
 *   screen (`meta.isPending()`) until the new one lands.
 * - A new `input` is different data: the `<Loading>` is keyed on it, so the
 *   `pending` fallback shows again until the new input's value lands.
 * - Outcomes: every settled result is published by query id + input for
 *   `createModel({ listens })` (client only, after hydration).
 *
 * @example
 * ```tsx
 * // Default error UI
 * <Query query={plannerQueries.character} input="voltar-main"
 *   pending={<Spinner />} ok={(c) => <Text>{c.name}</Text>} />
 *
 * // Exhaustive in-place error views; retry = a Message whose update returns
 * // plannerRefetch({ name: "simStats" }) (a kit Refetch Command)
 * <Query query={plannerQueries.simStats} input={{}}
 *   pending={<Spinner />} ok={(s) => <Text>{s.runNumber}</Text>}
 *   error={{
 *     SimOverloaded: (o) => <Overloaded error={o} onRetry={() => send({ _tag: "RetryRequested" })} />,
 *     Unexpected: (u) => <Text>{u.message}</Text>,
 *   }} />
 * ```
 */
export function Query<Input, T, E extends QueryFailure>(
    props: QueryProps<Input, T, E>
): SolidElement {
    const scope = useKitScope()
    const [attempt, setAttempt] = createSignal(0)
    // Bumped when the scope invalidates this query; the generation itself is
    // read from the scope so every <Query> of it computes the same key.
    const [invalidated, setInvalidated] = createSignal(0)
    const queryId = props.query.id
    const inputKey = (): string => props.query.inputKey(props.input as Input)
    const cacheKey = (): string => {
        void invalidated()
        const input = inputKey()
        const generation = scope
            ? scope.invalidations.generation(queryId, input)
            : 0
        return `${queryId}:${input}#${generation}`
    }
    if (scope && !isServer) {
        onCleanup(
            scope.invalidations.subscribe((id, input) => {
                if (id !== queryId) return
                if (input !== undefined && input !== untrack(inputKey)) return
                setInvalidated((n) => n + 1)
            })
        )
    }

    const data = createSharedRead(scope, cacheKey, attempt, () =>
        props.query.execute(props.input as Input)
    )
    const result = data as Accessor<ResultValue<T, E>>
    const pending: Accessor<boolean> = () => isPending(() => data())
    const meta: QueryMeta = { isPending: pending }
    const retry = (): void => {
        if (scope) {
            scope.invalidations.invalidate(queryId, untrack(inputKey))
            return
        }
        setAttempt((n) => n + 1)
    }

    type ErrorCase = (e: QueryError<E>, caseMeta: QueryMeta) => SolidElement
    const errorCases = (): Record<string, ErrorCase> | undefined =>
        props.error as Record<string, ErrorCase> | undefined

    /** The app's cases as `<Match>` cases, each handed this `<Query>`'s `meta`. */
    const withMeta = (
        cases: Record<string, ErrorCase>
    ): MatchCases<QueryError<E>> => {
        const bound: Record<string, (e: QueryError<E>) => SolidElement> = {}
        for (const tag of Object.keys(cases)) {
            bound[tag] = (e) => cases[tag]!(e, meta)
        }
        return bound as unknown as MatchCases<QueryError<E>>
    }

    const renderTypedError = (error: Accessor<E>): SolidElement => {
        const cases = errorCases()
        return cases ? (
            <Match on={error()}>{withMeta(cases)}</Match>
        ) : (
            <QueryErrorNotice error={error()} retry={retry} />
        )
    }

    // Thrown failures leave the read errored: there is no pending read to
    // report until the watchers reset the boundary, so this meta answers
    // false instead of rethrowing from inside the error view.
    const unexpectedMeta: QueryMeta = {
        isPending: () => {
            try {
                return pending()
            } catch {
                return false
            }
        },
    }

    const renderUnexpected = (reset: () => void): SolidElement => {
        const failedKey = untrack(cacheKey)
        createUnexpectedWatchers(
            scope,
            queryId,
            untrack(inputKey),
            cacheKey,
            failedKey,
            reset
        )
        const cases = errorCases()
        return cases ? (
            untrack(() => cases.Unexpected!(UNEXPECTED, unexpectedMeta))
        ) : (
            <QueryErrorNotice
                error={UNEXPECTED}
                retry={() => {
                    scope?.queries.evict(failedKey)
                    reset()
                }}
            />
        )
    }

    return (
        <Errored
            fallback={(thrown, reset) => {
                console.error(
                    `[Query:${queryId}] Unexpected load failure:`,
                    thrown()
                )
                return renderUnexpected(reset)
            }}
        >
            {/* Keyed on the input: a NEW input is different data, so the pending
          fallback shows again (and the model write that changed it commits at
          once); a Refetch of the same input keeps the old value on screen
          with meta.isPending(). */}
            <Loading fallback={props.pending} on={inputKey()}>
                {scope ? (
                    <QueryOutcomePublisher
                        scope={scope}
                        queryId={queryId}
                        inputKey={inputKey}
                        cacheKey={cacheKey}
                        data={
                            data as Accessor<ResultValue<unknown, QueryFailure>>
                        }
                    />
                ) : null}
                {renderOkBranch(
                    result,
                    (value, okMeta) => props.ok(value, okMeta),
                    meta
                )}
                <Show when={result()._tag === 'Err'}>
                    {renderTypedError(
                        () =>
                            (
                                result() as {
                                    readonly _tag: 'Err'
                                    readonly error: E
                                }
                            ).error
                    )}
                </Show>
            </Loading>
        </Errored>
    )
}

/**
 * Computes a value once during SSR and serializes it into the hydration
 * payload, so client hydration adopts the exact server value.
 *
 * Solid only serializes ASYNC memo answers (a synchronous memo is simply
 * recomputed on the client), so the compute is wrapped in an async function.
 * The answer is already resolved on the server, so it does not hold the
 * shell; on the client the hydrated answer is adopted instead of the
 * compute's own result. Client-only renders (no SSR payload) run `compute`
 * in the browser.
 */
export function createServerValue<T>(compute: () => T): Accessor<T> {
    return createMemo(async () => compute(), { ssrSource: 'server' })
}
