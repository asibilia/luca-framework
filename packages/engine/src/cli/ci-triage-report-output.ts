import { MIN_RELIABLE_SCORED } from '../ci-triage/triage-report'
import type { BandStats, TriageReport } from '../ci-triage/triage-report'

/**
 * What `luca ci-triage report` (#814) prints for a person. Pure.
 */

/** Two decimals. */
const p2 = (value: number): string => value.toFixed(2)

/** One band's line. Pure. */
const bandLine = (band: BandStats): string =>
    band.n === 0
        ? `  ${band.band}: none`
        : `  ${band.band}: ${band.n} scored, ${band.right} right, ${band.wrong} wrong (${band.pct_right}% right)`

/** The suggested-cutoff line. Pure. */
const suggestedLine = (report: TriageReport): string => {
    const { suggested, totals } = report
    if (totals.scored === 0)
        return 'Suggested cutoff: none yet, no run has a known outcome.'
    if (suggested.cutoff === null)
        return 'Suggested cutoff: none, Clef leaned the wrong way even at 1.00.'
    if (suggested.no_wrong_leans)
        return `Suggested cutoff: ${p2(suggested.cutoff)}. No lean was wrong, so any cutoff down to the lowest confidence seen works; it would decide all ${totals.scored} scored run(s).`
    return `Suggested cutoff: ${p2(suggested.cutoff)}, the lowest with no confident wrong call; it would decide ${suggested.confident} of ${totals.scored} scored run(s).`
}

/**
 * The report for a person: totals, the bands, the count at the cutoff,
 * the suggested cutoff, and a warning when too few runs are scored. Pure.
 *
 * @example
 * formatTriageReport({ report, log_path: '/Users/me/.local/state/luca/ci-triage/log.jsonl' })
 * // 'CI triage log: …\nTriages: 12 (1 failed). …\nSuggested cutoff: 0.66, …'
 */
export const formatTriageReport = ({
    report,
    log_path,
}: {
    report: TriageReport
    log_path: string
}): string => {
    const { totals, at_cutoff, suggested } = report
    return [
        `CI triage log: ${log_path}`,
        `Triages: ${totals.triages} (${totals.failed_triages} failed). Runs with an answer: ${totals.runs}, ${totals.with_outcome} with an outcome (${totals.unknown} unknown), ${totals.pending} pending. Scored: ${totals.scored}.`,
        ...(totals.skipped_lines > 0
            ? [`Skipped ${totals.skipped_lines} line(s) that did not parse.`]
            : []),
        `By confidence (Clef's lean, "not sure" answers too):`,
        ...report.bands.map(bandLine),
        `At the cutoff ${p2(at_cutoff.cutoff)}: ${at_cutoff.confident} confident call(s), ${at_cutoff.confident_wrong} wrong.`,
        suggestedLine(report),
        ...(totals.scored > 0 && !suggested.reliable
            ? [
                  `Only ${totals.scored} scored run(s), so this is not reliable yet (wait for ${MIN_RELIABLE_SCORED} or more).`,
              ]
            : []),
    ].join('\n')
}
