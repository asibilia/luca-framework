import { describe, expect, it } from 'bun:test'

import {
    fieldErrorOf,
    flashViewFor,
    formFieldsOf,
    formMessageOf,
    formStatusOf,
    type FormFlash,
} from './index.ts'

describe('kit form state (pure)', () => {
    it('maps mutation results to FormStatus: Ok, ValidationFailed with field errors, other errors', () => {
        expect(formStatusOf({ _tag: 'Ok', value: 1 })).toEqual({
            _tag: 'Succeeded',
        })
        const rejected = formStatusOf({
            _tag: 'Err',
            error: {
                _tag: 'ValidationFailed',
                message: 'bad',
                field_errors: [
                    { field: 'displayName', message: 'Too short.' },
                    { field: '', message: 'Whole form.' },
                ],
            },
        })
        expect(fieldErrorOf({ status: rejected, field: 'displayName' })).toBe(
            'Too short.'
        )
        expect(
            fieldErrorOf({ status: rejected, field: 'other' })
        ).toBeUndefined()
        expect(formMessageOf(rejected)).toBe('Whole form.')
        expect(
            formMessageOf(
                formStatusOf({
                    _tag: 'Err',
                    error: { _tag: 'Unauthorized', message: 'Sign in.' },
                })
            )
        ).toBe('Sign in.')
    })

    it('shows a no-JS flash only on the form it belongs to', () => {
        const flash: FormFlash = {
            action: '/_server/abc',
            values: { displayName: 'x' },
            outcome: {
                _tag: 'Returned',
                result: {
                    _tag: 'Err',
                    error: {
                        _tag: 'ValidationFailed',
                        message: 'bad',
                        field_errors: [
                            { field: 'displayName', message: 'Short.' },
                        ],
                    },
                },
            },
        }
        const mine = flashViewFor({ flash, formUrl: '/_server/abc' })
        expect(mine.values).toEqual({ displayName: 'x' })
        expect(
            fieldErrorOf({ status: mine.status, field: 'displayName' })
        ).toBe('Short.')
        expect(
            flashViewFor({ flash, formUrl: '/_server/other' }).status._tag
        ).toBe('Idle')
        expect(
            flashViewFor({ flash: undefined, formUrl: '/_server/abc' }).status
                ._tag
        ).toBe('Idle')
        expect(
            flashViewFor({
                flash: { ...flash, outcome: { _tag: 'Thrown' } },
                formUrl: '/_server/abc',
            }).status._tag
        ).toBe('Failed')
        expect(
            flashViewFor({
                flash: { ...flash, outcome: { _tag: 'Truncated' } },
                formUrl: '/_server/abc',
            }).status._tag
        ).toBe('Idle')
        // A no-JS success that came back to the page: Succeeded (what `<Form success>`
        // shows, e.g. the account page's "Display name saved"), typed values dropped.
        const saved = flashViewFor({
            flash: {
                ...flash,
                outcome: {
                    _tag: 'Returned',
                    result: { _tag: 'Ok', value: { displayName: 'x' } },
                },
            },
            formUrl: '/_server/abc',
        })
        expect(saved).toEqual({ status: { _tag: 'Succeeded' }, values: {} })
    })

    it('reads FormData as plain string fields', () => {
        const data = new FormData()
        data.append('displayName', 'Ann')
        data.append('displayName', 'ignored')
        data.append('file', new Blob(['x']))
        expect(formFieldsOf(data)).toEqual({ displayName: 'Ann' })
    })
})
