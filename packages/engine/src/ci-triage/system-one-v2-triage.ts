import { z } from 'zod'

import { CHAT_MODEL, parseAnswer } from './answer-prompt'
import {
    ANSWER_RESPONSE_FORMAT,
    ANSWER_SYSTEM_PROMPT_V2,
} from './answer-prompt-v2'
import { askClairic } from './clairic-client'
import type { ClairicField } from './clairic-client'
import { createMeter } from './cost'
import { jobSignals, onlyConfigChanged, runHistory } from './failure-signals'
import { CLAIRIC_MODEL, INPUT_FIELDS } from './system-one-triage'
import { gatherEvidence } from './triage-evidence'
import type { EvidenceInputs } from './triage-evidence'
import { triageQuestion, VerdictSchema } from './triage-schemas'
import type { RunMetrics, TriageAnswer, TriageTarget } from './triage-schemas'
import { chat } from './workers-llm'

import type { ClefCredentials } from '../jev/clef-client'
import { createClefClient } from '../jev/clef-client'

/** The Clef that cross-checks the verdict (it never decides). */
export const CLEF_CHECK_MODEL = '@cf/cloudflare/clef'

const TIMEOUT_MS = 120_000

/** The most characters of facts and signals Clef's state gets. */
const CLEF_STATE_CHARS = 12_000

/** The most changed files the final prompt lists. */
const MAX_FILES_SHOWN = 60

/** Round 1's log fields without `looks_flaky` and `setup_problem`. */
const LOG_FIELDS_V2: Record<string, ClairicField> = {
    failing_step: {
        type: 'text',
        instructions: 'the CI step or check that failed',
    },
    failing_test: {
        type: 'text',
        instructions: 'the name of the failing test, if a test failed',
    },
    error_message: { type: 'text', instructions: 'the main error message' },
    file_line: {
        type: 'text',
        instructions: 'the file and line the error points at',
    },
    expected: {
        type: 'text',
        instructions: 'the expected value, if an assertion failed',
    },
    actual: {
        type: 'text',
        instructions: 'the actual value, if an assertion failed',
    },
    summary: {
        type: 'text',
        instructions: 'one line saying why the job failed',
    },
}

const ClefRawChoiceSchema = z.object({
    choice: z.string().nullish(),
    probabilities: z.record(z.string(), z.number()).nullish(),
    confidence: z.number().nullish(),
})

/** Clairic's text input, or `fallback` when it gave none. Pure. */
const textOr = (value: unknown, fallback: string): string =>
    typeof value === 'string' && value !== '' ? value : fallback

/** Clairic's number input, or `fallback` when it gave no whole number. Pure. */
const numberOr = (value: unknown, fallback: number): number =>
    typeof value === 'number' && Number.isInteger(value) && value > 0
        ? value
        : fallback

