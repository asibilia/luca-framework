import { describe, expect, it } from 'bun:test'

import { bindingsOf } from './bindings.ts'
import { resources } from './fixtures/sessions-app.ts'

import { fakeD1, fakeR2 } from '../test/fake-bindings.ts'

/* Typed Worker bindings from the resource declaration (`bindingsOf`). */

const app = bindingsOf(resources)

describe('bindingsOf', () => {
    it('names every declared binding', () => {
        expect(app.names).toEqual(['DB', 'FILES', 'SIGN_IN_LIMIT'])
    })

    it('lazy: checks a binding only when it is read, and names a missing or wrong one', () => {
        const DB = fakeD1()
        // No R2 and a D1 where the rate limit should be: still fine until read.
        const env = app.lazy({ DB, SIGN_IN_LIMIT: fakeD1() })
        expect(env.DB).toBe(DB)
        expect(() => env.FILES).toThrow(
            'Worker env missing the R2 binding `FILES`'
        )
        expect(() => env.SIGN_IN_LIMIT).toThrow(
            'Worker env missing the rate limit binding `SIGN_IN_LIMIT`'
        )
        expect(() => app.lazy(undefined).DB).toThrow('no bindings')
    })

    it('parse: checks the whole env at once', () => {
        expect(() => app.parse({ DB: fakeD1(), FILES: fakeR2() })).toThrow(
            '`SIGN_IN_LIMIT`'
        )
    })

    it('a send email binding is the one that may be absent, but not wrong', () => {
        const mailing = bindingsOf({
            name: 'fixture-app',
            compatibility: { date: '2026-11-01', flags: [] },
            email: { EMAIL: { from: 'hello@example.com' } },
        })
        expect(mailing.names).toEqual(['EMAIL'])
        expect(mailing.lazy({}).EMAIL).toBeUndefined()
        expect(() => mailing.parse({})).not.toThrow()
        expect(() => mailing.lazy({ EMAIL: {} }).EMAIL).toThrow(
            'Worker env missing the send email binding `EMAIL`'
        )
    })
})
