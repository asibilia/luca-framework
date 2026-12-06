import { describe, expect, it } from 'bun:test'
import { Effect, Schema } from 'effect'

import { decodeInput, formInput, IdInput, NoInput } from './inputs.ts'

/* Decoding a server function's raw argument (a scripted call's object, or a no-JS form body). */

const SignInInput = Schema.Struct({
    display_name: Schema.String.check(Schema.isBetweenLength(2, 32)),
})

const decode = <S extends Schema.Decoder<unknown>>(schema: S, raw: unknown) =>
    Effect.runPromise(
        Effect.result(decodeInput({ schema, what: 'sign-in' })(raw))
    )

describe('server function inputs', () => {
    it('form posts decode like objects: reserved _ fields and files dropped, repeated names become arrays', async () => {
        const form = new FormData()
        form.set('display_name', 'Jaina')
        form.set('_return', '/sign-in')
        form.set('_next', '/account')
        form.set('file', new Blob(['x']), 'x.txt')
        expect(formInput(form)).toEqual({ display_name: 'Jaina' })
        expect(formInput(new URLSearchParams('tag=a&tag=b&_return=/'))).toEqual(
            { tag: ['a', 'b'] }
        )
        const decoded = await decode(SignInInput, form)
        expect(decoded).toMatchObject({
            _tag: 'Success',
            success: { display_name: 'Jaina' },
        })
    })

    it('a bad input fails with ValidationFailed, each problem by field', async () => {
        const decoded = await decode(
            SignInInput,
            new URLSearchParams({ display_name: '!' })
        )
        if (decoded._tag !== 'Failure') throw new Error('expected a failure')
        expect(decoded.failure._tag).toBe('ValidationFailed')
        expect(decoded.failure.message).toStartWith('Invalid sign-in: ')
        expect(decoded.failure.field_errors).toHaveLength(1)
        expect(decoded.failure.field_errors[0]?.field).toBe('display_name')
    })

    it('NoInput takes undefined or a form with only reserved fields; IdInput is 1 to 64 characters', async () => {
        expect((await decode(NoInput, undefined))._tag).toBe('Success')
        expect(
            (await decode(NoInput, new URLSearchParams('_return=/')))._tag
        ).toBe('Success')
        expect((await decode(IdInput, 'plan-1'))._tag).toBe('Success')
        expect((await decode(IdInput, ''))._tag).toBe('Failure')
        expect((await decode(IdInput, 'x'.repeat(65)))._tag).toBe('Failure')
    })
})