/**
 * The System One v2 pipeline (round 2 of #814): Clairic fills the tool
 * inputs from the question; plain code gathers every piece of evidence in
 * parallel (no tool picking); Clairic reads each failed job's trimmed log
 * into 7 facts; plain code computes the signals (`failure-signals.ts`);
 * one gpt-oss-120b call in JSON-schema mode answers. Beside that call,
 * Clef answers the same choice from the same facts, for the trace only.
 * Each step's wall time is in `trace.timing_ms`. Never throws.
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
    const question = triageQuestion({ kase })
    const trace: Record<string, unknown> = {}
    const timing_ms: Record<string, number> = {}
    const timed = async <T>(step: string, work: () => Promise<T>) => {
        const at = performance.now()
        try {
            return await work()
        } finally {
            timing_ms[step] = Math.round(performance.now() - at)
        }
    }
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
        // 1. Clairic fills the tool inputs from the question.
        const filled = await timed('clairic_args', () =>
            askClairic({
                credentials,
                model: CLAIRIC_MODEL,
                state: question,
                fields: INPUT_FIELDS,
                signal: AbortSignal.timeout(TIMEOUT_MS),
            })
        )
        if (!filled.ok) return finish(null, `Clairic (inputs): ${filled.error}`)
        meter.add({
            model: CLAIRIC_MODEL,
            input_tokens: filled.input_tokens,
            output_tokens: filled.output_tokens,
        })
        const inputs: EvidenceInputs = {
            repo: textOr(filled.answers.repo, kase.repo),
            pr: numberOr(filled.answers.pr, kase.pr),
            sha: textOr(filled.answers.sha, kase.sha),
            run_id: numberOr(filled.answers.run_id, kase.run_id),
            branch: textOr(filled.answers.branch, 'main'),
            attempt: kase.attempt,
            event: kase.event,
        }
        trace.clairic_inputs = filled.answers
        trace.inputs_match_case =
            inputs.repo === kase.repo &&
            inputs.pr === kase.pr &&
            inputs.sha === kase.sha &&
            inputs.run_id === kase.run_id

        // 2. Every tool, in parallel.
        const evidence = await timed('tools', () => gatherEvidence({ inputs }))
        trace.tool_outputs_chars = Object.fromEntries(
            Object.entries(evidence.outputs).map(([name, text]) => [
                name,
                text.length,
            ])
        )
        trace.changed_files = evidence.changed_files
        trace.log_chars = Object.fromEntries(
            Object.entries(evidence.logs).map(([job, log]) => [job, log.length])
        )

        // 3. Clairic reads each failed job's log into facts.
        const job_facts: Record<string, Record<string, unknown>> = {}
        await timed('clairic_logs', () =>
            Promise.all(
                Object.entries(evidence.logs).map(async ([job, log]) => {
                    const read = await askClairic({
                        credentials,
                        model: CLAIRIC_MODEL,
                        state: log,
                        fields: LOG_FIELDS_V2,
                        signal: AbortSignal.timeout(TIMEOUT_MS),
                    })
                    if (!read.ok) {
                        job_facts[job] = { error: read.error }
                        return
                    }
                    meter.add({
                        model: CLAIRIC_MODEL,
                        input_tokens: read.input_tokens,
                        output_tokens: read.output_tokens,
                    })
                    job_facts[job] = read.answers
                })
            )
        )
        trace.job_facts = job_facts

        // 4. Plain-code signals.
        const at = performance.now()
        const signals = {
            changed_files_from: evidence.changed_files_from,
            only_config_changed: onlyConfigChanged({
                changed_files: evidence.changed_files,
            }),
            jobs: Object.fromEntries(
                Object.entries(evidence.logs).map(([job, log]) => [
                    job,
                    jobSignals({
                        log,
                        facts: job_facts[job] ?? {},
                        changed_files: evidence.changed_files,
                    }),
                ])
            ),
            history: runHistory({
                test_history: evidence.test_history,
                run_attempts: evidence.run_attempts,
                attempt: kase.attempt,
            }),
        }
        timing_ms.signals = Math.round(performance.now() - at)
        trace.signals = signals

        // 5. One JSON-mode LLM call, with Clef's cross-check beside it.
        const files = evidence.changed_files
        const facts = [
            `Question: ${question}`,
            `PR title: ${evidence.pr_title ?? '(unknown)'}`,
            `Changed files (${files.length}, from the ${evidence.changed_files_from}):\n${files.slice(0, MAX_FILES_SHOWN).join('\n')}${files.length > MAX_FILES_SHOWN ? '\n…' : ''}`,
            `Changesets: ${evidence.changesets.length === 0 ? 'none' : evidence.changesets.join(', ')}`,
            `Failed jobs (attempt ${kase.attempt}):\n${evidence.failed_jobs.map((job) => `- ${job.name}: failed steps: ${job.failed_steps}`).join('\n') || '(none listed)'}`,
            `Facts read from each failed job's log:\n${JSON.stringify(job_facts, null, 2)}`,
            `Signals:\n${JSON.stringify(signals, null, 2)}`,
        ].join('\n\n')
        const [reply] = await Promise.all([
            timed('final_llm', () =>
                chat({
                    credentials,
                    model: CHAT_MODEL,
                    messages: [
                        { role: 'system', content: ANSWER_SYSTEM_PROMPT_V2 },
                        { role: 'user', content: facts },
                    ],
                    response_format: ANSWER_RESPONSE_FORMAT,
                    signal: AbortSignal.timeout(TIMEOUT_MS),
                })
            ),
            clef_check
                ? timed('clef_check', async () => {
                      trace.clef_check = await askClefCheck({
                          credentials,
                          facts,
                          meter,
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

/** Clef's choice of verdict from the same facts and signals. Never throws. */
const askClefCheck = async ({
    credentials,
    facts,
    meter,
}: {
    credentials: ClefCredentials
    facts: string
    meter: ReturnType<typeof createMeter>
}): Promise<Record<string, unknown>> => {
    const request = {
        state: { facts: facts.slice(0, CLEF_STATE_CHARS) },
        questions: {
            verdict: {
                type: 'choice' as const,
                instructions:
                    'What should the developer do about this red CI run? rerun: a flaky test or a one-off infrastructure blip, a rerun of the same commit should pass. fix_code: the change or the repo content must change (a real test failure, a lint check, a changeset). fix_setup: the runner, toolchain, secrets or repo settings must change.',
                criteria: Object.fromEntries(
                    VerdictSchema.options.map((verdict) => [verdict, null])
                ),
            },
        },
    }
    const clef = createClefClient({ credentials, model: CLEF_CHECK_MODEL })
    const reply = await clef.ask({
        request,
        signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    // Clef reports no usage: estimate 4 chars a token, as round 1 did.
    meter.add({
        model: CLEF_CHECK_MODEL,
        input_tokens: Math.ceil(JSON.stringify(request).length / 4),
        output_tokens: 0,
    })
    if (!reply.ok) return { error: reply.error }
    const raw = ClefRawChoiceSchema.safeParse(reply.answers.verdict?.raw)
    return raw.success
        ? {
              choice: raw.data.choice ?? null,
              probabilities: raw.data.probabilities ?? null,
              confidence: raw.data.confidence ?? null,
          }
        : { error: 'Clef answered no choice' }
}
