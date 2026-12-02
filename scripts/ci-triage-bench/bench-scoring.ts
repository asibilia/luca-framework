import { VerdictSchema } from '../../packages/engine/src/ci-triage/triage-schemas'
import type {
    Decision,
    FixHint,
    Verdict,
} from '../../packages/engine/src/ci-triage/triage-schemas'
import {
    clefProbabilities,
    decideTwoStep,
} from '../../packages/engine/src/ci-triage/two-step-decide'

/**
 * How the CI triage bench (#814) scores `system_one_v3*`: the two-step
 * decision (rerun / fix) that `luca ci-triage` ships, and, from the same
 * recorded probabilities, round 3's three-way verdict and the hint. Native
 * helpers, not lodash: the repo root does not depend on it. All pure.
 */

/** The cutoffs the bench re-scores recorded runs at. */
export const SWEEP_CUTOFFS = [0.5, 0.6, 0.7, 0.74, 0.8, 0.9]

/** How one answer scores against the truth. */
export type Score = 'right' | 'confident_wrong' | 'not_sure'

/** A three-way verdict and Clef's probability of it. */
export type RankedVerdict = { verdict: Verdict; p: number }

/** Round 3's three-way verdict at a cutoff, and Clef's top two. */
export type ThreeWayDecision = {
    verdict: Verdict | 'not_sure'
    confidence: number
    top2: RankedVerdict[]
}

/**
 * Round 3's three-way verdict: the likeliest of the three when it is at or
 * above `cutoff` and nothing ties it; else `not_sure`. A missing
 * probability is 0; ties rank in `VerdictSchema` order.
 *
 * @example
 * decideThreeWay({ probabilities: { rerun: 0.1, fix_code: 0.85, fix_setup: 0.05 }, cutoff: 0.74 }).verdict // 'fix_code'
 */
export const decideThreeWay = ({
    probabilities,
    cutoff,
}: {
    probabilities: Partial<Record<string, number>> | null
    cutoff: number
}): ThreeWayDecision => {
    const clean = clefProbabilities({ probabilities })
    const ranked = VerdictSchema.options
        .map((verdict) => ({ verdict, p: clean[verdict] }))
        .toSorted((a, b) => b.p - a.p)
    const [top, second] = ranked
    const confidence = top?.p ?? 0
    const tied = second !== undefined && second.p === confidence
    return {
        verdict:
            top !== undefined && !tied && confidence > 0 && confidence >= cutoff
                ? top.verdict
                : 'not_sure',
        confidence,
        top2: ranked.slice(0, 2),
    }
}

/** The two-step decision a three-way truth calls for. */
export const truthDecision = (truth: Verdict): 'rerun' | 'fix' =>
    truth === 'rerun' ? 'rerun' : 'fix'

/**
 * A decided answer's score: `not_sure` when it did not answer; else
 * `right` or `confident_wrong`. A two-step `decision` is scored against the
 * truth merged to rerun / fix; a three-way verdict against the truth.
 *
 * @example
 * scoreAnswer({ answer: 'fix', truth: 'fix_setup' }) // 'right'
 * scoreAnswer({ answer: 'fix_code', truth: 'fix_setup' }) // 'confident_wrong'
 */
export const scoreAnswer = ({
    answer,
    truth,
}: {
    answer: Decision | Verdict
    truth: Verdict
}): Score => {
    if (answer === 'not_sure') return 'not_sure'
    const expected =
        answer === 'rerun' || answer === 'fix' ? truthDecision(truth) : truth
    return answer === expected ? 'right' : 'confident_wrong'
}

/**
 * Whether a fix's hint names the true kind of fix; `null` when there is no
 * hint or the truth is a rerun.
 *
 * @example
 * hintRight({ hint: { kind: 'setup', p: 0.7 }, truth: 'fix_code' }) // false
 */
export const hintRight = ({
    hint,
    truth,
}: {
    hint: FixHint | null
    truth: Verdict
}): boolean | null =>
    hint === null || truth === 'rerun'
        ? null
        : (hint.kind === 'code') === (truth === 'fix_code')

/** One cutoff's tally. */
export type CutoffTally = {
    cutoff: number
    runs: number
    answered: number
    right: number
    confident_wrong: number
    not_sure: number
}

/** A recorded run: Clef's probabilities and the case's truth. */
export type RecordedRun = {
    probabilities: Partial<Record<string, number>> | null
    truth: Verdict
}

/**
 * What a decide rule would have scored at each cutoff, from Clef's
 * recorded probabilities (no new calls): `two_step` (rerun / fix, what
 * ships) or `three_way` (round 3's verdict).
 *
 * @example
 * cutoffSweep({ runs, rule: 'two_step', cutoffs: [0.5, 0.74] })
 * // [{ cutoff: 0.5, answered: 3, right: 3, … }, { cutoff: 0.74, … }]
 */
export const cutoffSweep = ({
    runs,
    rule,
    cutoffs = SWEEP_CUTOFFS,
}: {
    runs: RecordedRun[]
    rule: 'two_step' | 'three_way'
    cutoffs?: number[]
}): CutoffTally[] =>
    cutoffs.map((cutoff) => {
        const scores = runs.map(({ probabilities, truth }) =>
            scoreAnswer({
                answer:
                    rule === 'two_step'
                        ? decideTwoStep({ probabilities, cutoff }).decision
                        : decideThreeWay({ probabilities, cutoff }).verdict,
                truth,
            })
        )
        const count = (score: Score) => scores.filter((s) => s === score).length
        return {
            cutoff,
            runs: runs.length,
            answered: runs.length - count('not_sure'),
            right: count('right'),
            confident_wrong: count('confident_wrong'),
            not_sure: count('not_sure'),
        }
    })
