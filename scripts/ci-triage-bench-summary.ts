/**
 * The summary tables of the CI triage bench (#814): per pipeline, answers,
 * not-sure answers, errors, verdicts right (overall and per true verdict),
 * confident-wrong answers, time, LLM calls, tokens and cost; each step's
 * average time; for each `system_one_v3*` pipeline, its cutoff sweep and
 * Clef's top choice per case; and the v2 Clef cross-check's accuracy.
 * Native helpers, not lodash: the repo root does not depend on it.
 */
import { z } from 'zod'

import { CHAT_MODEL } from '../packages/engine/src/ci-triage/answer-prompt'
import { cutoffSweep } from '../packages/engine/src/ci-triage/clef-decide'
import { VerdictSchema } from '../packages/engine/src/ci-triage/triage-schemas'
import type {
    Pipeline,
    RunMetrics,
    Verdict,
} from '../packages/engine/src/ci-triage/triage-schemas'

/** One bench run: the metrics, the run number and the case's true verdict. */
export type BenchResult = RunMetrics & {
    run: number
    truth_verdict: Verdict
    verdict_right: boolean | null
}

const TokensSchema = z.record(
    z.string(),
    z.object({ input: z.number(), output: z.number() })
)
const TimingSchema = z.record(z.string(), z.number())
const ClefCheckSchema = z.object({
    choice: z.string().nullish(),
    probabilities: z.record(z.string(), z.number()).nullish(),
})

const sum = (values: number[]): number =>
    values.reduce((total, value) => total + value, 0)

const uniq = <T>(values: T[]): T[] => [...new Set(values)]

