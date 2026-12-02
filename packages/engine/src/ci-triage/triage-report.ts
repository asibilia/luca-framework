import { latestTriages, resolveOutcomes, runKey } from './triage-log'
import type { Outcome, TriageLogEntry } from './triage-log'

/**
 * `luca ci-triage report`'s numbers (#814): how Clef's lean did against
 * the known outcomes, per confidence band, at the cutoff, and the lowest
 * cutoff with no confident wrong call. All pure.
 */

/** Below this many scored runs, the suggested cutoff is not reliable. */
export const MIN_RELIABLE_SCORED = 10

/** The confidence bands, each from its lower edge up to (not including) the next; the top one includes 1.0. */
const BAND_EDGES = [0.5, 0.6, 0.7, 0.8, 0.9] as const

/** What Clef leaned to, or what the outcome says was right. */
export type Side = 'rerun' | 'fix'

/** One band's tally. `pct_right` is `null` when the band is empty. */
export type BandStats = {
    band: string
    from: number
    to: number
    n: number
    right: number
    wrong: number
    pct_right: number | null
}

/** Everything `luca ci-triage report` shows. */
export type TriageReport = {
    totals: {
        /** Triage lines in the log, failed ones too. */
        triages: number
        /** Triages that gave no answer. */
        failed_triages: number
        /** Runs triaged with an answer (the latest triage of each run counts). */
        runs: number
        /** Of `runs`, those with an outcome (`unknown` too). */
        with_outcome: number
        /** Of `runs`, those with no outcome yet. */
        pending: number
        /** Of `runs`, those whose outcome is `unknown` (not scored). */
        unknown: number
        /** Runs scored: a known outcome and a lean (a rerun/fix tie has none). */
        scored: number
        /** Log lines that did not parse. */
        skipped_lines: number
    }
    bands: BandStats[]
    at_cutoff: {
        cutoff: number
        /** Scored runs whose confidence is at or above the cutoff. */
        confident: number
        /** Of those, the ones whose lean was wrong. */
        confident_wrong: number
    }
    suggested: {
        /** The lowest 2-decimal cutoff with no confident wrong call; `null` when none (nothing scored, or a wrong call at 1.0). */
        cutoff: number | null
        /** Scored runs it would decide. */
        confident: number
        /** True when no lean was wrong: any cutoff down to the lowest confidence seen works. */
        no_wrong_leans: boolean
        /** False when fewer than `MIN_RELIABLE_SCORED` runs are scored. */
        reliable: boolean
    }
}

/** What an outcome says was right, or `null` for `unknown`. */
const TRUTH: Record<Outcome, Side | null> = {
    'rerun-passed': 'rerun',
    'rerun-failed': 'fix',
    fixed: 'fix',
    unknown: null,
}

/**
 * Clef's lean: the larger of `p_rerun` and `p_fix`, with that confidence;
 * `null` on a tie or a missing number. Used even for "not sure" answers,
 * to show what a lower cutoff would have done. Pure.
 *
 * @example
 * leanOf({ p_rerun: 0.3, p_fix: 0.7 }) // { side: 'fix', confidence: 0.7 }
 */
export const leanOf = ({
    p_rerun,
    p_fix,
}: {
    p_rerun: number | null
    p_fix: number | null
}): { side: Side; confidence: number } | null => {
    if (p_rerun === null || p_fix === null || p_rerun === p_fix) return null
    return p_rerun > p_fix
        ? { side: 'rerun', confidence: p_rerun }
        : { side: 'fix', confidence: p_fix }
}

/** The band index of a confidence: below 0.5 goes in the lowest band, 1.0 in the top. Pure. */
const bandIndex = (confidence: number): number =>
    Math.min(
        Math.max(Math.floor(confidence * 10 + 1e-9) - 5, 0),
        BAND_EDGES.length - 1
    )

/** The lowest 2-decimal number strictly above `value`. Pure. */
const ceilAbove = (value: number): number =>
    (Math.floor(value * 100 + 1e-9) + 1) / 100

/** The highest 2-decimal number at or below `value`. Pure. */
const floor2 = (value: number): number => Math.floor(value * 100 + 1e-9) / 100

/**
 * The report over the log's entries: totals, per-band right and wrong,
 * the count at `cutoff`, and a suggested cutoff. Each run counts once, by
 * its latest triage with an answer; its outcome is the latest, a manual
 * one beating an auto one. Pure.
 *
 * @example
 * triageReport({ entries, skipped: 0, cutoff: 0.74 }).suggested
 * // { cutoff: 0.66, confident: 14, no_wrong_leans: false, reliable: true }
 */
export const triageReport = ({
    entries,
    skipped,
    cutoff,
}: {
    entries: TriageLogEntry[]
    skipped: number
    cutoff: number
}): TriageReport => {
    const triageLines = entries.filter((entry) => entry.kind === 'triage')
    const runs = latestTriages({ entries })
    const outcomes = resolveOutcomes({ entries })
    let with_outcome = 0
    let unknown = 0
    const scored: { confidence: number; right: boolean }[] = []
    for (const triage of runs) {
        const outcome = outcomes.get(runKey(triage))
        if (outcome === undefined) continue
        with_outcome++
        const truth = TRUTH[outcome.outcome]
        if (truth === null) {
            unknown++
            continue
        }
        const lean = leanOf(triage)
        if (lean === null) continue
        scored.push({
            confidence: lean.confidence,
            right: lean.side === truth,
        })
    }

    const bands: BandStats[] = BAND_EDGES.map((from) => ({
        band: `${from.toFixed(2)}–${(from + 0.1).toFixed(2)}`,
        from,
        to: Math.round((from + 0.1) * 10) / 10,
        n: 0,
        right: 0,
        wrong: 0,
        pct_right: null,
    }))
    for (const one of scored) {
        const band = bands[bandIndex(one.confidence)]
        if (band === undefined) continue
        band.n++
        if (one.right) band.right++
        else band.wrong++
    }
    for (const band of bands)
        band.pct_right =
            band.n === 0 ? null : Math.round((band.right / band.n) * 100)

    const atOrAbove = (bar: number) =>
        scored.filter((one) => one.confidence >= bar)
    const confidentNow = atOrAbove(cutoff)
    const wrong = scored.filter((one) => !one.right)
    const no_wrong_leans = wrong.length === 0
    const lowest = Math.min(...scored.map((one) => one.confidence))
    const highestWrong = Math.max(...wrong.map((one) => one.confidence))
    const candidate =
        scored.length === 0
            ? null
            : no_wrong_leans
              ? floor2(lowest)
              : ceilAbove(highestWrong)
    const suggestedCutoff =
        candidate !== null && candidate <= 1 ? candidate : null

    return {
        totals: {
            triages: triageLines.length,
            failed_triages: triageLines.filter(
                (entry) => entry.decision === null
            ).length,
            runs: runs.length,
            with_outcome,
            pending: runs.length - with_outcome,
            unknown,
            scored: scored.length,
            skipped_lines: skipped,
        },
        bands,
        at_cutoff: {
            cutoff,
            confident: confidentNow.length,
            confident_wrong: confidentNow.filter((one) => !one.right).length,
        },
        suggested: {
            cutoff: suggestedCutoff,
            confident:
                suggestedCutoff === null
                    ? 0
                    : atOrAbove(suggestedCutoff).length,
            no_wrong_leans,
            reliable: scored.length >= MIN_RELIABLE_SCORED,
        },
    }
}
