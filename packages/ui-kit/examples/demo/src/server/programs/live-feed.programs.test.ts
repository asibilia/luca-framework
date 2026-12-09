import { describe, expect, it } from 'bun:test'

import { getLiveFeedProgram } from './live-feed.programs.ts'

import {
    callProgram,
    fakeAppEnv,
    fakeDemoD1,
} from '../../../tests/support/fake-app-env.ts'

describe('live feed programs', () => {
    it('the first paint is derived from the clock: no D1 write', async () => {
        const db = fakeDemoD1()
        const { result } = await callProgram(getLiveFeedProgram(undefined), {
            env: fakeAppEnv({ DB: db }),
        })
        expect(result._tag).toBe('Ok')
        if (result._tag === 'Ok') expect(result.value.tick).toBeGreaterThan(0)
        expect(db.writes()).toBe(0)
    })

    it('decodes its input: a negative or string tick is ValidationFailed', async () => {
        for (const raw of [-1, '7']) {
            const { result } = await callProgram(getLiveFeedProgram(raw))
            expect(result).toMatchObject({
                _tag: 'Err',
                error: { _tag: 'ValidationFailed' },
            })
        }
    })
})