const median = (values: number[]): number => {
    const sorted = values.toSorted((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    if (sorted.length === 0) return 0
    return sorted.length % 2 === 1
        ? (sorted[mid] ?? 0)
        : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2
}

const avg = (values: number[]): number =>
    values.length === 0 ? 0 : sum(values) / values.length

const chatTokens = (result: BenchResult): number => {
    const parsed = TokensSchema.safeParse(result.trace?.tokens_by_model)
    const chat = parsed.success ? parsed.data[CHAT_MODEL] : undefined
    return chat === undefined ? 0 : chat.input + chat.output
}

const right = (results: BenchResult[]): string =>
    `${results.filter((r) => r.verdict_right === true).length} / ${results.length}`

const table = (header: string[], rows: string[][]): string =>
    [
        `| ${header.join(' | ')} |`,
        `|${header.map(() => '---').join('|')}|`,
        ...rows.map((row) => `| ${row.join(' | ')} |`),
    ].join('\n')

/** The per-pipeline summary table. Pure. */
const pipelineTable = ({
    results,
    pipelines,
}: {
    results: BenchResult[]
    pipelines: Pipeline[]
}): string => {
    const of = (pipeline: Pipeline) =>
        results.filter((r) => r.pipeline === pipeline)
    const line = (
        label: string,
        value: (runs: BenchResult[]) => string
    ): string[] => [label, ...pipelines.map((p) => value(of(p)))]
    return table(
        ['', ...pipelines],
        [
            line(
                'Answered',
                (runs) =>
                    `${runs.filter((r) => r.answer !== null && r.answer.verdict !== 'not_sure').length} / ${runs.length}`
            ),
            line(
                'Not sure',
                (runs) =>
                    `${runs.filter((r) => r.answer?.verdict === 'not_sure').length}`
            ),
            line(
                'Errors',
                (runs) => `${runs.filter((r) => r.answer === null).length}`
            ),
            line('Verdict right', right),
            line(
                'Confident-wrong',
                (runs) =>
                    `${runs.filter((r) => r.verdict_right === false).length}`
            ),
            ...VerdictSchema.options.map((verdict) =>
                line(`Verdict right on ${verdict} cases`, (runs) =>
                    right(runs.filter((r) => r.truth_verdict === verdict))
                )
            ),
            line('Avg ms', (runs) => avg(runs.map((r) => r.ms)).toFixed(0)),
            line('Median ms', (runs) =>
                median(runs.map((r) => r.ms)).toFixed(0)
            ),
            line('Avg LLM calls', (runs) =>
                avg(runs.map((r) => r.llm_calls)).toFixed(2)
            ),
            line('Avg LLM tokens', (runs) =>
                avg(runs.map(chatTokens)).toFixed(0)
            ),
            line('Avg all-model tokens', (runs) =>
                avg(runs.map((r) => r.input_tokens + r.output_tokens)).toFixed(
                    0
                )
            ),
            line(
                'Avg cost',
                (runs) => `$${avg(runs.map((r) => r.cost_usd)).toFixed(5)}`
            ),
        ]
    )
}

/** Each step's average wall time, per pipeline that records them. Pure. */
const timingTable = (results: BenchResult[]): string => {
    const timed = results
        .map((r) => ({ r, timing: TimingSchema.safeParse(r.trace?.timing_ms) }))
        .filter(({ timing }) => timing.success)
    const pipelines = uniq(timed.map(({ r }) => r.pipeline))
    return pipelines
        .map((pipeline) => {
            const timings = timed
                .filter(({ r }) => r.pipeline === pipeline)
                .map(({ timing }) => (timing.success ? timing.data : {}))
            const steps = uniq(timings.flatMap((t) => Object.keys(t)))
            return `${pipeline} step times (avg ms, ${timings.length} runs):\n${table(
                steps,
                [
                    steps.map((step) =>
                        avg(timings.map((t) => t[step] ?? 0)).toFixed(0)
                    ),
                ]
            )}`
        })
        .join('\n\n')
}

/** A v3 run's Clef answer, when it has one. Pure. */
const decided = (r: BenchResult) =>
    r.answer !== null && 'confidence' in r.answer ? r.answer : null

/** Each v3 pipeline's tally at each cutoff, from recorded probabilities. Pure. */
const sweepTables = (results: BenchResult[]): string[] =>
    uniq(results.map((r) => r.pipeline))
        .filter((pipeline) => pipeline.startsWith('system_one_v3'))
        .map((pipeline) => {
            const runs = results
                .filter((r) => r.pipeline === pipeline)
                .flatMap((r) => {
                    const answer = decided(r)
                    return answer === null
                        ? []
                        : [
                              {
                                  probabilities: answer.probabilities,
                                  truth: r.truth_verdict,
                              },
                          ]
                })
            const rows = cutoffSweep({ runs }).map((tally) => [
                tally.cutoff.toFixed(2),
                `${tally.answered} / ${tally.runs}`,
                `${tally.right}`,
                `${tally.confident_wrong}`,
                `${tally.not_sure}`,
            ])
            return `${pipeline} cutoff sweep (from recorded probabilities, ${runs.length} runs with a Clef answer):\n${table(
                ['cutoff', 'answered', 'right', 'confident-wrong', 'not sure'],
                rows
            )}`
        })

/** Clef's top choice and probability per case and run, per v3 pipeline. Pure. */
const clefDecisionTable = (results: BenchResult[]): string => {
    const pipelines = uniq(results.map((r) => r.pipeline)).filter((p) =>
        p.startsWith('system_one_v3')
    )
    if (pipelines.length === 0) return ''
    const cases = uniq(results.map((r) => r.case_id))
    const cell = (case_id: string, pipeline: Pipeline): string =>
        results
            .filter((r) => r.case_id === case_id && r.pipeline === pipeline)
            .map((r) => {
                const top = decided(r)?.top2[0]
                return top === undefined
                    ? 'error'
                    : `${top.verdict} ${top.p.toFixed(2)}${top.verdict === r.truth_verdict ? '' : ' (wrong)'}`
            })
            .join(', ')
    return `Clef's top choice per case, per run:\n${table(
        ['case', 'truth', ...pipelines],
        cases.map((case_id) => [
            case_id,
            results.find((r) => r.case_id === case_id)?.truth_verdict ?? '',
            ...pipelines.map((p) => cell(case_id, p)),
        ])
    )}`
}

/** Clef's cross-check against the truth and against the LLM. Pure. */
const clefTable = (results: BenchResult[]): string => {
    const checked = results.flatMap((r) => {
        const check = ClefCheckSchema.safeParse(r.trace?.clef_check)
        const choice = check.success ? check.data.choice : null
        return typeof choice === 'string' ? [{ r, choice }] : []
    })
    if (checked.length === 0) return 'Clef cross-check: no runs.'
    const rows = VerdictSchema.options.map((verdict) => {
        const mine = checked.filter(({ r }) => r.truth_verdict === verdict)
        return [
            verdict,
            `${mine.filter(({ r, choice }) => choice === r.truth_verdict).length} / ${mine.length}`,
        ]
    })
    const agree = checked.filter(
        ({ r, choice }) => choice === r.answer?.verdict
    )
    return `Clef cross-check (${checked.length} runs):\n${table(
        ['true verdict', 'Clef right'],
        [
            ...rows,
            [
                'all',
                `${checked.filter(({ r, choice }) => choice === r.truth_verdict).length} / ${checked.length}`,
            ],
            ['agrees with the LLM', `${agree.length} / ${checked.length}`],
        ]
    )}`
}

/**
 * The bench's summary: the per-pipeline table, step times, and Clef's
 * cross-check. Pure.
 *
 * @example
 * console.log(benchSummary({ results, pipelines: ['system_one_v2'] }))
 */
export const benchSummary = ({
    results,
    pipelines,
}: {
    results: BenchResult[]
    pipelines: Pipeline[]
}): string =>
    [
        pipelineTable({ results, pipelines }),
        timingTable(results),
        ...sweepTables(results),
        clefDecisionTable(results),
        clefTable(results),
        `Total cost: $${sum(results.map((r) => r.cost_usd)).toFixed(4)}`,
    ]
        .filter((part) => part !== '')
        .join('\n\n')
