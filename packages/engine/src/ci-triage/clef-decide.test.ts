import { describe, expect, test } from 'bun:test'

import { cutoffSweep, decideVerdict, scoreVerdict } from './clef-decide'

/** How `system_one_v3` (#814) decides from Clef's probabilities, and how it scores. */

describe('decideVerdict', () => {
    test("Clef's top verdict at or above the cutoff decides; below it is not_sure with the top two", () => {
        const probabilities = { rerun: 0.1, fix_code: 0.74, fix_setup: 0.16 }
        expect(decideVerdict({ probabilities, cutoff: 0.74 })).toEqual({
            verdict: 'fix_code',
            confidence: 0.74,
            probabilities,
            top2: [
                { verdict: 'fix_code', p: 0.74 },
                { verdict: 'fix_setup', p: 0.16 },
            ],
        })
        const unsure = decideVerdict({
            probabilities: { rerun: 0.48, fix_code: 0.41, fix_setup: 0.11 },
            cutoff: 0.74,
        })
        expect(unsure.verdict).toBe('not_sure')
        expect(unsure.top2).toEqual([
            { verdict: 'rerun', p: 0.48 },
            { verdict: 'fix_code', p: 0.41 },
        ])
    })

    test('a tie at the top is not_sure, even at or above the cutoff', () => {
        expect(
            decideVerdict({
                probabilities: { rerun: 0.5, fix_code: 0.5, fix_setup: 0 },
                cutoff: 0.5,
            }).verdict
        ).toBe('not_sure')
    })

    test('a missing probability counts as 0, and no probabilities is not_sure', () => {
        const decision = decideVerdict({
            probabilities: { fix_setup: 0.9, rerun: 0.1 },
            cutoff: 0.74,
        })
        expect(decision.verdict).toBe('fix_setup')
        expect(decision.probabilities.fix_code).toBe(0)
        expect(
            decideVerdict({ probabilities: null, cutoff: 0.1 }).verdict
        ).toBe('not_sure')
    })
})

describe('v3 scoring and the cutoff sweep', () => {
    test('a decided verdict is right or confident_wrong; not_sure is its own score', () => {
        expect(scoreVerdict({ verdict: 'rerun', truth: 'rerun' })).toBe('right')
        expect(scoreVerdict({ verdict: 'fix_code', truth: 'rerun' })).toBe(
            'confident_wrong'
        )
        expect(scoreVerdict({ verdict: 'not_sure', truth: 'rerun' })).toBe(
            'not_sure'
        )
    })

    test('the sweep re-scores recorded probabilities at each cutoff', () => {
        const runs = [
            {
                probabilities: { rerun: 0.95, fix_code: 0.05, fix_setup: 0 },
                truth: 'rerun' as const,
            },
            {
                probabilities: { rerun: 0.1, fix_code: 0.65, fix_setup: 0.25 },
                truth: 'rerun' as const,
            },
            {
                probabilities: { rerun: 0.2, fix_code: 0.05, fix_setup: 0.75 },
                truth: 'fix_setup' as const,
            },
        ]
        expect(cutoffSweep({ runs, cutoffs: [0.6, 0.74, 0.9] })).toEqual([
            {
                cutoff: 0.6,
                runs: 3,
                answered: 3,
                right: 2,
                confident_wrong: 1,
                not_sure: 0,
            },
            {
                cutoff: 0.74,
                runs: 3,
                answered: 2,
                right: 2,
                confident_wrong: 0,
                not_sure: 1,
            },
            {
                cutoff: 0.9,
                runs: 3,
                answered: 1,
                right: 1,
                confident_wrong: 0,
                not_sure: 2,
            },
        ])
    })
})
