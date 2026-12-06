import { join } from 'node:path'

import { Effect, Layer } from 'effect'

import { defineResources, type D1Binding } from '../../logic/resources.ts'
import type { Tagged } from '../../logic/result.ts'
import { fakeD1, fakeR2, fakeRateLimit } from '../../test/fake-bindings.ts'
import { runEffectResult } from '../run-effect.ts'
import { createRunner, type CallRecord, type CallServices } from '../run.ts'
import { createSessions } from '../session.ts'

/**
 * A small fixture app for the server tests: a D1 database with the kit's
 * sessions and a users table, a bucket and a sign-in rate limit.
 */

export const MIGRATIONS = join(import.meta.dir, 'migrations')

export const resources = defineResources({
    name: 'fixture-app',
    compatibility: { date: '2026-11-01', flags: ['nodejs_compat'] },
    d1: { DB: { migrations: 'migrations' } },
    r2: { FILES: {} },
    rateLimits: {
        SIGN_IN_LIMIT: { namespaceId: '1001', limit: 2, period: 60 },
    },
    sessions: { database: 'DB' },
})

export interface FixtureUser {
    readonly user_id: string
    readonly display_name: string
}

export const LOCAL = new URL('http://127.0.0.1:4849/')
export const PROD = new URL('https://app.example/')

/** The fixture's users, as the app's `lookupUser` reads them. */
export async function findUser({
    db,
    user_id,
}: {
    readonly db: D1Binding
    readonly user_id: string
}): Promise<FixtureUser | undefined> {
    const row = await db
        .prepare('SELECT user_id, display_name FROM users WHERE user_id = ?1')
        .bind(user_id)
        .first<FixtureUser>()
    return row ?? undefined
}

/** The app's statement that creates a user (run in the sign-in batch). */
export const insertUser = (
    db: D1Binding,
    user: FixtureUser
): ReturnType<D1Binding['prepare']> =>
    db
        .prepare('INSERT INTO users (user_id, display_name) VALUES (?1, ?2)')
        .bind(user.user_id, user.display_name)

/** A fresh fixture env: D1 (kit migration, then the users table), R2, a rate limit of 2. */
export function fixtureEnv() {
    const DB = fakeD1({ migrations: [MIGRATIONS] })
    return {
        DB,
        FILES: fakeR2(),
        SIGN_IN_LIMIT: fakeRateLimit(2),
    }
}

/** Sessions over the fixture env; `ended` lists every `onEnded` call. */
export function fixtureSessions() {
    const ended: (readonly string[])[] = []
    const sessions = createSessions<FixtureUser>({
        resources,
        lookupUser: findUser,
        onEnded: async ({ user_ids }) => {
            ended.push(user_ids)
        },
    })
    return { sessions, ended }
}

export const runner = createRunner({ resources, layer: Layer.empty })

/** Runs a program as one call with explicit inputs; returns its result and what it recorded. */
export async function call<A, E extends Tagged>(
    program: Effect.Effect<A, E, CallServices>,
    options: {
        readonly env: unknown
        readonly session?: unknown
        readonly url?: URL
        readonly clientIp?: string
        readonly ctx?: unknown
    }
) {
    const record: CallRecord = { sessionRead: false, cookies: [] }
    const result = await runEffectResult({
        effect: program,
        layer: Layer.empty,
        requestLayer: runner.callServicesLayer(
            {
                env: options.env,
                ctx: options.ctx,
                session: options.session,
                requestUrl: options.url ?? LOCAL,
                clientIp: options.clientIp,
            },
            record
        ),
    })
    return { result, record }
}

/** A request carrying a `Set-Cookie` value's `name=value` as its cookie. */
export const withCookie = (url: URL, setCookie: string): Request =>
    new Request(url, { headers: { cookie: setCookie.split(';')[0] ?? '' } })
