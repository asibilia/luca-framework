import { Effect } from 'effect'

import { guardOutcome } from './guard.ts'
import {
    classifyPath,
    DEFAULT_SIGN_IN,
    RenderMode,
    signInLocation,
    type PathKind,
    type SignInSpec,
} from './page-routes.ts'
import { pageStatus, type StatusProbes } from './page-status.ts'
import { prepareRequest, type Prelude } from './request-prelude.ts'
import { serverErrorResponse } from './security.ts'

import {
    DEFAULT_SESSIONS_CRON,
    type D1Binding,
    type ResourcesDecl,
} from '../logic/resources.ts'
import { routeEntryFor, type RouteTable } from '../logic/route-table.ts'
import type { SecurityTable } from '../logic/security.ts'
import { bindingsOf } from '../server/bindings.ts'
import {
    Guard,
    type GuardAnswer,
    type GuardInput,
    type GuardRedirectStatus,
    type GuardRoute,
    type ServerGuard,
} from '../server/guard.ts'
import type { CallServices, Runner } from '../server/run.ts'
import {
    resolveSlot,
    type Sessions,
    type SessionSlot,
} from '../server/session.ts'

/**
 * The app's server side as one value (`src/server/layer.ts`): the tables
 * the Worker reads, the runner, sessions, page status probes and jobs.
 * `createWorker` serves it in workerd, and the kit's Vite plugin serves the
 * same value under `vite dev`, so both answer every request the same way.
 */
export interface ServerApp<R> {
    readonly routes: RouteTable
    readonly resources: ResourcesDecl
    readonly runner: Runner<R>
    /** The app's sessions (`createSessions`); none: every request is signed out. */
    readonly sessions?: Sessions<unknown>
    /** The sign-in page for `auth: "required"` redirects (default: route `SignIn`, `?next=`). */
    readonly signIn?: SignInSpec
    /** Page status probes by route tag (a missing primary record makes the page a 404). */
    readonly status?: StatusProbes<R | CallServices>
    /**
     * The app's security table (`src/security.ts`, `defineSecurity`): the
     * CSP's extra hosts, WASM and blob workers (default: the kit's).
     */
    readonly security?: SecurityTable
    /**
     * The route guard: decides a page request (a matched page or an unknown
     * page path) before render, after `auth: "required"`. The app owns the
     * decision; it never writes. Never runs for `/_server`, static files or
     * prerendered routes.
     */
    readonly guard?: ServerGuard<R>
    /** Cron jobs (`resources.crons`), each run with the Worker `env`. */
    readonly jobs?: readonly {
        readonly cron: string
        readonly run: (env: unknown) => Promise<void>
    }[]
}

/** Declares the app's server side (returns it unchanged, typed). */
export function defineServerApp<R>(app: ServerApp<R>): ServerApp<R> {
    return app
}

/** Expired sessions removed per cleanup batch. */
export const SESSION_CLEANUP_BATCH = 500
/** Most cleanup batches per cron run. */
export const SESSION_CLEANUP_MAX_BATCHES = 20

/** What a request gets before its render (shared by the Worker and the dev middleware). */
export interface PreparedRequest {
    readonly kind: PathKind
    readonly prelude: Prelude
    readonly status: 200 | 301 | 302 | 303 | 307 | 308 | 404 | 410 | 500
    /** Which page renders: the matched one, or the table's NotFound page. */
    readonly page: 'Matched' | 'NotFound'
    /** A route guard ran for this request: its page is `private, no-store`. */
    readonly guarded: boolean
}

/** Whether the app's guard decides this request: page requests only. */
function reachesGuard(kind: PathKind): boolean {
    if (kind._tag === 'NotFoundPage') return true
    return kind._tag === 'Page' && kind.route.mode !== RenderMode.Prerender
}

const RENDER_STATUSES: ReadonlySet<unknown> = new Set([200, 410])
const REDIRECT_STATUSES: ReadonlySet<unknown> = new Set([
    301, 302, 303, 307, 308,
])

/** A guard's answer, checked: anything that isn't a `GuardAnswer` throws. */
function checkedAnswer(value: unknown): GuardAnswer {
    const tag: unknown =
        typeof value === 'object' && value !== null
            ? Reflect.get(value, '_tag')
            : undefined
    const field = (name: string): unknown => Reflect.get(value as object, name)
    if (tag === 'Render' && RENDER_STATUSES.has(field('status')))
        return Guard.render({ status: field('status') as 200 | 410 })
    if (tag === 'NotFound') return Guard.notFound()
    if (tag === 'SignIn') return Guard.signIn()
    if (
        tag === 'Redirect' &&
        typeof field('to') === 'string' &&
        REDIRECT_STATUSES.has(field('status'))
    ) {
        return Guard.redirect({
            to: field('to') as string,
            status: field('status') as GuardRedirectStatus,
        })
    }
    throw new Error('the guard answered something that is not a GuardAnswer')
}

/** What the guard sees of the matched route. */
function guardRouteOf({
    kind,
    routes,
    url,
}: {
    readonly kind: PathKind
    readonly routes: RouteTable
    readonly url: string
}): GuardRoute {
    if (kind._tag !== 'Page') return { _tag: 'NoRoute' }
    const match = routeEntryFor({ table: routes, url })
    const params =
        'params' in match.route
            ? (match.route.params as Readonly<Record<string, string>>)
            : {}
    return { _tag: 'Page', tag: kind.route.tag, params }
}

