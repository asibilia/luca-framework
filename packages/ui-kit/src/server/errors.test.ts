import { describe, expect, it } from 'bun:test'
import { Effect, Layer } from 'effect'

import { RateLimited, Unauthorized, ValidationFailed } from './errors.ts'
import type { EmailNotSent } from './errors.ts'
import { runEffectResult, type PlainTaggedError } from './run-effect.ts'

import type {
    EmailNotSentError,
    RateLimitedError,
    UnauthorizedError,
    ValidationFailedError,
} from '../logic/kit-errors.ts'

/*
 * The kit's error classes (server) and their plain shapes (`logic`, for
 * browser code) stay in step: the wire form of each class is exactly its
 * plain shape, checked by type and by value.
 */

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false

const inStep: [
    Same<PlainTaggedError<ValidationFailed>, ValidationFailedError>,
    Same<PlainTaggedError<Unauthorized>, UnauthorizedError>,
    Same<PlainTaggedError<RateLimited>, RateLimitedError>,
] = [true, true, true]

const wire = async (
    error: ValidationFailed | Unauthorized | RateLimited | EmailNotSent
) => {
    const result = await runEffectResult({
        effect: Effect.fail(error),
        layer: Layer.empty,
    })
    if (result._tag !== 'Err') throw new Error('expected an Err')
    return result.error
}

describe('kit errors', () => {
    it('each class crosses the wire as exactly its plain shape', async () => {
        expect(inStep).toEqual([true, true, true])
        const validation: ValidationFailedError = {
            _tag: 'ValidationFailed',
            message: 'bad',
            field_errors: [{ field: 'display_name', message: 'short' }],
        }
        const unauthorized: UnauthorizedError = {
            _tag: 'Unauthorized',
            message: 'sign in',
        }
        const limited: RateLimitedError = {
            _tag: 'RateLimited',
            message: 'slow down',
            retry_after_sec: 60,
        }
        expect(
            await wire(
                new ValidationFailed({
                    message: 'bad',
                    field_errors: validation.field_errors,
                })
            )
        ).toEqual(validation)
        expect(await wire(new Unauthorized({ message: 'sign in' }))).toEqual(
            unauthorized
        )
        expect(
            await wire(
                new RateLimited({ message: 'slow down', retry_after_sec: 60 })
            )
        ).toEqual(limited)
    })

    it('EmailNotSent crosses the wire as exactly EmailNotSentError', async () => {
        const emailInStep: Same<
            PlainTaggedError<EmailNotSent>,
            EmailNotSentError
        > = true
        expect(emailInStep).toBe(true)
        // Imported here, so this file's other tests run before it exists.
        const { EmailNotSent: NotSent } = await import('./errors.ts')
        const notSent: EmailNotSentError = {
            _tag: 'EmailNotSent',
            message: 'email to "a@example.com" was not sent.',
        }
        expect(
            await wire(
                new NotSent({
                    message: 'email to "a@example.com" was not sent.',
                })
            )
        ).toEqual(notSent)
    })
})
