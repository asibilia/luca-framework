import orderBy from 'lodash/orderBy'

import { VerdictSchema } from './triage-schemas'
import type {
    DecidedVerdict,
    Verdict,
    VerdictProbabilities,
} from './triage-schemas'

/**
 * How `system_one_v3` (#814) turns Clef's probabilities into a verdict,
 * and how the bench scores it. All pure.
 */

/** `system_one_v3`'s default cutoff: round 2's lowest top probability on a case Clef got right. */
export const DEFAULT_CUTOFF = 0.74

/** The cutoffs the bench re-scores recorded runs at. */
export const SWEEP_CUTOFFS = [0.5, 0.6, 0.7, 0.74, 0.8, 0.9]

/** A verdict and Clef's probability of it. */
export type RankedVerdict = { verdict: Verdict; p: number }

/** What Clef's probabilities decide at a cutoff. */
export type ClefDecision = {
    verdict: DecidedVerdict
    /** The top probability. */
    confidence: number
    probabilities: VerdictProbabilities
    /** The two likeliest verdicts, likeliest first. */
    top2: RankedVerdict[]
}

/** A probability, or 0 when it is missing or not a number in [0, 1]. */
const probability = (value: unknown): number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0
        ? Math.min(value, 1)
        : 0

/**
 * Clef's probability of each verdict, from its raw answer: `probabilities`
 * when it gave them, else `{ [choice]: confidence }`; a missing verdict is
 * 0, and unknown keys are dropped.
 *
 * @example
 * clefProbabilities({ probabilities: { rerun: 0.8, fix_code: 0.2 } })
 * // { rerun: 0.8, fix_code: 0.2, fix_setup: 0 }
 */
export const clefProbabilities = ({
    probabilities,
    choice = null,
    confidence = null,
}: {
    probabilities: Record<string, number> | null
    choice?: string | null
    confidence?: number | null
}): VerdictProbabilities => {
    const given =
        probabilities ??
        (choice !== null && confidence !== null ? { [choice]: confidence } : {})
    return {
        rerun: probability(given.rerun),
        fix_code: probability(given.fix_code),
        fix_setup: probability(given.fix_setup),
    }
}

/**
 * The verdict Clef's probabilities decide at `cutoff`: the likeliest one
 * when its probability is at or above the cutoff and no other verdict ties
 * it; otherwise `not_sure`. A missing probability counts as 0. Ties rank
 * in `VerdictSchema` order (rerun, fix_code, fix_setup).
 *
 * @example
 * decideVerdict({ probabilities: { rerun: 0.1, fix_code: 0.85, fix_setup: 0.05 }, cutoff: 0.74 }).verdict // 'fix_code'
 * decideVerdict({ probabilities: { rerun: 0.48, fix_code: 0.41, fix_setup: 0.11 }, cutoff: 0.74 }).verdict // 'not_sure'
 */
export const decideVerdict = ({
    probabilities,
    cutoff,
}: {
    probabilities: Partial<Record<string, number>> | null
    cutoff: number
}): ClefDecision => {
    const clean = {
        rerun: probability(probabilities?.rerun),
        fix_code: probability(probabilities?.fix_code),
        fix_setup: probability(probabilities?.fix_setup),
    }
    const ranked: RankedVerdict[] = orderBy(
        VerdictSchema.options.map((verdict) => ({
            verdict,
            p: clean[verdict],
        })),
        ['p'],
        ['desc']
    )
    const [top, second] = ranked
    const confidence = top?.p ?? 0
    const tied = second !== undefined && second.p === confidence
    return {
        verdict:
            top !== undefined && !tied && confidence > 0 && confidence >= cutoff
                ? top.verdict
                : 'not_sure',
        confidence,
        probabilities: clean,
        top2: ranked.slice(0, 2),
    }
}

/** How one answer scores against the truth. */
export type VerdictScore = 'right' | 'confident_wrong' | 'not_sure'

/**
 * A v3 answer's score: `not_sure` when it did not answer; else `right` or
 * `confident_wrong`.
 *
 * @example
 * scoreVerdict({ verdict: 'rerun', truth: 'fix_code' }) // 'confident_wrong'
 */
export const scoreVerdict = ({
    verdict,
    truth,
}: {
    verdict: DecidedVerdict
    truth: Verdict
}): VerdictScore =>
    verdict === 'not_sure'
        ? 'not_sure'
        : verdict === truth
          ? 'right'
          : 'confident_wrong'

/** One cutoff's tally. */
export type CutoffTally = {
    cutoff: number
    runs: number
    answered: number
    right: number
    confident_wrong: number
    not_sure: number
}

/**
 * What `system_one_v3` would have scored at each cutoff, from Clef's
 * recorded probabilities (no new calls).
 *
 * @example
 * cutoffSweep({ runs: [{ probabilities: { rerun: 0.6 }, truth: 'rerun' }], cutoffs: [0.5, 0.7] })
 * // [{ cutoff: 0.5, answered: 1, right: 1, … }, { cutoff: 0.7, answered: 0, not_sure: 1, … }]
 */
export const cutoffSweep = ({
    runs,
    cutoffs = SWEEP_CUTOFFS,
}: {
    runs: {
        probabilities: Partial<Record<string, number>> | null
        truth: Verdict
    }[]
    cutoffs?: number[]
}): CutoffTally[] =>
    cutoffs.map((cutoff) => {
        const scores = runs.map(({ probabilities, truth }) =>
            scoreVerdict({
                verdict: decideVerdict({ probabilities, cutoff }).verdict,
                truth,
            })
        )
        const count = (score: VerdictScore) =>
            scores.filter((s) => s === score).length
        return {
            cutoff,
            runs: runs.length,
            answered: runs.length - count('not_sure'),
            right: count('right'),
            confident_wrong: count('confident_wrong'),
            not_sure: count('not_sure'),
        }
    })
