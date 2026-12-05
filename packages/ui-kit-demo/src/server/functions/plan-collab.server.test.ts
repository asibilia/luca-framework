import { describe, expect, it } from 'bun:test'

import { readPoliciesOf } from '../../../tests/support/read-policies.ts'

describe('plan collaboration reads: cache policies', () => {
    it('the notes and the members change under collaboration: private, never shared', () => {
        expect(readPoliciesOf('plan-collab.server.ts')).toEqual({
            loadPlanNotes: 'Private',
            loadPlanMembers: 'Private',
        })
    })
})
