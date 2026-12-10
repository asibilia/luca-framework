import { describe, expect, it } from 'bun:test'

import {
    linkDeviceProgram,
    normaliseDeviceCode,
} from './account-device.programs.ts'

import { callProgram } from '../../../tests/support/fake-app-env.ts'

describe('link a device by its code', () => {
    it('normalises the typed code: no dashes or spaces, upper case', () => {
        expect(normaliseDeviceCode('demo-20 26')).toBe('DEMO2026')
    })

    it('the demo code links the demo device, however it was typed', async () => {
        const linked = await callProgram(
            linkDeviceProgram({ code: 'demo-2026' })
        )
        expect(linked.result).toEqual({
            _tag: 'Ok',
            value: { device: 'Demo BLOCK' },
        })
    })

    it('a wrong or short code is a field error on code', async () => {
        for (const code of ['ABCD-EFGH', 'AB12']) {
            const failed = await callProgram(linkDeviceProgram({ code }))
            expect(failed.result).toMatchObject({
                _tag: 'Err',
                error: {
                    _tag: 'ValidationFailed',
                    field_errors: [{ field: 'code' }],
                },
            })
        }
    })
})
