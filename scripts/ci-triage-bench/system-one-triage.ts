import { ANSWER_SYSTEM_PROMPT, parseAnswer } from './answer-prompt'
import type { RunMetrics, TriageAnswer, TriageCase } from './bench-schemas'
import { CI_TOOLS, DECOY_RESULT } from './ci-tool-catalog'
import type { CiTool } from './ci-tool-catalog'

import { askClairic } from '../../packages/engine/src/ci-triage/clairic-client'
import type { ClairicField } from '../../packages/engine/src/ci-triage/clairic-client'
import { createMeter } from '../../packages/engine/src/ci-triage/cost'
import {
    CLAIRIC_MODEL,
    INPUT_FIELDS,
} from '../../packages/engine/src/ci-triage/triage-facts'
import { triageQuestion } from '../../packages/engine/src/ci-triage/triage-schemas'
import { chat } from '../../packages/engine/src/ci-triage/workers-llm'
import { CHAT_MODEL } from '../../packages/engine/src/ci-triage/writer-prompt'
import type { ClefCredentials } from '../../packages/engine/src/jev/clef-client'
import { createClefClient } from '../../packages/engine/src/jev/clef-client'

/** Round 1's tool picker. */
export const DEFAULT_CLEF_MODEL = '@cf/cloudflare/clef-flash'

/** Clef's yes-probability a tool needs, and the most tools kept. */
const PICK_BAR = 0.5
const MAX_PICKS = 10

const TIMEOUT_MS = 120_000

/** The typed fields Clairic reads from each failed job's log. */
const LOG_FIELDS: Record<string, ClairicField> = {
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
    looks_flaky: {
        type: 'boolean',
        instructions:
            'the failure does not look caused by the code change: timing, clock, network, random',
    },
    setup_problem: {
        type: 'boolean',
        instructions:
            'the runner, toolchain or CI config is wrong, not the code',
    },
    summary: {
        type: 'text',
        instructions: 'one line saying why the job failed',
    },
}

/**
 * Scored tools, highest first, without changing `scores` (a stable sort;
 * native, as the repo root has no lodash). Pure.
 */
const byScore = <T extends { p: number }>(scores: T[]): T[] =>
    scores.toSorted((a, b) => b.p - a.p)

/** Tools that need a value only another tool's output gives. */
const SECOND_WAVE = new Set(['get_job_log', 'get_test_history'])

/** Clef bills input only and reports no usage: estimate 4 chars a token. */
const estimateTokens = (value: unknown): number =>
    Math.ceil(JSON.stringify(value).length / 4)

/** `id<TAB>name<TAB>…` lines from `list_failed_jobs`: the job names. Pure. */
const failedJobNames = (text: string): string[] =>
    text
        .split('\n')
        .map((line) => line.split('\t'))
        .filter((cols) => /^\d+$/.test(cols[0] ?? '') && (cols[1] ?? '') !== '')
        .map((cols) => cols[1] ?? '')

/** The PR's base branch from `get_pr`'s JSON, or `null`. */
const baseBranch = (text: string | undefined): string | null => {
    const match = /"base":"([^"]+)"/.exec(text ?? '')
    return match?.[1] ?? null
}

/**
 * The System One pipeline: Clef picks tools (one `noul` per tool), Clairic
 * fills their inputs from the question, code runs them in parallel (logs
 * and test history in a second wave), Clairic reads each failed job's log
 * into typed fields, and one chat call answers. Never throws: a failed
 * step is the run's `error`.
 *
 * @example
 * const metrics = await runSystemOne({ credentials, kase })
 * console.log(metrics.trace?.picked)
 */
