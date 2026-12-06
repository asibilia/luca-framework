import { Effect, Layer } from 'effect'

import type { SiteHead } from '../src/logic/head.ts'
import { defineResources } from '../src/logic/resources.ts'
import { searchParam, type RouteTable } from '../src/logic/route-table.ts'
import { createRunner } from '../src/server/run.ts'
import {
    createSessions,
    newSessionToken,
    sessionCookieSpec,
    sessionIdOf,
} from '../src/server/session.ts'
import { fakeD1, fakeR2, fakeRateLimit } from '../src/test/fake-bindings.ts'
import { defineServerApp } from '../src/worker/server-app.ts'

/**
 * A small app for the Worker, head and SEO tests: a route table with every
 * kind of page (SSR, prerendered, a param route, an auth-only page, a
 * noindex page), its site head, resources with kit sessions, and a server
 * app over them. Test-only (never ships).
 */

const page = () => Promise.resolve({ default: () => null })

export const routes = {
    Home: {
        path: '/',
        render: 'ssr',
        head: { title: 'Home', description: 'The home page.' },
        page,
    },
    Docs: {
        path: '/docs',
        render: 'prerender',
        head: { title: 'Docs', description: 'How it works.' },
        page,
    },
    Plan: {
        path: '/plans/:planId',
        search: {
            tab: searchParam.oneOf({
                values: ['gear', 'stats'],
                fallback: 'gear',
            }),
        },
        render: 'ssr',
        head: ({ params }) => ({
            title: `Plan ${params.planId ?? ''}`,
            description: 'One plan.',
        }),
        page,
    },
    Live: {
        path: '/live',
        render: 'ssr',
        ssr: 'stream',
        head: { title: 'Live', description: 'Streamed.' },
        page,
    },
    Account: { path: '/account', render: 'ssr', auth: 'required', page },
    SignIn: {
        path: '/sign-in',
        render: 'ssr',
        head: { title: 'Sign in', description: 'd', robots: 'noindex' },
        page,
    },
    NotFound: { path: null, render: 'ssr', page },
} as const satisfies RouteTable

export const siteHead: SiteHead = {
    name: 'Fixture',
    origin: 'https://fixture.example',
    lang: 'en',
    locale: 'en_US',
    titleTemplate: '%s · Fixture',
    description: 'A fixture site.',
    image: '/card.png',
}

export const APP_CRON = '0 3 * * *'

export const resources = defineResources({
    name: 'fixture-app',
    compatibility: { date: '2026-11-01', flags: ['nodejs_compat'] },
    d1: { DB: {} },
    r2: { FILES: {} },
    rateLimits: {
        SIGN_IN_LIMIT: { namespaceId: '1001', limit: 5, period: 60 },
    },
    durableObjects: { FEED: { className: 'Feed', migrationTag: 'v1' } },
    crons: [APP_CRON],
    sessions: { database: 'DB' },
    readCache: true,
})

/** Users are `u-*` ids; anything else has no user (signed out). */
export const sessions = createSessions<{ readonly name: string }>({
    resources,
    lookupUser: async ({ user_id }) =>
        user_id.startsWith('u-') ? { name: user_id.slice(2) } : undefined,
})

export const runner = createRunner({ resources, layer: Layer.empty })

/** The fixture app's `env` over fresh fakes (or the given D1). */
export function fixtureEnv(db = fakeD1()) {
    return {
        DB: db,
        FILES: fakeR2(),
        SIGN_IN_LIMIT: fakeRateLimit(),
        FEED: {
            idFromName: () => 'id',
            get: () => ({ fetch: async () => new Response() }),
        },
    }
}

/** The server app: `Plan`'s probe says `missing` has no record and `broken` fails. */
export function fixtureServerApp(
    jobs: readonly { cron: string; run: (env: unknown) => Promise<void> }[] = []
) {
    return defineServerApp({
        routes,
        resources,
        runner,
        sessions,
        status: {
            Plan: ({ planId }) =>
                planId === 'broken'
                    ? Effect.die('probe failed')
                    : Effect.succeed(planId !== 'missing'),
        },
        jobs,
    })
}

/**
 * Inserts a session row for `user_id` expiring at `expiresMs` and returns a
 * request for `url` carrying its cookie.
 */
export async function requestWithSession({
    db,
    url,
    user_id,
    expiresMs = Date.now() + 60_000,
    method = 'GET',
}: {
    db: ReturnType<typeof fakeD1>
    url: string
    user_id: string
    expiresMs?: number
    method?: string
}): Promise<Request> {
    const token = newSessionToken()
    db.db
        .query(
            'INSERT INTO sessions (session_id, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)'
        )
        .run(
            await sessionIdOf(token),
            user_id,
            new Date().toISOString(),
            new Date(expiresMs).toISOString()
        )
    const { name } = sessionCookieSpec(new URL(url))
    return new Request(url, { method, headers: { cookie: `${name}=${token}` } })
}
