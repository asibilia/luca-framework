import { Context, Layer, type Effect } from 'effect'

import { Bindings, bindingsOf } from './bindings.ts'
import { EdgeCache } from './edge-cache.ts'
import { readCacheHeaders, type ReadCachePolicy } from './read-cache.ts'
import { RequestInfo } from './request-info.ts'
import {
    requestHeader,
    requestLocals,
    requestUrl,
    withResponseHeaders,
} from './request.ts'
import { cookieHeaders, ResponseCookies } from './response-cookies.ts'
import { runEffectResult, type PlainTaggedError } from './run-effect.ts'
import { Session, sessionSlotFromLocals } from './session.ts'

import type { ResourcesDecl } from '../logic/resources.ts'
import type { Result, Tagged } from '../logic/result.ts'

/** The services the kit provides to every call (on top of the app's layer). */
export type CallServices =
    | Bindings
    | Session
    | EdgeCache
    | ResponseCookies
    | RequestInfo

/** What one call learned while it ran (per call, never module-level). */
export interface CallRecord {
    sessionRead: boolean
    readonly cookies: string[]
}

/** What a call's services are built from (tests pass fakes here). */
export interface CallInputs {
    /** The Worker `env` (each binding checked on use). */
    readonly env: unknown
    /** The Worker `ExecutionContext` (`ctx.cache` purges Workers Cache). */
    readonly ctx?: unknown
    /** `locals.session`: a session or a lazy lookup (anything else is `SignedOut`). */
    readonly session?: unknown
    readonly requestUrl: URL
    /** `CF-Connecting-IP` (absent under `vite dev`). */
    readonly clientIp?: string
}

/** The runner an app makes once, in `src/server/layer.ts`. */
export interface Runner<ROut> {
    /** Runs one write (or any non-GET) server function's program for the current request. */
    readonly runApp: <A, E extends Tagged>(
        program: Effect.Effect<A, E, ROut | CallServices>
    ) => Promise<Result<A, PlainTaggedError<E>>>
    /** Runs one GET read and sets its cache headers from `policy`. */
    readonly runRead: <A, E extends Tagged>(args: {
        readonly policy: ReadCachePolicy<NoInfer<A>>
        readonly program: Effect.Effect<A, E, ROut | CallServices>
    }) => Promise<Result<A, PlainTaggedError<E>>>
    /** Runs a program outside a server-function call (a cron, a page status probe): signed out, no edge cache. */
    readonly runWithEnv: <A, E extends Tagged>(args: {
        readonly env: unknown
        readonly program: Effect.Effect<A, E, ROut | CallServices>
    }) => Promise<Result<A, PlainTaggedError<E>>>
    /** The per-call services from explicit inputs (tests). */
    readonly callServicesLayer: (
        inputs: CallInputs,
        record: CallRecord
    ) => Layer.Layer<CallServices>
}

/**
 * The app's runner: its module-level `layer` (services built once; they
 * read `Bindings` when a method runs) plus the kit's per-call services,
 * built from this request's `locals` (`env`, `ctx`, `session`; set by the
 * Worker, or the dev middleware under `vite dev`). One `Context` per call,
 * no Layer graph: building Layers per call cost ~1.2 ms of a 7 ms page on
 * workerd (round 2).
 *
 * @example
 * ```ts
 * export const AppLayer = Layer.mergeAll(PlanRepo.layer, AccountRepo.layer)
 * export const { runApp, runRead, runWithEnv } = createRunner({ resources, layer: AppLayer })
 *
 * export async function saveDraft(raw: unknown) {
 *     'use server'
 *     return runApp(saveDraftProgram(raw))
 * }
 * ```
 */
export function createRunner<ROut>({
    resources,
    layer,
}: {
    resources: ResourcesDecl
    layer: Layer.Layer<ROut>
}): Runner<ROut> {
    const bindings = bindingsOf(resources)

    const callServicesLayer = (
        inputs: CallInputs,
        record: CallRecord
    ): Layer.Layer<CallServices> =>
        Layer.succeedContext(
            Context.make(Bindings, bindings.lazy(inputs.env)).pipe(
                Context.add(
                    Session,
                    Session.forCall(
                        sessionSlotFromLocals({ session: inputs.session }),
                        () => {
                            record.sessionRead = true
                        }
                    )
                ),
                Context.add(EdgeCache, EdgeCache.forCall(inputs.ctx)),
                Context.add(
                    ResponseCookies,
                    ResponseCookies.forCall(inputs.requestUrl, record.cookies)
                ),
                Context.add(RequestInfo, {
                    url: inputs.requestUrl,
                    client_ip: inputs.clientIp,
                })
            )
        )

    const callLayer = (record: CallRecord) => {
        const locals = requestLocals()
        return callServicesLayer(
            {
                env: locals.env,
                ctx: locals.ctx,
                session: locals.session,
                requestUrl: requestUrl(),
                clientIp: requestHeader('CF-Connecting-IP'),
            },
            record
        )
    }

    const fresh = (): CallRecord => ({ sessionRead: false, cookies: [] })

    return {
        callServicesLayer,
        runApp: async (program) => {
            const record = fresh()
            const result = await runEffectResult({
                effect: program,
                layer,
                requestLayer: callLayer(record),
            })
            return withResponseHeaders({
                value: result,
                headers: cookieHeaders(record.cookies),
            })
        },
        runRead: async ({ policy, program }) => {
            const record = fresh()
            const result = await runEffectResult({
                effect: program,
                layer,
                requestLayer: callLayer(record),
            })
            const outcome: Result<unknown, Tagged> = result
            return withResponseHeaders({
                value: result,
                headers: [
                    ...Object.entries(
                        readCacheHeaders({
                            policy: policy as ReadCachePolicy<unknown>,
                            result: outcome,
                            read: record,
                        })
                    ),
                    ...cookieHeaders(record.cookies),
                ],
            })
        },
        runWithEnv: ({ env, program }) =>
            runEffectResult({
                effect: program,
                layer,
                requestLayer: callServicesLayer(
                    { env, requestUrl: new URL('http://localhost/') },
                    fresh()
                ),
            }),
    }
}
