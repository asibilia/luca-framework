import type { Decision, FixHint, VerdictProbabilities } from './triage-schemas'

/**
 * How `luca ci-triage` (#814) turns Clef's three-way probabilities into its
 * two-step answer. Step 1, rerun or fix: `fix` is `fix_code` + `fix_setup`,
 * and the larger side decides when it is at or above the cutoff. Step 2,
 * only for `fix`: code or setup, as a hint. All pure.
 */

/**
 * The default cutoff: round 2's lowest top probability on a case Clef got
 * right. On round 3's holdout, rerun vs fix at 0.74 had no confident wrong.
 */
export const DEFAULT_CUTOFF = 0.74

/** What Clef's probabilities decide at a cutoff. */
export type TwoStepDecision = {
    decision: Decision
    /** The larger of `p_rerun` and `p_fix`. */
    confidence: number
    p_rerun: number
    p_fix: number
    /** Code or setup, for `fix` only; `null` otherwise. */
    hint: FixHint | null
    probabilities: VerdictProbabilities
}

/** A probability, or 0 when it is missing or not a number in [0, 1]. */
const probability = (value: unknown): number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0
        ? Math.min(value, 1)
        : 0

/**
 * Rounds away float noise (0.5 + 0.24 is 0.74, not 0.7399…), so a sum
 * exactly at the cutoff counts as at it, and equal sides tie.
 */
const tidy = (value: number): number => Math.round(value * 1e9) / 1e9

/**
 * Clef's probability of each of the three choices, from its raw answer:
 * `probabilities` when it gave them, else `{ [choice]: confidence }`; a
 * missing one is 0, and unknown keys are dropped.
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
    probabilities: Partial<Record<string, number>> | null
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
 * Step 2's hint for a `fix`: `code` or `setup`, whichever has the larger
 * share of `p_fix`, with that share (a tie is `code`: a file in the repo
 * must change). `null` when both are 0.
 *
 * @example
 * fixHint({ fix_code: 0.66, fix_setup: 0.22 }) // { kind: 'code', p: 0.75 }
 */
export const fixHint = ({
    fix_code,
    fix_setup,
}: {
    fix_code: number
    fix_setup: number
}): FixHint | null => {
    const total = fix_code + fix_setup
    if (total <= 0) return null
    const code = tidy(fix_code / total)
    const setup = tidy(fix_setup / total)
    return setup > code
        ? { kind: 'setup', p: setup }
        : { kind: 'code', p: code }
}

/**
 * The two-step answer Clef's probabilities give at `cutoff`. Step 1:
 * `p_fix` is `fix_code` + `fix_setup` (a missing one is 0); the larger of
 * `p_rerun` and `p_fix` decides when it is at or above `cutoff`; a tie, or
 * nothing at or above the cutoff, is `not_sure`. Step 2: for `fix` only,
 * the code-or-setup hint (`fixHint`).
 *
 * @example
 * decideTwoStep({ probabilities: { rerun: 0.03, fix_code: 0.08, fix_setup: 0.89 }, cutoff: 0.74 })
 * // { decision: 'fix', confidence: 0.97, p_rerun: 0.03, p_fix: 0.97, hint: { kind: 'setup', p: 0.917525773 }, … }
 * decideTwoStep({ probabilities: { rerun: 0.48, fix_code: 0.3, fix_setup: 0.22 }, cutoff: 0.74 }).decision
 * // 'not_sure'
 */
export const decideTwoStep = ({
    probabilities,
    cutoff,
}: {
    probabilities: Partial<Record<string, number>> | null
    cutoff: number
}): TwoStepDecision => {
    const clean = clefProbabilities({ probabilities })
    const p_rerun = clean.rerun
    const p_fix = Math.min(tidy(clean.fix_code + clean.fix_setup), 1)
    const confidence = Math.max(p_rerun, p_fix)
    const decision: Decision =
        p_rerun === p_fix || confidence <= 0 || confidence < cutoff
            ? 'not_sure'
            : p_rerun > p_fix
              ? 'rerun'
              : 'fix'
    return {
        decision,
        confidence,
        p_rerun,
        p_fix,
        hint: decision === 'fix' ? fixHint(clean) : null,
        probabilities: clean,
    }
}
