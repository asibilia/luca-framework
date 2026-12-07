import { Effect } from 'effect'

import {
    classifyPath,
    DEFAULT_SIGN_IN,
    signInLocation,
    type PathKind,
    type SignInSpec,
} from './page-routes.ts'
import { pageStatus, type StatusProbes } from './page-status.ts'
import { prepareRequest, type Prelude } from './request-prelude.ts'

import {
    DEFAULT_SESSIONS_CRON,
    type D1Binding,
    type ResourcesDecl,
} from '../logic/resources.ts'
import type { RouteTable } from '../logic/route-table.ts'
import type { SecurityTable } from '../logic/security.ts'
import { bindingsOf } from '../server/bindings.ts'
import type { CallServices, Runner } from '../server/run.ts'
import type { Sessions } from '../server/session.ts'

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
    readonly status: 200 | 404
}

/**
 * Classifies a request, runs the prelude (session, auth redirect, form
 * flash) and the page status probe.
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
    const status =
        prelude._tag === 'Respond'
            ? 200
            : await pageStatus({
                  kind,
                  url: request.url,
                  routes: app.routes,
                  probes: app.status,
                  run: (program) => app.runner.runWithEnv({ env, program }),
              })
    return { kind, prelude, status }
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
