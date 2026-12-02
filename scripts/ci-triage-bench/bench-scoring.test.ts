import { describe, expect, test } from 'bun:test'

import {
    cutoffSweep,
    decideThreeWay,
    hintRight,
    scoreAnswer,
} from './bench-scoring'

/** How the CI triage bench (#814) scores the two-step answer, the three-way verdict, and the hint. */

describe('decideThreeWay', () => {
    test("Clef's top verdict at or above the cutoff decides; below, or tied, is not_sure", () => {
        expect(
            decideThreeWay({
                probabilities: { rerun: 0.1, fix_code: 0.74, fix_setup: 0.16 },
                cutoff: 0.74,
            })
        ).toEqual({
            verdict: 'fix_code',
            confidence: 0.74,
            top2: [
                { verdict: 'fix_code', p: 0.74 },
                { verdict: 'fix_setup', p: 0.16 },
            ],
        })
        expect(
            decideThreeWay({
                probabilities: { rerun: 0.48, fix_code: 0.41, fix_setup: 0.11 },
                cutoff: 0.74,
            }).verdict
        ).toBe('not_sure')
        expect(
            decideThreeWay({
                probabilities: { rerun: 0.5, fix_code: 0.5 },
                cutoff: 0.5,
            }).verdict
        ).toBe('not_sure')
    })
})

describe('bench scoring', () => {
    test('a decision is scored against the truth merged to rerun / fix; a three-way verdict against the truth', () => {
        expect(scoreAnswer({ answer: 'fix', truth: 'fix_setup' })).toBe('right')
        expect(scoreAnswer({ answer: 'rerun', truth: 'fix_code' })).toBe(
            'confident_wrong'
        )
        expect(scoreAnswer({ answer: 'fix_code', truth: 'fix_setup' })).toBe(
            'confident_wrong'
        )
        expect(scoreAnswer({ answer: 'not_sure', truth: 'rerun' })).toBe(
            'not_sure'
        )
    })

    test('a hint is right when its kind matches a fix truth, and unscored otherwise', () => {
        expect(
            hintRight({ hint: { kind: 'code', p: 0.9 }, truth: 'fix_code' })
        ).toBe(true)
        expect(
            hintRight({ hint: { kind: 'setup', p: 0.7 }, truth: 'fix_code' })
        ).toBe(false)
        expect(
            hintRight({ hint: { kind: 'code', p: 0.9 }, truth: 'rerun' })
        ).toBeNull()
        expect(hintRight({ hint: null, truth: 'fix_setup' })).toBeNull()
    })

    test('the sweep re-scores recorded probabilities at each cutoff, two-step or three-way', () => {
        const runs = [
            {
                probabilities: { rerun: 0.95, fix_code: 0.05, fix_setup: 0 },
                truth: 'rerun' as const,
            },
            {
                probabilities: { rerun: 0.1, fix_code: 0.45, fix_setup: 0.45 },
                truth: 'fix_setup' as const,
            },
        ]
        expect(
            cutoffSweep({ runs, rule: 'two_step', cutoffs: [0.74] })
        ).toEqual([
            {
                cutoff: 0.74,
                runs: 2,
                answered: 2,
                right: 2,
                confident_wrong: 0,
                not_sure: 0,
            },
        ])
        expect(
            cutoffSweep({ runs, rule: 'three_way', cutoffs: [0.74] })
        ).toEqual([
            {
                cutoff: 0.74,
                runs: 2,
                answered: 1,
                right: 1,
                confident_wrong: 0,
                not_sure: 1,
            },
        ])
    })
})
