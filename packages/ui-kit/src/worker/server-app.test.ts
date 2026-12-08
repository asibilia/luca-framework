import { describe, expect, it, spyOn } from 'bun:test'

import {
    defineServerApp,
    prepareAppRequest,
    runScheduled,
} from './server-app.ts'

import {
    APP_CRON,
    fixtureEnv,
    fixtureServerApp,
    requestWithSession,
} from '../../testing/worker-fixture-app.ts'
import * as logic from '../logic/index.ts'
import { DEFAULT_SESSIONS_CRON } from '../logic/resources.ts'
import { fakeD1 } from '../test/fake-bindings.ts'

const at = (path: string) => new Request(`http://127.0.0.1:4849${path}`)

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
