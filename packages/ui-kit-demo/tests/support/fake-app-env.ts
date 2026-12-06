import { resolve } from 'node:path'

import { runEffectResult, type CallRecord } from '@alecsibilia/ui-kit/server'
import { fakeD1, fakeR2, fakeRateLimit } from '@alecsibilia/ui-kit/test'
import type { Effect } from 'effect'

import { AppLayer, callServicesLayer } from '../../src/server/layer.ts'
import { sessions } from '../../src/server/services/account.services.ts'

/**
 * The demo's fake Worker env for server tests, built from the kit's fakes:
 * D1 over in-memory SQLite with the kit's migrations and then the demo's
 * (`migrations/`), R2 over a Map, and the rate limiters over counters.
 */

/** The demo's D1 migrations folder. */
export const DEMO_MIGRATIONS_DIR = resolve(import.meta.dir, '../../migrations')

/** A D1 fake with the kit's and the demo's migrations applied. */
export const fakeDemoD1 = () => fakeD1({ migrations: [DEMO_MIGRATIONS_DIR] })

export type FakeDemoD1 = ReturnType<typeof fakeDemoD1>

/** Every binding the demo declares (`src/resources.ts`) that a server test can reach. */
export function fakeAppEnv(
    overrides: {
        readonly DB?: FakeDemoD1
        readonly FEEDBACK?: ReturnType<typeof fakeR2>
        readonly SIGN_IN_LIMIT?: ReturnType<typeof fakeRateLimit>
    } = {}
) {
    return {
        DB: overrides.DB ?? fakeDemoD1(),
        FEEDBACK: overrides.FEEDBACK ?? fakeR2(),
        SIGN_IN_LIMIT: overrides.SIGN_IN_LIMIT ?? fakeRateLimit(),
        LIVE_CONNECT_LIMIT: fakeRateLimit(120),
    }
}

/** Where test calls come from: a local `vite dev` URL (plain http, so cookies are not `Secure`). */
export const LOCAL_URL = new URL('http://127.0.0.1:5400/')

/**
 * Runs a program as one server-function call over the demo's `AppLayer`
 * and the kit's per-call services; returns the result and what the call
 * recorded (cookies set, whether it read the session).
 */
export async function callProgram<A, E extends { readonly _tag: string }, R>(
    program: Effect.Effect<A, E, R>,
    options: {
        readonly env?: unknown
        readonly session?: unknown
        readonly ctx?: unknown
        readonly url?: URL
        readonly clientIp?: string
    } = {}
) {
    const record: CallRecord = { sessionRead: false, cookies: [] }
    const result = await runEffectResult({
        effect: program as never as Effect.Effect<A, E, never>,
        layer: AppLayer,
        requestLayer: callServicesLayer(
            {
                env: options.env ?? fakeAppEnv(),
                ctx: options.ctx,
                session: options.session,
                requestUrl: options.url ?? LOCAL_URL,
                clientIp: options.clientIp,
            },
            record
        ),
    })
    return { result, record }
}

/** A request to `url` carrying the cookie a `Set-Cookie` value sets. */
export function withCookie(url: string, setCookie: string): Request {
    return new Request(url, {
        headers: { cookie: setCookie.split(';')[0]! },
    })
}

/** The session a `Set-Cookie` value from a sign-in resolves to now. */
export function sessionFrom(db: FakeDemoD1, setCookie: string) {
    return sessions.resolve(
        withCookie(LOCAL_URL.href, setCookie),
        db,
        Date.now()
    )
}
