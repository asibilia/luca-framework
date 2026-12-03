import { z } from 'zod'

import { askClefVerdict } from './clef-verdict'
import { createMeter } from './cost'
import {
    collectTriageFacts,
    createStepTimer,
    skippedJobsNote,
    TIMEOUT_MS,
} from './triage-facts'
import type {
    CiTriageAnswer,
    CiTriageResult,
    TriageTarget,
} from './triage-schemas'
import {
    clefProbabilities,
    decideTwoStep,
    DEFAULT_CUTOFF,
} from './two-step-decide'
import { chat } from './workers-llm'
import {
    CHAT_MODEL,
    hintText,
    parseExplanation,
    WRITER_RESPONSE_FORMAT,
    writerSystemPrompt,
} from './writer-prompt'

import type { ClefCredentials } from '../jev/clef-client'

/** The Clef models `luca ci-triage` can decide with. */
export const ClefModelSchema = z.enum([
    '@cf/cloudflare/clef',
    '@cf/cloudflare/clef-flash',
])

export type ClefModel = z.infer<typeof ClefModelSchema>

/** The default Clef: the full model (deterministic, and no confident wrong on round 3's holdout). */
export const DEFAULT_CLEF_MODEL: ClefModel = '@cf/cloudflare/clef'

const FactLineSchema = z.object({
    failing_step: z.string().nullish().catch(null),
    failing_test: z.string().nullish().catch(null),
    error_message: z.string().nullish().catch(null),
    summary: z.string().nullish().catch(null),
    error: z.string().nullish().catch(null),
})

/** The most characters of one job's part of the summary line. */
const SUMMARY_JOB_CHARS = 200

/**
 * One line built in code from Clairic's facts, for a `not_sure` answer
 * (and a cause when the writer fails): each failed job's step, test, and
 * summary (or error message). Pure.
 *
 * @example
 * factsSummary({ job_facts: { test: { failing_step: 'bun test', summary: 'a clock test failed' } } })
 * // 'test: bun test: a clock test failed'
 */
export const factsSummary = ({
    job_facts,
}: {
    job_facts: Record<string, Record<string, unknown>>
}): string => {
    const lines = Object.entries(job_facts).map(([job, raw]) => {
        const parsed = FactLineSchema.safeParse(raw)
        const facts = parsed.success ? parsed.data : null
        const said =
            facts?.summary ??
            facts?.error_message ??
            (facts?.error ? `facts unread (${facts.error})` : 'no facts')
        return [job, facts?.failing_step, facts?.failing_test, said]
            .filter((part) => typeof part === 'string' && part !== '')
            .join(': ')
            .slice(0, SUMMARY_JOB_CHARS)
    })
    return lines.length === 0 ? 'No failed job was read.' : lines.join('; ')
}

/**
 * Triages one red run, read-only (#814). Clairic fills the tool inputs;
 * plain code gathers the evidence with read-only `gh` and computes the
 * signals; Clairic reads each failed job's log into facts
 * (`triage-facts.ts`). Then Clef (`clef_model`) answers its three-way
 * question (rerun / fix_code / fix_setup), and `decideTwoStep` turns that
 * into the two-step answer: rerun or fix when the larger side is at or
 * above `cutoff`, with a code-or-setup hint for fix; else `not_sure`.
 *
 * For rerun and fix, one gpt-oss-120b call (strict JSON, no decision
 * field) writes only the cause and evidence; it is told the decision and
 * the hint and cannot change them. If it fails, the decision stands with
 * the code-built summary as its cause. For `not_sure`, no LLM is called:
 * the answer has Clef's probabilities, the summary, the facts and the
 * signals. Each step's wall time is in `trace.timing_ms`. Never throws; a
 * failed Clef call is a failed triage (`answer: null`, `error` set).
 *
 * @example
 * const result = await runCiTriage({ credentials, kase, cutoff: 0.74 })
 * console.log(result.answer?.decision, result.answer?.hint) // 'fix' { kind: 'code', p: 0.88 }
 */
export const runCiTriage = async ({
    credentials,
    kase,
    cutoff = DEFAULT_CUTOFF,
    clef_model = DEFAULT_CLEF_MODEL,
}: {
    credentials: ClefCredentials
    kase: TriageTarget
    cutoff?: number
    clef_model?: ClefModel
}): Promise<CiTriageResult> => {
    const started = performance.now()
    const meter = createMeter({ chat_model: CHAT_MODEL })
    const trace: Record<string, unknown> = {}
    const { timed, timing_ms } = createStepTimer()
    const finish = (
        answer: CiTriageAnswer | null,
        error: string | null
    ): CiTriageResult => ({
        ms: Math.round(performance.now() - started),
        ...meter.totals(),
        answer,
        error,
        trace: { ...trace, timing_ms, tokens_by_model: meter.byModel() },
    })
    try {
        const read = await collectTriageFacts({
            credentials,
            kase,
            meter,
            timed,
            trace,
        })
        if (!read.ok) return finish(null, read.error)

        // 5. Clef decides: three-way question, two-step answer.
        const clef = await timed('clef_decide', () =>
            askClefVerdict({
                credentials,
                facts: read.facts,
                meter,
                model: clef_model,
            })
        )
        trace.clef_decision = clef
        if ('error' in clef) return finish(null, `Clef: ${clef.error}`)
        const decided = decideTwoStep({
            probabilities: clefProbabilities(clef),
            cutoff,
        })
        const summary = factsSummary({ job_facts: read.job_facts })
        const skipped = skippedJobsNote({ skipped: read.skipped_jobs })
        const skippedEvidence = skipped === null ? [] : [skipped]
        const base = {
            decided_by: 'clef' as const,
            confidence: decided.confidence,
            p_rerun: decided.p_rerun,
            p_fix: decided.p_fix,
            hint: decided.hint,
            probabilities: decided.probabilities,
            cutoff,
            clef_model,
        }
        const decision = decided.decision
        if (decision === 'not_sure') {
            return finish(
                {
                    ...base,
                    decision,
                    cause: summary,
                    evidence: skippedEvidence,
                    facts: read.job_facts,
                    signals: read.signals,
                },
                null
            )
        }

        // 6. One JSON-mode LLM call explains the decision.
        const told =
            decided.hint === null
                ? decision
                : `${decision} (hint: ${hintText(decided.hint)})`
        const reply = await timed('writer_llm', () =>
            chat({
                credentials,
                model: CHAT_MODEL,
                messages: [
                    {
                        role: 'system',
                        content: writerSystemPrompt({
                            decision,
                            hint: decided.hint,
                        }),
                    },
                    {
                        role: 'user',
                        content: `Decision: ${told}\n\n${read.facts}`,
                    },
                ],
                response_format: WRITER_RESPONSE_FORMAT,
                signal: AbortSignal.timeout(TIMEOUT_MS),
            })
        )
        if (reply.ok) {
            meter.add({
                model: CHAT_MODEL,
                input_tokens: reply.input_tokens,
                output_tokens: reply.output_tokens,
            })
            trace.writer_text = reply.message.content
        } else {
            trace.writer_error = reply.error
        }
        const explanation = reply.ok
            ? parseExplanation(reply.message.content)
            : null
        if (reply.ok && explanation === null)
            trace.writer_error = 'no valid { cause, evidence } in the reply'
        return finish(
            {
                ...base,
                decision,
                cause: explanation?.cause ?? summary,
                evidence: [
                    ...(explanation?.evidence ?? []),
                    ...skippedEvidence,
                ],
            },
            null
        )
    } catch (caught) {
        return finish(null, `CI triage failed: ${String(caught)}`)
    }
}
