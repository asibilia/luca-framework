import type {
    CiTriageAnswer,
    CiTriageResult,
    TriageTarget,
} from '../ci-triage/triage-schemas'
import { hintText } from '../ci-triage/writer-prompt'

/**
 * What `luca ci-triage` (#814) prints: for a person (`formatTriage`) or as
 * JSON (`ciTriageJson`). Pure.
 */

/** Where each hint says the fix likely is, in plain words. */
const HINT_WORDS = {
    code: 'likely a file in the repo (the change, a test, a check, a workflow file)',
    setup: 'likely the CI setup (runner, toolchain, secrets or repo settings)',
}

/** Two decimals. */
const p2 = (value: number): string => value.toFixed(2)

/**
 * The verdict line: "Verdict: rerun (Clef 0.97)", "Verdict: fix (Clef 0.95)
 * — hint: code 0.88", or "Not sure — ask a human (rerun 0.48 / fix 0.52)".
 * Pure.
 *
 * @example
 * verdictLine({ answer }) // 'Verdict: fix (Clef 0.95) — hint: code 0.88'
 */
export const verdictLine = ({ answer }: { answer: CiTriageAnswer }): string => {
    if (answer.decision === 'not_sure')
        return `Not sure — ask a human (rerun ${p2(answer.p_rerun)} / fix ${p2(answer.p_fix)})`
    const hint = answer.hint === null ? '' : ` — hint: ${hintText(answer.hint)}`
    return `Verdict: ${answer.decision} (Clef ${p2(answer.confidence)})${hint}`
}

/** Clef's three-way probabilities, for a person. Pure. */
const threeWay = (answer: CiTriageAnswer): string =>
    `rerun ${p2(answer.probabilities.rerun)}, fix_code ${p2(answer.probabilities.fix_code)}, fix_setup ${p2(answer.probabilities.fix_setup)}`

/**
 * The answer, the signals and the cost, for a person. For a fix, the hint
 * is said to be a hint; for "not sure", Clef's three-way probabilities, a
 * summary of the logs, and the facts. Pure.
 *
 * @example
 * formatTriage({ target, result })
 * // 'o/r#12, run 345 (attempt 1, pull_request) at 0123abcd\nVerdict: rerun (Clef 0.97)\nCause: …'
 */
export const formatTriage = ({
    target,
    result,
}: {
    target: TriageTarget
    result: CiTriageResult
}): string => {
    const head = `${target.repo}#${target.pr}, run ${target.run_id} (attempt ${target.attempt}, ${target.event}) at ${target.sha.slice(0, 8)}`
    const cost = `Cost: ${(result.ms / 1000).toFixed(1)} s, $${result.cost_usd.toFixed(4)}, ${result.llm_calls} LLM call(s)`
    const answer = result.answer
    if (answer === null)
        return [
            head,
            `Triage failed: ${result.error ?? 'no answer'}`,
            cost,
        ].join('\n')
    const signals = `Signals: ${JSON.stringify(result.trace?.signals ?? null, null, 2)}`
    if (answer.decision === 'not_sure')
        return [
            head,
            verdictLine({ answer }),
            `Clef's three-way: ${threeWay(answer)} (cutoff ${answer.cutoff})`,
            `What the logs say: ${answer.cause}`,
            `Facts: ${JSON.stringify(answer.facts ?? null, null, 2)}`,
            signals,
            cost,
        ].join('\n')
    return [
        head,
        verdictLine({ answer }),
        ...(answer.hint === null
            ? []
            : [`Hint, not a decision: ${HINT_WORDS[answer.hint.kind]}.`]),
        `Cause: ${answer.cause}`,
        'Evidence:',
        ...answer.evidence.map((line) => `  - ${line}`),
        signals,
        cost,
    ].join('\n')
}

/**
 * `luca ci-triage --json`'s object: the run, the two-step answer (or nulls
 * when the triage failed), the signals, and the cost. Pure.
 *
 * @example
 * ciTriageJson({ target, result, cutoff: 0.74, clef_model: '@cf/cloudflare/clef' }).decision // 'fix'
 */
export const ciTriageJson = ({
    target,
    result,
    cutoff,
    clef_model,
}: {
    target: TriageTarget
    result: CiTriageResult
    cutoff: number
    clef_model: string
}) => {
    const answer = result.answer
    return {
        run: target,
        decision: answer?.decision ?? null,
        confidence: answer?.confidence ?? null,
        p_rerun: answer?.p_rerun ?? null,
        p_fix: answer?.p_fix ?? null,
        hint: answer?.hint ?? null,
        probabilities: answer?.probabilities ?? null,
        cutoff,
        clef_model,
        decided_by: answer === null ? null : answer.decided_by,
        cause: answer?.cause ?? null,
        evidence: answer?.evidence ?? [],
        facts: result.trace?.job_facts ?? null,
        signals: result.trace?.signals ?? null,
        error: result.error,
        cost_usd: result.cost_usd,
        ms: result.ms,
        llm_calls: result.llm_calls,
    }
}
