import { describe, expect, it } from 'bun:test'

import { callProgram } from '../../../tests/support/fake-app-env.ts'
import {
    lazySignedInCall,
    readPoliciesOf,
} from '../../../tests/support/read-policies.ts'
import { getLiveFeedProgram } from '../programs/live-feed.programs.ts'

describe('live feed read: cache policy', () => {
    it('the first paint is shared at the edge and never reads the session', async () => {
        expect(readPoliciesOf('live-feed.server.ts')).toEqual({
            loadLiveFeed: 'Shared',
        })
        const { options, lookups } = await lazySignedInCall()
        const { result, record } = await callProgram(
            getLiveFeedProgram(undefined),
            options
        )
        expect(result._tag).toBe('Ok')
        expect(record.sessionRead).toBe(false)
        expect(lookups()).toBe(0)
    })
})
