import { describe, expect, it, spyOn } from 'bun:test'
import { Effect } from 'effect'

import {
    defineServerApp,
    prepareAppRequest,
    runScheduled,
    type PreparedRequest,
} from './server-app.ts'

import {
    APP_CRON,
    fixtureEnv,
    fixtureServerApp,
    requestWithSession,
} from '../../testing/worker-fixture-app.ts'
import * as logic from '../logic/index.ts'
import { DEFAULT_SESSIONS_CRON } from '../logic/resources.ts'
import { Guard, type GuardAnswer, type GuardInput } from '../server/guard.ts'
import type { SessionState } from '../server/session.ts'
import { fakeD1 } from '../test/fake-bindings.ts'

const at = (path: string) => new Request(`http://127.0.0.1:4849${path}`)

/** The fixture app with a guard that records each input and answers `decide`. */
function guardedApp(
    decide: (input: GuardInput) => Effect.Effect<GuardAnswer> = () =>
        Effect.succeed(Guard.render())
) {
    const inputs: GuardInput[] = []
    const app = defineServerApp({
        ...fixtureServerApp(),
        guard: (input: GuardInput) =>
            Effect.suspend(() => {
                inputs.push(input)
                return decide(input)
            }),
    })
    return { app, inputs }
}

describe('defineServerApp: the security table', () => {
    it('takes the app security table as `security` and returns it on the app', () => {
        const security = logic.defineSecurity({ wasm: true })
        const app = defineServerApp({ ...fixtureServerApp(), security })
        expect(app.security).toBe(security)
    })
})

describe('prepareAppRequest: classify, prelude, page status', () => {
    it('a page whose primary record is missing is a 404; known records, pages without a probe and a failed probe are 200', async () => {
        const app = fixtureServerApp()
        const env = fixtureEnv()
        const statusOf = async (path: string) =>
            (await prepareAppRequest({ app, request: at(path), env })).status
        expect(await statusOf('/plans/missing')).toBe(404)
        expect(await statusOf('/plans/missing?tab=stats')).toBe(404)
        expect(await statusOf('/plans/voltar-main')).toBe(200)
        expect(await statusOf('/')).toBe(200)
        const quiet = spyOn(console, 'error').mockImplementation(() => {})
        expect(await statusOf('/plans/broken')).toBe(200)
        quiet.mockRestore()
    })

    it('an auth-required page without a session answers the redirect and runs no probe; with one it resolves from the D1 binding', async () => {
        const app = fixtureServerApp()
        const redirected = await prepareAppRequest({
            app,
            request: at('/account'),
            env: fixtureEnv(),
        })
        expect(redirected.kind._tag).toBe('Page')
        expect(redirected.prelude._tag).toBe('Respond')
        expect(redirected.status).toBe(200)

        const db = fakeD1()
        const request = await requestWithSession({
            db,
            url: 'http://127.0.0.1:4849/account',
            user_id: 'u-voltar',
        })
        const signedIn = await prepareAppRequest({
            app,
            request,
            env: fixtureEnv(db),
        })
        expect(signedIn.prelude).toMatchObject({
            _tag: 'Render',
            session: { _tag: 'SignedIn' },
        })
    })

    it('a missing sessions binding is named when the lookup runs', async () => {
        const app = fixtureServerApp()
        const request = await requestWithSession({
            db: fakeD1(),
            url: 'http://127.0.0.1:4849/account',
            user_id: 'u-voltar',
        })
        await expect(
            prepareAppRequest({ app, request, env: {} })
        ).rejects.toThrow('D1 binding `DB`')
    })
})

