import { describe, expect, it } from 'bun:test'

import { readPoliciesOf } from '../../../tests/support/read-policies.ts'

describe('account reads: cache policies', () => {
    it('the viewer and the account read the session: private, never shared', () => {
        expect(readPoliciesOf('account.server.ts')).toEqual({
            loadViewer: 'Private',
            loadAccount: 'Private',
        })
    })
})