/**
 * Runs the app's guard; a defect (a throw, a dying Effect, an answer that
 * isn't a `GuardAnswer`) is logged and gives `undefined`.
 */
async function runGuard<R>({
    app,
    guard,
    input,
    request,
    session,
    env,
}: {
    readonly app: ServerApp<R>
    readonly guard: ServerGuard<R>
    readonly input: GuardInput
    readonly request: Request
    readonly session: SessionSlot
    readonly env: unknown
}): Promise<GuardAnswer | undefined> {
    try {
        const program = guard(input).pipe(
            Effect.provide(
                app.runner.callServicesLayer(
                    {
                        env,
                        session,
                        requestUrl: input.url,
                        clientIp:
                            request.headers.get('CF-Connecting-IP') ??
                            undefined,
                    },
                    { sessionRead: false, cookies: [] }
                )
            )
        )
        const result = await app.runner.runWithEnv({ env, program })
        if (result._tag !== 'Ok') throw new Error('the guard failed')
        return checkedAnswer(result.value)
    } catch (defect) {
        console.error(`[ui-kit guard] defect on ${input.url.pathname}`, defect)
        return undefined
    }
}

/**
 * Classifies a request, runs the prelude (session, `auth: "required"`
 * redirect, form flash), then the app's route guard (page requests only),
 * then the page status probe (only after a 200 render of the matched page).
 */
export async function prepareAppRequest<R>({
    app,
    request,
    env,
}: {
    readonly app: ServerApp<R>
    readonly request: Request
    readonly env: unknown
}): Promise<PreparedRequest> {
    const url = new URL(request.url)
    const kind = classifyPath({
        routes: app.routes,
        pathname: url.pathname,
        method: request.method,
    })
    const database = app.sessions?.database
    const bindings = bindingsOf(app.resources)
    const signIn = app.signIn ?? DEFAULT_SIGN_IN
    const prelude = await prepareRequest({
        request,
        kind,
        nowMs: Date.now(),
        sessions: app.sessions,
        db: () => {
            if (database === undefined) throw new Error('no sessions database')
            // The lazy env checks that the binding is a D1 database.
            return Reflect.get(bindings.lazy(env), database) as D1Binding
        },
        signInLocation: (target) =>
            signInLocation({ routes: app.routes, signIn, url: target }),
    })
    const notFoundPage = kind._tag === 'NotFoundPage'
    if (prelude._tag === 'Respond') {
        return { kind, prelude, status: 200, page: 'Matched', guarded: false }
    }
    let page: PreparedRequest['page'] = notFoundPage ? 'NotFound' : 'Matched'
    let status: PreparedRequest['status'] = notFoundPage ? 404 : 200
    const guard = app.guard
    const guarded = guard !== undefined && reachesGuard(kind)
    if (guard !== undefined && guarded) {
        const route = guardRouteOf({ kind, routes: app.routes, url: url.href })
        const slot = prelude.session
        const answer = await runGuard({
            app,
            guard,
            input: {
                url,
                method: request.method,
                route,
                session: Effect.promise(() => resolveSlot(slot)),
            },
            request,
            session: slot,
            env,
        })
        if (answer === undefined) {
            return {
                kind,
                prelude: { _tag: 'Respond', response: serverErrorResponse() },
                status: 500,
                page,
                guarded,
            }
        }
        const outcome = guardOutcome({
            answer,
            url,
            route,
            signInLocation: (target) =>
                signInLocation({ routes: app.routes, signIn, url: target }),
        })
        if (outcome._tag === 'Respond') {
            return {
                kind,
                prelude: outcome,
                status: outcome.response.status as PreparedRequest['status'],
                page,
                guarded,
            }
        }
        page = outcome.page
        status = outcome.status
    }
    if (page === 'Matched' && status === 200) {
        status = await pageStatus({
            kind,
            url: request.url,
            routes: app.routes,
            probes: app.status,
            run: (program) => app.runner.runWithEnv({ env, program }),
        })
    }
    return { kind, prelude, status, page, guarded }
}

/**
 * The Worker's `scheduled`: the sessions cleanup on its cron (expired
 * sessions in bounded batches) and the app's own jobs on theirs.
 */
export async function runScheduled<R>({
    app,
    cron,
    env,
}: {
    readonly app: ServerApp<R>
    readonly cron: string
    readonly env: unknown
}): Promise<void> {
    const sessions = app.sessions
    const sessionsCron = app.resources.sessions
        ? (app.resources.sessions.cron ?? DEFAULT_SESSIONS_CRON)
        : undefined
    if (sessions && cron === sessionsCron) {
        const result = await app.runner.runWithEnv({
            env,
            program: Effect.gen(function* () {
                let total = 0
                for (
                    let batch = 0;
                    batch < SESSION_CLEANUP_MAX_BATCHES;
                    batch += 1
                ) {
                    const removed = yield* sessions.purgeExpired(
                        SESSION_CLEANUP_BATCH
                    )
                    total += removed
                    if (removed < SESSION_CLEANUP_BATCH) break
                }
                return total
            }),
        })
        if (result._tag === 'Ok')
            console.info(`[cron] removed ${result.value} expired sessions`)
    }
    for (const job of app.jobs ?? []) {
        if (job.cron === cron) await job.run(env)
    }
}