describe('prepareAppRequest: the route guard', () => {
    it('a guard running input.session gets SignedIn with the cookie user_id, and SignedOut with no cookie', async () => {
        const seen: SessionState[] = []
        const { app } = guardedApp(({ session }) =>
            Effect.gen(function* () {
                seen.push(yield* session)
                return Guard.render()
            })
        )
        const db = fakeD1()
        const request = await requestWithSession({
            db,
            url: 'http://127.0.0.1:4849/',
            user_id: 'u-voltar',
        })
        await prepareAppRequest({ app, request, env: fixtureEnv(db) })
        await prepareAppRequest({ app, request: at('/'), env: fixtureEnv() })
        expect(seen).toHaveLength(2)
        expect(seen[0]).toMatchObject({ _tag: 'SignedIn', user_id: 'u-voltar' })
        expect(seen[1]).toEqual({ _tag: 'SignedOut' })
    })

    it('a guard that never runs input.session reads no D1; one that runs it twice on an auth-required page reads it once', async () => {
        const quiet = guardedApp()
        const db = fakeD1()
        await prepareAppRequest({
            app: quiet.app,
            request: await requestWithSession({
                db,
                url: 'http://127.0.0.1:4849/',
                user_id: 'u-voltar',
            }),
            env: fixtureEnv(db),
        })
        expect(quiet.inputs).toHaveLength(1)
        expect(db.sessionLookups()).toBe(0)

        const twice = guardedApp(({ session }) =>
            Effect.gen(function* () {
                yield* session
                yield* session
                return Guard.render()
            })
        )
        const authDb = fakeD1()
        await prepareAppRequest({
            app: twice.app,
            request: await requestWithSession({
                db: authDb,
                url: 'http://127.0.0.1:4849/account',
                user_id: 'u-voltar',
            }),
            env: fixtureEnv(authDb),
        })
        expect(twice.inputs).toHaveLength(1)
        expect(authDb.sessionLookups()).toBe(1)
    })

    it('after a NotFound or a redirect the status probe is not called; after a 200 render it is', async () => {
        let probes = 0
        const { app: guarded } = guardedApp(({ url }) =>
            Effect.succeed(
                url.pathname === '/plans/a'
                    ? Guard.notFound()
                    : url.pathname === '/plans/b'
                      ? Guard.redirect({ to: '/plans/c', status: 302 })
                      : Guard.render()
            )
        )
        const app = defineServerApp({
            ...guarded,
            status: {
                Plan: () =>
                    Effect.sync(() => {
                        probes += 1
                        return true
                    }),
            },
        })
        const env = fixtureEnv()
        await prepareAppRequest({ app, request: at('/plans/a'), env })
        await prepareAppRequest({ app, request: at('/plans/b'), env })
        expect(probes).toBe(0)
        await prepareAppRequest({ app, request: at('/plans/c'), env })
        expect(probes).toBe(1)
    })

    it('a POST to a page path reaches the guard with method POST', async () => {
        const { app, inputs } = guardedApp()
        await prepareAppRequest({
            app,
            request: new Request('http://127.0.0.1:4849/plans/voltar-main', {
                method: 'POST',
                body: 'name=x',
                headers: {
                    'content-type': 'application/x-www-form-urlencoded',
                },
            }),
            env: fixtureEnv(),
        })
        expect(inputs).toHaveLength(1)
        expect(inputs[0]?.method).toBe('POST')
        expect(inputs[0]?.route).toEqual({
            _tag: 'Page',
            tag: 'Plan',
            params: { planId: 'voltar-main' },
        })
    })

    it('a GET and a POST to /_server and a GET for /assets/x.js never call the guard', async () => {
        const { app, inputs } = guardedApp()
        const env = fixtureEnv()
        await prepareAppRequest({ app, request: at('/_server?id=x'), env })
        await prepareAppRequest({
            app,
            request: new Request('http://127.0.0.1:4849/_server?id=x', {
                method: 'POST',
            }),
            env,
        })
        await prepareAppRequest({ app, request: at('/assets/x.js'), env })
        expect(inputs).toHaveLength(0)
        await prepareAppRequest({ app, request: at('/'), env })
        expect(inputs).toHaveLength(1)
    })

    it('PreparedRequest status is 200 | 301 | 302 | 303 | 307 | 308 | 404 | 410 | 500', async () => {
        const statuses: PreparedRequest['status'][] = [
            200, 301, 302, 303, 307, 308, 404, 410, 500,
        ]
        // @ts-expect-error 418 is no status a page request is prepared with
        const teapot: PreparedRequest['status'] = 418
        expect([...statuses, teapot]).toHaveLength(10)

        const { app } = guardedApp(({ url }) =>
            Effect.succeed(
                url.pathname === '/'
                    ? Guard.redirect({ to: '/docs', status: 308 })
                    : Guard.render({ status: 410 })
            )
        )
        const env = fixtureEnv()
        const moved = await prepareAppRequest({ app, request: at('/'), env })
        const gone = await prepareAppRequest({
            app,
            request: at('/plans/voltar-main'),
            env,
        })
        expect(moved.status).toBe(308)
        expect(gone.status).toBe(410)
    })
})

describe('runScheduled', () => {
    it('the sessions cleanup runs on its cron only: expired rows go, live ones stay; app jobs run on theirs', async () => {
        const ran: string[] = []
        const app = fixtureServerApp([
            {
                cron: APP_CRON,
                run: async () => {
                    ran.push(APP_CRON)
                },
            },
        ])
        const db = fakeD1()
        const url = 'http://127.0.0.1:4849/'
        for (const user_id of ['u-a', 'u-b', 'u-c'])
            await requestWithSession({
                db,
                url,
                user_id,
                expiresMs: Date.now() - 1000,
            })
        await requestWithSession({ db, url, user_id: 'u-live' })
        const count = () =>
            (
                db.db.query('SELECT COUNT(*) AS n FROM sessions').get() as {
                    n: number
                }
            ).n
        const quiet = spyOn(console, 'info').mockImplementation(() => {})

        await runScheduled({ app, cron: APP_CRON, env: fixtureEnv(db) })
        expect(ran).toEqual([APP_CRON])
        expect(count()).toBe(4)

        await runScheduled({
            app,
            cron: DEFAULT_SESSIONS_CRON,
            env: fixtureEnv(db),
        })
        quiet.mockRestore()
        expect(ran).toEqual([APP_CRON])
        expect(db.db.query('SELECT user_id FROM sessions').all()).toEqual([
            { user_id: 'u-live' },
        ])
    })
})
