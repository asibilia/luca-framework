import { describe, expect, test } from 'bun:test'

import type { Outcome, TriageLogEntry } from './triage-log'
import { outcomeLine, triageLine } from './triage-log-test-helpers'
import { leanOf, triageReport } from './triage-report'

/** `luca ci-triage report`'s numbers (#814). */

/** One run: a triage leaning `p_rerun` vs `1 - p_rerun`, and its outcome. */
const run = ({
    run_id,
    p_rerun,
    outcome,
}: {
    run_id: number
    p_rerun: number
    outcome: Outcome | null
}): TriageLogEntry[] => [
    triageLine({
        run_id,
        p_rerun,
        p_fix: Math.round((1 - p_rerun) * 100) / 100,
        confidence: Math.max(p_rerun, 1 - p_rerun),
    }),
    ...(outcome === null ? [] : [outcomeLine({ run_id, outcome })]),
]

describe('leanOf', () => {
    test('the larger side, a tie or a missing number has none', () => {
        expect(leanOf({ p_rerun: 0.3, p_fix: 0.7 })).toEqual({
            side: 'fix',
            confidence: 0.7,
        })
        expect(leanOf({ p_rerun: 0.8, p_fix: 0.2 })).toEqual({
            side: 'rerun',
            confidence: 0.8,
        })
        expect(leanOf({ p_rerun: 0.5, p_fix: 0.5 })).toBeNull()
        expect(leanOf({ p_rerun: null, p_fix: null })).toBeNull()
    })
})

describe('triageReport', () => {
    test('an empty log has zero everywhere and no suggestion', () => {
        const report = triageReport({ entries: [], skipped: 3, cutoff: 0.74 })
        expect(report.totals).toEqual({
            triages: 0,
            failed_triages: 0,
            runs: 0,
            with_outcome: 0,
            pending: 0,
            unknown: 0,
            scored: 0,
            skipped_lines: 3,
        })
        expect(report.bands.map((band) => band.n)).toEqual([0, 0, 0, 0, 0])
        expect(report.bands[0]?.pct_right).toBeNull()
        expect(report.suggested).toEqual({
            cutoff: null,
            confident: 0,
            no_wrong_leans: true,
            reliable: false,
        })
    })

    test('totals, bands (lean even for not sure), at the cutoff, and the suggested cutoff', () => {
        const entries = [
            // Right: rerun lean 0.9 and a rerun that passed.
            ...run({ run_id: 1, p_rerun: 0.9, outcome: 'rerun-passed' }),
            // Right: fix lean 1.0 (top band) and a new commit went green.
            ...run({ run_id: 2, p_rerun: 0, outcome: 'fixed' }),
            // Wrong: rerun lean 0.8, but the rerun failed again.
            ...run({ run_id: 3, p_rerun: 0.8, outcome: 'rerun-failed' }),
            // Wrong at 0.55 (a "not sure" in the low band).
            ...run({ run_id: 4, p_rerun: 0.45, outcome: 'rerun-passed' }),
            // Right at 0.75.
            ...run({ run_id: 5, p_rerun: 0.25, outcome: 'rerun-failed' }),
            // Unknown: not scored. Pending: no outcome.
            ...run({ run_id: 6, p_rerun: 0.7, outcome: 'unknown' }),
            ...run({ run_id: 7, p_rerun: 0.7, outcome: null }),
            // A failed triage.
            triageLine({ run_id: 8, decision: null, error: 'x' }),
        ]

        const report = triageReport({ entries, skipped: 1, cutoff: 0.74 })

        expect(report.totals).toEqual({
            triages: 8,
            failed_triages: 1,
            runs: 7,
            with_outcome: 6,
            pending: 1,
            unknown: 1,
            scored: 5,
            skipped_lines: 1,
        })
        expect(
            report.bands.map(({ band, n, right, wrong, pct_right }) => [
                band,
                n,
                right,
                wrong,
                pct_right,
            ])
        ).toEqual([
            ['0.50–0.60', 1, 0, 1, 0],
            ['0.60–0.70', 0, 0, 0, null],
            ['0.70–0.80', 1, 1, 0, 100],
            ['0.80–0.90', 1, 0, 1, 0],
            ['0.90–1.00', 2, 2, 0, 100],
        ])
        expect(report.at_cutoff).toEqual({
            cutoff: 0.74,
            confident: 4,
            confident_wrong: 1,
        })
        expect(report.suggested).toEqual({
            cutoff: 0.81,
            confident: 2,
            no_wrong_leans: false,
            reliable: false,
        })
    })

    test('the suggestion is strictly above the highest wrong confidence', () => {
        const entries = [
            ...run({ run_id: 1, p_rerun: 0.8, outcome: 'fixed' }),
            ...run({ run_id: 2, p_rerun: 0.803, outcome: 'rerun-passed' }),
        ]
        expect(
            triageReport({ entries, skipped: 0, cutoff: 0.74 }).suggested.cutoff
        ).toBe(0.81)
    })

    test('no wrong lean: the lowest confidence seen, deciding everything', () => {
        const entries = Array.from({ length: 10 }, (_, i) =>
            run({
                run_id: i + 1,
                p_rerun: i % 2 === 0 ? 0.9 : 0.336,
                outcome: i % 2 === 0 ? 'rerun-passed' : 'fixed',
            })
        ).flat()
        expect(
            triageReport({ entries, skipped: 0, cutoff: 0.74 }).suggested
        ).toEqual({
            cutoff: 0.66,
            confident: 10,
            no_wrong_leans: true,
            reliable: true,
        })
    })

    test('a wrong lean at 1.0 leaves no cutoff', () => {
        const entries = run({ run_id: 1, p_rerun: 1, outcome: 'fixed' })
        expect(
            triageReport({ entries, skipped: 0, cutoff: 0.74 }).suggested
        ).toMatchObject({ cutoff: null, confident: 0 })
    })

    test('a manual outcome beats a later auto one in the score', () => {
        const entries = [
            ...run({ run_id: 1, p_rerun: 0.9, outcome: null }),
            outcomeLine({
                run_id: 1,
                outcome: 'rerun-passed',
                source: 'manual',
            }),
            outcomeLine({ run_id: 1, outcome: 'fixed', source: 'auto' }),
        ]
        expect(
            triageReport({ entries, skipped: 0, cutoff: 0.74 }).at_cutoff
        ).toEqual({ cutoff: 0.74, confident: 1, confident_wrong: 0 })
    })
})
