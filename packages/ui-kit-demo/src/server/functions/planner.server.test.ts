import { describe, expect, it } from 'bun:test'

import { callProgram, fakeAppEnv } from '../../../tests/support/fake-app-env.ts'
import {
    lazySignedInCall,
    readPoliciesOf,
} from '../../../tests/support/read-policies.ts'
import {
    getCharacterProgram,
    getPlanProgram,
    saveDraftProgram,
} from '../programs/planner.programs.ts'
import { getSimStatsProgram } from '../programs/telemetry.programs.ts'

describe('planner reads: cache policies', () => {
    it('the character and sim stats are shared at the edge; the user-edited plan is private', () => {
        expect(readPoliciesOf('planner.server.ts')).toEqual({
            loadCharacter: 'Shared',
            loadPlan: 'Private',
            loadSimStats: 'Shared',
        })
    })

    it('the shared reads never read the session (a lazy session stays unresolved)', async () => {
        const { options, lookups } = await lazySignedInCall()
        for (const read of [
            () => callProgram(getCharacterProgram('voltar-main'), options),
            () =>
                callProgram(
                    getSimStatsProgram({ simulate_overload: false }),
                    options
                ),
        ]) {
            const { result, record } = await read()
            expect(result._tag).toBe('Ok')
            expect(record.sessionRead).toBe(false)
        }
        expect(lookups()).toBe(0)
    })

    it('saveDraft purges nothing (loadPlan is private, never edge-cached)', async () => {
        const env = fakeAppEnv()
        const purged: string[][] = []
        const ctx = {
            cache: {
                purge: async (options: { tags?: string[] }) => {
                    purged.push(options.tags ?? [])
                    return { success: true, errors: [] }
                },
            },
        }
        const plan = await callProgram(getPlanProgram('voltar-main'), {
            env,
            ctx,
        })
        if (plan.result._tag !== 'Ok') throw new Error('plan')
        const saved = await callProgram(
            saveDraftProgram({
                plan_id: 'voltar-main',
                version: plan.result.value.version,
                slots: plan.result.value.slots,
            }),
            { env, ctx }
        )
        expect(saved.result._tag).toBe('Ok')
        expect(purged).toEqual([])
    })
})
