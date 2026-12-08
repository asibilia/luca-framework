import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'
import { Effect } from 'effect'

import {
    call,
    findUser,
    fixtureEnv,
    fixtureSessions,
    insertUser,
    LOCAL,
    PROD,
    resources,
    withCookie,
} from './fixtures/sessions-app.ts'
import {
    createSessions,
    SESSION_TTL_SECONDS,
    sessionCookie,
    sessionCookieSpec,
    SIGNED_OUT,
} from './session.ts'

import { fakeD1 } from '../test/fake-bindings.ts'

const count = (env: ReturnType<typeof fixtureEnv>, table: string) =>
    (
        env.DB.db.query(`SELECT COUNT(*) AS n FROM ${table}`).get() as {
            n: number
        }
    ).n

/** Signs `user_id` in (creating the user in the same batch); returns its cookie. */
async function signIn(
    env: ReturnType<typeof fixtureEnv>,
    user_id = 'u1',
    url = LOCAL
) {
    const { sessions } = fixtureSessions()
    const { result, record } = await call(
        sessions.signIn({
            user_id,
            before: [insertUser(env.DB, { user_id, display_name: 'Voltar' })],
        }),
        { env, url }
    )
    expect(result._tag).toBe('Ok')
    const cookie = record.cookies[0]
    if (cookie === undefined) throw new Error('no cookie')
    return cookie
}

describe('createSessions: sign in', () => {
    it("sets an HttpOnly SameSite=Lax cookie and inserts the session with the app's statements in one batch", async () => {
        const env = fixtureEnv()
        const batches: number[] = []
        const batch = env.DB.batch
        const DB = Object.assign(Object.create(env.DB), {
            batch: (statements: Parameters<typeof batch>[0]) => {
                batches.push(statements.length)
                return batch(statements)
            },
        })
        const cookie = await signIn({ ...env, DB })
        expect(batches).toEqual([2])
        expect(cookie).toMatch(/^sid=[A-Za-z0-9_-]{43};/)
        expect(cookie).toContain('HttpOnly')
        expect(cookie).toMatch(/SameSite=Lax/i)
        expect(cookie).toContain('Path=/')
        expect(cookie).toContain(`Max-Age=${SESSION_TTL_SECONDS}`)
        expect(cookie).not.toContain('Secure')
        // The user and the session landed together; D1 holds the token's hash.
        expect(count(env, 'users')).toBe(1)
        const token = /^sid=([^;]+)/.exec(cookie)?.[1]
        const row = env.DB.db
            .query('SELECT session_id, user_id FROM sessions')
            .get() as { session_id: string; user_id: string }
        expect(row.user_id).toBe('u1')
        expect(row.session_id).not.toBe(token)
        expect(row.session_id).toMatch(/^[0-9a-f]{64}$/)
    })

    it('production cookies are Secure and __Host- prefixed (any non-local host)', () => {
        expect(sessionCookieSpec(PROD)).toEqual({
            name: '__Host-sid',
            secure: true,
        })
        expect(sessionCookieSpec(new URL('http://evil.example/'))).toEqual({
            name: '__Host-sid',
            secure: true,
        })
        const cookie = sessionCookie({ url: PROD, token: 'x'.repeat(43) })
        expect(cookie).toMatch(/^__Host-sid=/)
        expect(cookie).toContain('Secure')
        expect(cookie).toContain('HttpOnly')
    })

    it('refuses a declaration without `sessions`', () => {
        expect(() =>
            createSessions({
                resources: { ...resources, sessions: undefined },
                lookupUser: findUser,
            })
        ).toThrow('sessions: { database }')
    })
})

