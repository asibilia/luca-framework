import { createRequestEvent, isResponseEnvelope } from '@solidjs/web'
import { provideRequestEvent } from '@solidjs/web/storage'
import { describe, expect, it, spyOn } from 'bun:test'
import { Effect } from 'effect'

import { bindingsOf } from './bindings.ts'
import { Unauthorized } from './errors.ts'
import {
    fixtureEnv,
    fixtureSessions,
    insertUser,
    LOCAL,
    resources,
    runner,
} from './fixtures/sessions-app.ts'
import { sharedRead } from './read-cache.ts'
import { RequestInfo } from './request-info.ts'
import { UNEXPECTED_SERVER_ERROR_MESSAGE } from './run-effect.ts'

/** Runs `run` inside a request scope whose `locals` are `locals`, as the Worker sets them. */
function inRequest<T>(
    locals: Record<string, unknown>,
    run: () => Promise<T>,
    url = LOCAL
): Promise<T> {
    const request = new Request(url, {
        headers: { 'CF-Connecting-IP': '203.0.113.7' },
    })
    return provideRequestEvent(createRequestEvent(request, { locals }), run)
}

/** A runner result's response headers (Solid's `respond` envelope) and value. */
function envelopeOf(value: unknown): { headers: Headers; value: unknown } {
    if (!isResponseEnvelope(value)) return { headers: new Headers(), value }
    return { headers: value.headers, value: value.value }
}

const { sessions } = fixtureSessions()
const shared = sharedRead<number>({
    maxAgeSec: 10,
    staleWhileRevalidateSec: 60,
    tags: (n) => [`thing:${n}`],
})

describe('createRunner: runApp', () => {
    it('puts the cookies a program set on the response, with the value', async () => {
        const env = fixtureEnv()
        const program = sessions.signIn({
            user_id: 'u1',
            before: [insertUser(env.DB, { user_id: 'u1', display_name: 'A' })],
        })
        const out = envelopeOf(
            await inRequest({ env }, () => runner.runApp(program))
        )
        expect(out.value).toMatchObject({ _tag: 'Ok' })
        expect(out.headers.getSetCookie()).toHaveLength(1)
        expect(out.headers.getSetCookie()[0]).toMatch(/^sid=/)
    })

    it('gives programs the request (client IP) and the env from locals; outside a request it throws', async () => {
        const program = Effect.gen(function* () {
            const info = yield* RequestInfo
            return info.client_ip
        })
        const out = envelopeOf(
            await inRequest({ env: fixtureEnv() }, () => runner.runApp(program))
        )
        expect(out.value).toEqual({ _tag: 'Ok', value: '203.0.113.7' })
        // Solid warns about the missing event before the kit throws.
        const warned = spyOn(console, 'warn').mockImplementation(() => {})
        await expect(runner.runApp(program)).rejects.toThrow(
            'outside a request scope'
        )
        warned.mockRestore()
    })
})

describe('createRunner: runRead', () => {
    it('a shared Ok gets edge cache headers; an Err is never cached', async () => {
        const ok = envelopeOf(
            await inRequest({ env: fixtureEnv() }, () =>
                runner.runRead({ policy: shared, program: Effect.succeed(7) })
            )
        )
        expect(ok.value).toEqual({ _tag: 'Ok', value: 7 })
        expect(ok.headers.get('Cache-Control')).toBe('no-cache')
        expect(ok.headers.get('CDN-Cache-Control')).toBe(
            'public, max-age=10, stale-while-revalidate=60'
        )
        expect(ok.headers.get('Cache-Tag')).toBe('thing:7')

        const failed = envelopeOf(
            await inRequest({ env: fixtureEnv() }, () =>
                runner.runRead({
                    policy: shared,
                    program: Effect.fail(new Unauthorized({ message: 'no' })),
                })
            )
        )
        expect(failed.value).toEqual({
            _tag: 'Err',
            error: { _tag: 'Unauthorized', message: 'no' },
        })
        expect(failed.headers.get('Cache-Control')).toBe('no-store')
        expect(failed.headers.get('CDN-Cache-Control')).toBeNull()
    })

    it('a read that read the session is private, no-store, whatever its policy', async () => {
        const program = sessions.current.pipe(Effect.as(1))
        const out = envelopeOf(
            await inRequest({ env: fixtureEnv() }, () =>
                runner.runRead({ policy: shared, program })
            )
        )
        expect(out.value).toEqual({ _tag: 'Ok', value: 1 })
        expect(out.headers.get('Cache-Control')).toBe('private, no-store')
        expect(out.headers.get('CDN-Cache-Control')).toBeNull()
    })

    it('a defect is thrown sanitized (no cache headers, no server details)', async () => {
        const logged = spyOn(console, 'error').mockImplementation(() => {})
        const thrown = await inRequest({ env: fixtureEnv() }, () =>
            runner.runRead({
                policy: shared,
                program: Effect.die(new Error('secret detail')),
            })
        ).catch((error: unknown) => error)
        logged.mockRestore()
        expect(thrown).toBeInstanceOf(Error)
        expect(String(thrown)).toBe(`Error: ${UNEXPECTED_SERVER_ERROR_MESSAGE}`)
        expect(String(thrown)).not.toContain('secret')
    })
})

describe('createRunner: runWithEnv', () => {
    it('runs outside a request: the given env, signed out, no client IP', async () => {
        const env = fixtureEnv()
        const { env: appEnv } = bindingsOf(resources)
        const program = Effect.gen(function* () {
            const { DB } = yield* appEnv
            const row = yield* Effect.promise(() =>
                DB.prepare('SELECT 1 AS n').first<{ n: number }>()
            )
            const session = yield* sessions.current
            const info = yield* RequestInfo
            return { n: row?.n, session: session._tag, ip: info.client_ip }
        })
        expect(await runner.runWithEnv({ env, program })).toEqual({
            _tag: 'Ok',
            value: { n: 1, session: 'SignedOut', ip: undefined },
        })
    })
})
