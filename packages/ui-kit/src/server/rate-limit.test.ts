import { describe, expect, it } from 'bun:test'

import { call, fixtureEnv } from './fixtures/sessions-app.ts'
import { rateLimit } from './rate-limit.ts'

/* Rate limits over a Workers Rate Limiting binding (`rateLimit`). */

const signInLimit = rateLimit({
    binding: 'SIGN_IN_LIMIT',
    key: (ip) => `sign-in:${ip}`,
    period: 60,
    message: 'Too many sign-ins.',
})

describe('rateLimit', () => {
    it('over the limit: a typed RateLimited with the period to wait; other clients still pass', async () => {
        const env = fixtureEnv()
        const as = async (clientIp: string) =>
            (await call(signInLimit, { env, clientIp })).result
        expect((await as('203.0.113.7'))._tag).toBe('Ok')
        expect((await as('203.0.113.7'))._tag).toBe('Ok')
        expect(await as('203.0.113.7')).toEqual({
            _tag: 'Err',
            error: {
                _tag: 'RateLimited',
                message: 'Too many sign-ins.',
                retry_after_sec: 60,
            },
        })
        expect((await as('198.51.100.1'))._tag).toBe('Ok')
        expect(env.SIGN_IN_LIMIT.calls).toContain('sign-in:203.0.113.7')
    })

    it('without CF-Connecting-IP (vite dev) every caller shares the `local` key', async () => {
        const env = fixtureEnv()
        await call(signInLimit, { env })
        expect(env.SIGN_IN_LIMIT.calls).toEqual(['sign-in:local'])
    })
})