describe('createSessions: resolve', () => {
    it('resolves the signed-in user from the cookie until the session expires', async () => {
        const env = fixtureEnv()
        const cookie = await signIn(env)
        const { sessions } = fixtureSessions()
        const request = withCookie(LOCAL, cookie)
        expect(
            await sessions.resolve(request, env.DB, Date.now())
        ).toMatchObject({
            _tag: 'SignedIn',
            user_id: 'u1',
            user: { user_id: 'u1', display_name: 'Voltar' },
        })
        const later = Date.now() + (SESSION_TTL_SECONDS + 60) * 1000
        expect(await sessions.resolve(request, env.DB, later)).toEqual(
            SIGNED_OUT
        )
    })

    it('no, a malformed or an unknown cookie is signed out (no D1 read without a well-formed token); so is a session whose user is gone', async () => {
        const env = fixtureEnv()
        const { sessions } = fixtureSessions()
        const at = (cookie?: string) =>
            sessions.resolve(
                new Request(LOCAL, cookie ? { headers: { cookie } } : {}),
                env.DB,
                Date.now()
            )
        expect(await at()).toEqual(SIGNED_OUT)
        expect(await at('sid=nope')).toEqual(SIGNED_OUT)
        expect(env.DB.statements()).toBe(0)
        expect(await at(`sid=${'a'.repeat(43)}`)).toEqual(SIGNED_OUT)
        expect(env.DB.sessionLookups()).toBe(1)

        const cookie = await signIn(env)
        env.DB.db.query('DELETE FROM users').run()
        expect(await at(cookie.split(';')[0])).toEqual(SIGNED_OUT)
    })

    it('lazy: reads D1 only when resolved, once per request however often', async () => {
        const env = fixtureEnv()
        const cookie = await signIn(env)
        const { sessions } = fixtureSessions()
        let dbAsked = 0
        const db = () => {
            dbAsked += 1
            return env.DB
        }
        expect(sessions.lazy(new Request(LOCAL), db, Date.now())).toEqual(
            SIGNED_OUT
        )
        const slot = sessions.lazy(withCookie(LOCAL, cookie), db, Date.now())
        expect(slot._tag).toBe('Lazy')
        expect(dbAsked).toBe(0)
        expect(env.DB.sessionLookups()).toBe(0)

        // Two reads of the session in one call, plus a second call on the same slot.
        const read = Effect.gen(function* () {
            yield* sessions.current
            return yield* sessions.require
        })
        const first = await call(read, { env, session: slot })
        await call(sessions.current, { env, session: slot })
        expect(first.result).toMatchObject({
            _tag: 'Ok',
            value: { _tag: 'SignedIn', user_id: 'u1' },
        })
        expect(first.record.sessionRead).toBe(true)
        expect(dbAsked).toBe(1)
        expect(env.DB.sessionLookups()).toBe(1)
    })
})

describe('createSessions: require, sign out and cleanup', () => {
    it('require fails with a typed Unauthorized when signed out', async () => {
        const { sessions } = fixtureSessions()
        const { result } = await call(sessions.require, { env: fixtureEnv() })
        expect(result).toEqual({
            _tag: 'Err',
            error: { _tag: 'Unauthorized', message: 'Sign in to continue.' },
        })
    })

    it('sign out deletes the row, tells the app (onEnded) and clears the cookie', async () => {
        const env = fixtureEnv()
        const cookie = await signIn(env)
        const { sessions, ended } = fixtureSessions()
        const session = await sessions.resolve(
            withCookie(LOCAL, cookie),
            env.DB,
            Date.now()
        )
        const { result, record } = await call(sessions.signOut, {
            env,
            session,
        })
        expect(result._tag).toBe('Ok')
        expect(count(env, 'sessions')).toBe(0)
        expect(ended).toEqual([['u1']])
        expect(record.cookies[0]).toMatch(/^sid=;.*Max-Age=0/)

        // Signed out already: only the cookie is cleared.
        const again = await call(sessions.signOut, { env })
        expect(again.record.cookies).toHaveLength(1)
        expect(ended).toHaveLength(1)
    })

    it('purgeExpired deletes a bounded batch of expired sessions, oldest first, and leaves live ones', async () => {
        const env = fixtureEnv()
        await signIn(env, 'live')
        const insert = env.DB.db.prepare(
            'INSERT INTO sessions VALUES (?1, ?2, ?3, ?4)'
        )
        for (let i = 0; i < 5; i += 1) {
            const at = new Date(Date.now() - 60_000 + i).toISOString()
            insert.run(`s_${i}`, `old_${i}`, at, at)
        }
        const { sessions, ended } = fixtureSessions()
        const first = await call(sessions.purgeExpired(3), { env })
        expect(first.result).toEqual({ _tag: 'Ok', value: 3 })
        expect(ended).toEqual([['old_0', 'old_1', 'old_2']])
        const rest = await call(sessions.purgeExpired(3), { env })
        expect(rest.result).toEqual({ _tag: 'Ok', value: 2 })
        const none = await call(sessions.purgeExpired(3), { env })
        expect(none.result).toEqual({ _tag: 'Ok', value: 0 })
        // onEnded is not called for an empty batch.
        expect(ended).toHaveLength(2)
        expect(count(env, 'sessions')).toBe(1)
    })
})

describe('fakeD1 with an app-owned sessions table', () => {
    it("fakeD1 with sessionsSchema 'app' runs only the app's migrations, so the app's sessions table stands", () => {
        const dir = mkdtempSync(join(tmpdir(), 'ui-kit-fake-d1-'))
        try {
            writeFileSync(
                join(dir, '0001_sessions.sql'),
                'CREATE TABLE sessions (session_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, device TEXT)'
            )
            const DB = fakeD1({ migrations: [dir], sessionsSchema: 'app' })
            const columns = DB.db
                .query('PRAGMA table_info(sessions)')
                .all() as { name: string }[]
            expect(columns.map((column) => column.name)).toContain('device')
        } finally {
            rmSync(dir, { recursive: true, force: true })
        }
    })
})
