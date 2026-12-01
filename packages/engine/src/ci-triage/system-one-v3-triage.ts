import { z } from 'zod'

import { CHAT_MODEL } from './answer-prompt'
import {
    parseExplanation,
    WRITER_RESPONSE_FORMAT,
    writerSystemPrompt,
} from './answer-prompt-v3'
import { clefProbabilities, decideVerdict, DEFAULT_CUTOFF } from './clef-decide'
import { askClefVerdict } from './clef-verdict'
import { createMeter } from './cost'
import { collectTriageFacts, createStepTimer, TIMEOUT_MS } from './triage-facts'
import type {
    ClefDecidedAnswer,
    Pipeline,
    RunMetrics,
    TriageTarget,
} from './triage-schemas'
import { chat } from './workers-llm'

import type { ClefCredentials } from '../jev/clef-client'

/** The Clef models `system_one_v3` can decide with. */
export const ClefModelSchema = z.enum([
    '@cf/cloudflare/clef',
    '@cf/cloudflare/clef-flash',
])

export type ClefModel = z.infer<typeof ClefModelSchema>

/** `system_one_v3`'s default Clef: the full model. */
export const DEFAULT_V3_CLEF_MODEL: ClefModel = '@cf/cloudflare/clef'

/** The bench's name for a v3 run on `clef_model`. Pure. */
const pipelineFor = (clef_model: ClefModel): Pipeline =>
    clef_model === '@cf/cloudflare/clef-flash'
        ? 'system_one_v3_flash'
        : 'system_one_v3'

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
 * One line built in code from Clairic's facts, for a `not_sure` answer:
 * each failed job's step, test, and summary (or error message). Pure.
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
 * The System One v3 pipeline (round 3 of #814), "Clef decides": the same
 * facts and signals as v2 (`triage-facts.ts`); then Clef (`clef_model`)
 * chooses rerun / fix_code / fix_setup from them. When its top probability
 * is at or above `cutoff`, that is the verdict, and one gpt-oss-120b call
 * (strict JSON schema, no verdict field) writes only the cause and the
 * evidence for it. Below the cutoff, the verdict is `not_sure`, with
 * Clef's top two, the facts and the signals, and no LLM call is made. If
 * the writer call fails, the decided verdict stands with the code-built
 * summary as its cause. Each step's wall time is in `trace.timing_ms`.
 * Never throws; a failed Clef call is a failed run.
 *
 * @example
 * const metrics = await runSystemOneV3({ credentials, kase, cutoff: 0.74 })
 * console.log(metrics.answer?.verdict) // 'fix_code', or 'not_sure'
 */
export const runSystemOneV3 = async ({
    credentials,
    kase,
    cutoff = DEFAULT_CUTOFF,
    clef_model = DEFAULT_V3_CLEF_MODEL,
}: {
    credentials: ClefCredentials
    kase: TriageTarget
    cutoff?: number
    clef_model?: ClefModel
}): Promise<RunMetrics> => {
    const started = performance.now()
    const meter = createMeter({ chat_model: CHAT_MODEL })
    const trace: Record<string, unknown> = {}
    const { timed, timing_ms } = createStepTimer()
    const finish = (
        answer: ClefDecidedAnswer | null,
        error: string | null
    ): RunMetrics => ({
        pipeline: pipelineFor(clef_model),
        case_id: kase.id,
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

        // 5. Clef decides.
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
        const decision = decideVerdict({
            probabilities: clefProbabilities(clef),
            cutoff,
        })
        const summary = factsSummary({ job_facts: read.job_facts })
        const base = {
            decided_by: 'clef' as const,
            confidence: decision.confidence,
            probabilities: decision.probabilities,
            top2: decision.top2,
            cutoff,
            clef_model,
        }
        if (decision.verdict === 'not_sure') {
            return finish(
                {
                    ...base,
                    verdict: 'not_sure',
                    cause: summary,
                    evidence: [],
                    facts: read.job_facts,
                    signals: read.signals,
                },
                null
            )
        }

        // 6. One JSON-mode LLM call explains the decided verdict.
        const verdict = decision.verdict
        const reply = await timed('writer_llm', () =>
            chat({
                credentials,
                model: CHAT_MODEL,
                messages: [
                    {
                        role: 'system',
                        content: writerSystemPrompt({ verdict }),
                    },
                    {
                        role: 'user',
                        content: `Decided verdict: ${verdict}\n\n${read.facts}`,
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
                verdict,
                cause: explanation?.cause ?? summary,
                evidence: explanation?.evidence ?? [],
            },
            null
        )
    } catch (caught) {
        return finish(null, `System One v3 run failed: ${String(caught)}`)
    }
}