export const runSystemOne = async ({
    credentials,
    kase,
    clef_model = DEFAULT_CLEF_MODEL,
}: {
    credentials: ClefCredentials
    kase: TriageCase
    clef_model?: string
}): Promise<RunMetrics> => {
    const started = performance.now()
    const meter = createMeter({ chat_model: CHAT_MODEL })
    const question = triageQuestion({ kase })
    const trace: Record<string, unknown> = {}
    const timing_ms: Record<string, number> = {}
    let lap = performance.now()
    /** Ends a step: its wall time since the last one ended. */
    const step = (name: string): void => {
        const now = performance.now()
        timing_ms[name] = Math.round(now - lap)
        lap = now
    }
    const finish = (
        answer: TriageAnswer | null,
        error: string | null
    ): RunMetrics => ({
        pipeline: 'system_one',
        case_id: kase.id,
        ms: Math.round(performance.now() - started),
        ...meter.totals(),
        answer,
        error,
        trace: { ...trace, timing_ms, tokens_by_model: meter.byModel() },
    })
    try {
        // 1. Clef picks the tools.
        const request = {
            state: { question },
            questions: Object.fromEntries(
                CI_TOOLS.map((tool) => [
                    tool.name,
                    {
                        type: 'noul' as const,
                        instructions: `Would calling ${tool.name} (${tool.description}) help answer this?`,
                    },
                ])
            ),
        }
        const clef = createClefClient({ credentials, model: clef_model })
        const picks = await clef.ask({
            request,
            signal: AbortSignal.timeout(TIMEOUT_MS),
        })
        meter.add({
            model: clef_model,
            input_tokens: estimateTokens(request),
            output_tokens: 0,
        })
        if (!picks.ok) return finish(null, `Clef: ${picks.error}`)
        const scores = CI_TOOLS.map((tool) => {
            const value = picks.answers[tool.name]?.value
            return { tool, p: typeof value === 'number' ? value : 0 }
        })
        trace.clef_scores = Object.fromEntries(
            byScore(scores).map(({ tool, p }) => [
                tool.name,
                Math.round(p * 1000) / 1000,
            ])
        )
        const picked: CiTool[] = byScore(
            scores.filter(({ p }) => p >= PICK_BAR)
        )
            .slice(0, MAX_PICKS)
            .map(({ tool }) => tool)
        trace.picked = picked.map((tool) => tool.name)
        step('clef_pick')
        const real = picked.filter((tool) => tool.real)

        // 2. Clairic fills the picked tools' inputs.
        const needed = new Set(
            real.flatMap((tool) => Object.keys(tool.parameters.properties))
        )
        const fields = Object.fromEntries(
            Object.entries(INPUT_FIELDS).filter(([key]) => needed.has(key))
        )
        let inputs: Record<string, unknown> = {}
        if (Object.keys(fields).length > 0) {
            const filled = await askClairic({
                credentials,
                model: CLAIRIC_MODEL,
                state: question,
                fields,
                signal: AbortSignal.timeout(TIMEOUT_MS),
            })
            if (!filled.ok)
                return finish(null, `Clairic (inputs): ${filled.error}`)
            meter.add({
                model: CLAIRIC_MODEL,
                input_tokens: filled.input_tokens,
                output_tokens: filled.output_tokens,
            })
            inputs = filled.answers
        }
        trace.clairic_inputs = inputs
        // The case's attempt, hidden from the models (see gh-tools.ts).
        inputs = { ...inputs, attempt: kase.attempt }

        step('clairic_args')

        // 3. Run the picked tools: first wave in parallel.
        const outputs: Record<string, string> = {}
        await Promise.all(
            picked
                .filter((tool) => !SECOND_WAVE.has(tool.name))
                .map(async (tool) => {
                    outputs[tool.name] = tool.real
                        ? await tool.run(inputs)
                        : DECOY_RESULT
                })
        )

        step('tools')

        // 4. Second wave: each failed job's log, read by Clairic.
        const job_fields: Record<string, Record<string, unknown>> = {}
        const logTool = real.find((tool) => tool.name === 'get_job_log')
        if (logTool !== undefined) {
            const names = failedJobNames(outputs.list_failed_jobs ?? '')
            const jobs: (string | null)[] = names.length > 0 ? names : [null]
            await Promise.all(
                jobs.map(async (job_name) => {
                    const key = job_name ?? 'all jobs'
                    const log = await logTool.run({ ...inputs, job_name })
                    const read = await askClairic({
                        credentials,
                        model: CLAIRIC_MODEL,
                        state: log,
                        fields: LOG_FIELDS,
                        signal: AbortSignal.timeout(TIMEOUT_MS),
                    })
                    if (!read.ok) {
                        job_fields[key] = { error: read.error }
                        return
                    }
                    meter.add({
                        model: CLAIRIC_MODEL,
                        input_tokens: read.input_tokens,
                        output_tokens: read.output_tokens,
                    })
                    job_fields[key] = read.answers
                })
            )
        }
        trace.job_fields = job_fields
        step('logs_and_clairic_logs')
        const historyTool = real.find(
            (tool) => tool.name === 'get_test_history'
        )
        if (historyTool !== undefined) {
            const test_name = Object.values(job_fields)
                .map((fields) => fields.failing_test)
                .find((value) => typeof value === 'string')
            const branch =
                typeof inputs.branch === 'string'
                    ? inputs.branch
                    : (baseBranch(outputs.get_pr) ?? 'main')
            outputs.get_test_history = await historyTool.run({
                ...inputs,
                branch,
                test_name,
            })
        }
        step('test_history')
        trace.tool_outputs_chars = Object.fromEntries(
            Object.entries(outputs).map(([name, text]) => [name, text.length])
        )

        // 5. One chat call answers.
        const facts = [
            `Question: ${question}`,
            ...Object.entries(outputs)
                .filter(([, text]) => text !== DECOY_RESULT)
                .map(([name, text]) => `## ${name}\n${text.trim()}`),
            `## Fields read from each failed job's log\n${JSON.stringify(job_fields, null, 2)}`,
        ].join('\n\n')
        const reply = await chat({
            credentials,
            model: CHAT_MODEL,
            messages: [
                { role: 'system', content: ANSWER_SYSTEM_PROMPT },
                { role: 'user', content: facts },
            ],
            signal: AbortSignal.timeout(TIMEOUT_MS),
        })
        step('final_llm')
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
        return finish(null, `System One run failed: ${String(caught)}`)
    }
}
