import { ok } from '@alecsibilia/ui-kit/logic'
import { DEFAULT_SESSIONS_CRON } from '@alecsibilia/ui-kit/logic'
import { fakeRateLimit } from '@alecsibilia/ui-kit/test'
import { runScheduled } from '@alecsibilia/ui-kit/worker'
import { describe, expect, it } from 'bun:test'

import {
    getAccountProgram,
    getViewerProgram,
    signInProgram,
    signOutProgram,
    updateDisplayNameProgram,
} from './account.programs.ts'

import {
    callProgram,
    fakeAppEnv,
    fakeDemoD1,
    sessionFrom,
    type FakeDemoD1,
} from '../../../tests/support/fake-app-env.ts'
import { serverApp } from '../../../worker/server-app.ts'
import { signInLimitKey } from '../services/account-sign-in-limit.services.ts'
import { SIGN_IN_CLEANUP_LIMIT } from '../services/account.services.ts'

const count = (db: FakeDemoD1, table: 'users' | 'sessions') =>
    (db.db.query(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n

/** Signs in as `name` over `db`; returns the call and the session it started. */
async function signedIn(db: FakeDemoD1, name = 'Voltar') {
    const env = fakeAppEnv({ DB: db })
    const signed = await callProgram(signInProgram({ display_name: name }), {
        env,
    })
    const session = await sessionFrom(db, signed.record.cookies[0]!)
    return { env, signed, session }
}

describe('demo accounts: a demo user per sign-in, over the kit sessions', () => {
    it('sign in creates a user and a session that resolves to it (name trimmed)', async () => {
        const db = fakeDemoD1()
        const { signed, session } = await signedIn(db, '  Voltar ')
        expect(signed.result).toMatchObject({
            _tag: 'Ok',
            value: { display_name: 'Voltar' },
        })
        expect(signed.record.cookies).toHaveLength(1)
        expect(count(db, 'users')).toBe(1)
        expect(session).toMatchObject({
            _tag: 'SignedIn',
            user: { display_name: 'Voltar' },
        })
    })

    it('protected reads and writes fail with typed Unauthorized without a session; the viewer is Anonymous', async () => {
        const account = await callProgram(getAccountProgram(undefined))
        expect(account.result).toMatchObject({
            _tag: 'Err',
            error: { _tag: 'Unauthorized' },
        })
        const rename = await callProgram(
            updateDisplayNameProgram({ display_name: 'Nope' })
        )
        expect(rename.result).toMatchObject({
            _tag: 'Err',
            error: { _tag: 'Unauthorized' },
        })
        const viewer = await callProgram(getViewerProgram(undefined))
        expect(viewer.result).toEqual(ok({ _tag: 'Anonymous' }))
        expect(viewer.record.sessionRead).toBe(true)
    })

    it('signed in: account, rename (field errors on bad input), sign out removes the session and its demo user', async () => {
        const db = fakeDemoD1()
        const { env, session } = await signedIn(db)

        const account = await callProgram(getAccountProgram(undefined), {
            env,
            session,
        })
        expect(account.result).toMatchObject({
            _tag: 'Ok',
            value: { display_name: 'Voltar' },
        })

        const bad = await callProgram(
            updateDisplayNameProgram({ display_name: 'x' }),
            { env, session }
        )
        expect(bad.result).toMatchObject({
            _tag: 'Err',
            error: {
                _tag: 'ValidationFailed',
                field_errors: [
                    {
                        field: 'display_name',
                        message: 'Use 2 to 32 characters.',
                    },
                ],
            },
        })

        const renamed = await callProgram(
            updateDisplayNameProgram({ display_name: 'Thrall' }),
            { env, session }
        )
        expect(renamed.result).toMatchObject({
            _tag: 'Ok',
            value: { display_name: 'Thrall' },
        })

        const out = await callProgram(signOutProgram(undefined), {
            env,
            session,
        })
        expect(out.result._tag).toBe('Ok')
        expect(out.record.cookies[0]).toMatch(/Max-Age=0/)
        expect(count(db, 'sessions')).toBe(0)
        expect(count(db, 'users')).toBe(0)
    })

    it('form posts decode FormData and URLSearchParams; reserved _ fields are dropped', async () => {
        const form = new FormData()
        form.set('display_name', 'Jaina')
        form.set('_return', '/sign-in')
        form.set('_next', '/account')
        const { result } = await callProgram(signInProgram(form))
        expect(result).toMatchObject({
            _tag: 'Ok',
            value: { display_name: 'Jaina' },
        })

        const bad = new URLSearchParams({ display_name: '!!' })
        const failed = await callProgram(signInProgram(bad))
        expect(failed.result).toMatchObject({
            _tag: 'Err',
            error: {
                _tag: 'ValidationFailed',
                field_errors: [{ field: 'display_name' }],
            },
        })
    })
})

describe('sign-in abuse: rate limit and expired-session cleanup', () => {
    it('over the limit, signIn fails with a typed RateLimited, writes nothing, and counts per client', async () => {
        const db = fakeDemoD1()
        const limiter = fakeRateLimit(2)
        const env = fakeAppEnv({ DB: db, SIGN_IN_LIMIT: limiter })
        const as = (clientIp: string, display_name = 'Voltar') =>
            callProgram(signInProgram({ display_name }), { env, clientIp })
        expect((await as('203.0.113.7')).result._tag).toBe('Ok')
        expect((await as('203.0.113.7')).result._tag).toBe('Ok')
        const third = await as('203.0.113.7')
        expect(third.result).toMatchObject({
            _tag: 'Err',
            error: { _tag: 'RateLimited', retry_after_sec: 60 },
        })
        expect(third.record.cookies).toEqual([])
        expect(count(db, 'users')).toBe(2)
        // Keyed by client: another address still signs in.
        expect((await as('198.51.100.1')).result._tag).toBe('Ok')
        expect(limiter.calls).toContain(signInLimitKey('203.0.113.7'))
        // A bad payload is refused before it counts against the limit.
        const before = limiter.calls.length
        await as('203.0.113.7', '!')
        expect(limiter.calls.length).toBe(before)
    })

    it('without CF-Connecting-IP (vite dev) every caller shares the `local` key', async () => {
        const limiter = fakeRateLimit()
        await callProgram(signInProgram({ display_name: 'Voltar' }), {
            env: fakeAppEnv({ SIGN_IN_LIMIT: limiter }),
        })
        expect(limiter.calls).toEqual(['sign-in:local'])
        expect(signInLimitKey('2001:db8::1')).toBe('sign-in:2001:db8::1')
    })

    it('signIn removes a bounded batch of expired sessions and their demo users; the kit cron clears the rest', async () => {
        const db = fakeDemoD1()
        const past = new Date(Date.now() - 1000).toISOString()
        const insertUser = db.db.prepare(
            "INSERT INTO users VALUES (?1, 'Old', ?2)"
        )
        const insertSession = db.db.prepare(
            'INSERT INTO sessions VALUES (?1, ?2, ?3, ?4)'
        )
        const expired = SIGN_IN_CLEANUP_LIMIT + 5
        for (let i = 0; i < expired; i += 1) {
            insertUser.run(`old_${i}`, past)
            insertSession.run(
                `s_${i}`,
                `old_${i}`,
                past,
                new Date(Date.now() - 1000 - i).toISOString()
            )
        }
        // A live session (and its user) is never touched.
        const { signed } = await signedIn(db, 'Live')
        expect(signed.result._tag).toBe('Ok')
        expect(count(db, 'sessions')).toBe(expired - SIGN_IN_CLEANUP_LIMIT + 1)
        expect(count(db, 'users')).toBe(expired - SIGN_IN_CLEANUP_LIMIT + 1)

        // The kit's hourly cron (from `sessions` in `src/resources.ts`).
        const log = console.info
        console.info = () => {}
        try {
            await runScheduled({
                app: serverApp,
                cron: DEFAULT_SESSIONS_CRON,
                env: fakeAppEnv({ DB: db }),
            })
        } finally {
            console.info = log
        }
        expect(count(db, 'sessions')).toBe(1)
        expect(count(db, 'users')).toBe(1)
    })
})
