import { parseAnswer } from './answer-prompt'
import {
    ANSWER_RESPONSE_FORMAT,
    ANSWER_SYSTEM_PROMPT_V2,
} from './answer-prompt-v2'
import type { RunMetrics, TriageAnswer } from './bench-schemas'

import { askClefVerdict } from '../../packages/engine/src/ci-triage/clef-verdict'
import { createMeter } from '../../packages/engine/src/ci-triage/cost'
import {
    collectTriageFacts,
    createStepTimer,
    TIMEOUT_MS,
} from '../../packages/engine/src/ci-triage/triage-facts'
import type { TriageTarget } from '../../packages/engine/src/ci-triage/triage-schemas'
import { chat } from '../../packages/engine/src/ci-triage/workers-llm'
import { CHAT_MODEL } from '../../packages/engine/src/ci-triage/writer-prompt'
import type { ClefCredentials } from '../../packages/engine/src/jev/clef-client'

/** The Clef that cross-checks the verdict (it never decides). */
export const CLEF_CHECK_MODEL = '@cf/cloudflare/clef'

/**
 * The System One v2 pipeline (round 2 of #814): Clairic fills the tool
 * inputs from the question; plain code gathers every piece of evidence in
 * parallel (no tool picking); Clairic reads each failed job's trimmed log
 * into 7 facts; plain code computes the signals (`failure-signals.ts`);
 * those steps are `triage-facts.ts`. Then one gpt-oss-120b call in
 * JSON-schema mode answers. Beside that call, Clef answers the same choice
 * from the same facts, for the trace only. Each step's wall time is in
 * `trace.timing_ms`. Never throws.
 *
 * @example
 * const metrics = await runSystemOneV2({ credentials, kase })
 * console.log(metrics.answer?.verdict, metrics.trace?.signals)
 */
export const runSystemOneV2 = async ({
    credentials,
    kase,
    clef_check = true,
}: {
    credentials: ClefCredentials
    kase: TriageTarget
    /** Ask Clef the cross-check question too. */
    clef_check?: boolean
}): Promise<RunMetrics> => {
    const started = performance.now()
    const meter = createMeter({ chat_model: CHAT_MODEL })
    const trace: Record<string, unknown> = {}
    const { timed, timing_ms } = createStepTimer()
    const finish = (
        answer: TriageAnswer | null,
        error: string | null
    ): RunMetrics => ({
        pipeline: 'system_one_v2',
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

        // 5. One JSON-mode LLM call, with Clef's cross-check beside it.
        const [reply] = await Promise.all([
            timed('final_llm', () =>
                chat({
                    credentials,
                    model: CHAT_MODEL,
                    messages: [
                        { role: 'system', content: ANSWER_SYSTEM_PROMPT_V2 },
                        { role: 'user', content: read.facts },
                    ],
                    response_format: ANSWER_RESPONSE_FORMAT,
                    signal: AbortSignal.timeout(TIMEOUT_MS),
                })
            ),
            clef_check
                ? timed('clef_check', async () => {
                      trace.clef_check = await askClefVerdict({
                          credentials,
                          facts: read.facts,
                          meter,
                          model: CLEF_CHECK_MODEL,
                      })
                  })
                : Promise.resolve(),
        ])
        if (!reply.ok) return finish(null, `chat: ${reply.error}`)
        meter.add({
            model: CHAT_MODEL,
            input_tokens: reply.input_tokens,
            output_tokens: reply.output_tokens,
        })
        trace.final_text = reply.message.content
        const answer = parseAnswer(reply.message.content)
        return finish(
            answer,
            answer === null
                ? `no valid answer in the reply: ${(reply.message.content ?? '(empty)').slice(0, 300)}`
                : null
        )
    } catch (caught) {
        return finish(null, `System One v2 run failed: ${String(caught)}`)
    }
}
