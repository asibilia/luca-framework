import { describe, expect, it } from 'bun:test'

import { initPlanMembers, updatePlanMembers } from './plan-members.model.ts'

describe('plan-members.model', () => {
    it('one invite in flight; the input carries the plan id', () => {
        let [m, cmds] = updatePlanMembers(initPlanMembers('voltar-main'), {
            _tag: 'InviteSubmitted',
            fields: { display_name: 'Bob', plan_id: 'ignored' },
        })
        expect(cmds).toEqual([
            {
                _tag: 'SubmitInvite',
                input: { plan_id: 'voltar-main', display_name: 'Bob' },
            },
        ])
        ;[m, cmds] = updatePlanMembers(m, {
            _tag: 'InviteSubmitted',
            fields: { display_name: 'Bob' },
        })
        expect(cmds).toEqual([])
        ;[m] = updatePlanMembers(m, {
            _tag: 'InviteFinished',
            result: {
                _tag: 'Ok',
                value: { plan_id: 'voltar-main', members: [] },
            },
        })
        expect(m.invite._tag).toBe('Succeeded')
    })
})
