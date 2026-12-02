import { describe, expect, test } from 'bun:test'

import { decideTwoStep } from './two-step-decide'

/** How `luca ci-triage` (#814) turns Clef's three-way probabilities into its two-step answer. */

describe('decideTwoStep', () => {
    test('fix merges fix_code and fix_setup; exactly at the cutoff decides, just below is not_sure', () => {
        expect(
            decideTwoStep({
                probabilities: { rerun: 0.26, fix_code: 0.5, fix_setup: 0.24 },
                cutoff: 0.74,
            })
        ).toEqual({
            decision: 'fix',
            confidence: 0.74,
            p_rerun: 0.26,
            p_fix: 0.74,
            hint: { kind: 'code', p: 0.675675676 },
            probabilities: { rerun: 0.26, fix_code: 0.5, fix_setup: 0.24 },
        })
        const rerun = decideTwoStep({
            probabilities: { rerun: 0.74, fix_code: 0.13, fix_setup: 0.13 },
            cutoff: 0.74,
        })
        expect(rerun.decision).toBe('rerun')
        expect(rerun.hint).toBeNull()
        const below = decideTwoStep({
            probabilities: { rerun: 0.27, fix_code: 0.5, fix_setup: 0.23 },
            cutoff: 0.74,
        })
        expect(below.decision).toBe('not_sure')
        expect(below.p_fix).toBe(0.73)
        expect(below.hint).toBeNull()
    })

    test('a tie between rerun and fix is not_sure, even above the cutoff; no probabilities is not_sure', () => {
        expect(
            decideTwoStep({
                probabilities: { rerun: 0.5, fix_code: 0.3, fix_setup: 0.2 },
                cutoff: 0.5,
            }).decision
        ).toBe('not_sure')
        expect(
            decideTwoStep({ probabilities: null, cutoff: 0.1 }).decision
        ).toBe('not_sure')
    })

    test('a missing probability is 0, and the hint is the larger fix share', () => {
        const setup = decideTwoStep({
            probabilities: { rerun: 0.05, fix_setup: 0.95 },
            cutoff: 0.74,
        })
        expect(setup.probabilities.fix_code).toBe(0)
        expect(setup.decision).toBe('fix')
        expect(setup.hint).toEqual({ kind: 'setup', p: 1 })
        expect(
            decideTwoStep({
                probabilities: { rerun: 0.1, fix_code: 0.2, fix_setup: 0.7 },
                cutoff: 0.74,
            }).hint
        ).toEqual({ kind: 'setup', p: 0.777777778 })
        expect(
            decideTwoStep({
                probabilities: { rerun: 0.1, fix_code: 0.45, fix_setup: 0.45 },
                cutoff: 0.74,
            }).hint
        ).toEqual({ kind: 'code', p: 0.5 })
    })
})
