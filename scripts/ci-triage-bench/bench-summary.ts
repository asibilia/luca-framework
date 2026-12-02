/**
 * The summary tables of the CI triage bench (#814): per pipeline, answers,
 * not-sure answers, errors, answers right (overall and per true verdict;
 * `system_one_v3*` on its two-step rerun / fix decision), confident-wrong
 * answers, time, LLM calls, tokens and cost; each step's average time; for
 * each `system_one_v3*` pipeline, its three-way and hint accuracy, its
 * cutoff sweeps and Clef's answer per case; and the v2 Clef cross-check's
 * accuracy. Native helpers, not lodash: the repo root does not depend on it.
 */
import { z } from 'zod'

import type { Pipeline, RunMetrics } from './bench-schemas'
import {
    cutoffSweep,
    decideThreeWay,
    hintRight,
    scoreAnswer,
} from './bench-scoring'

import { VerdictSchema } from '../../packages/engine/src/ci-triage/triage-schemas'
import type { Verdict } from '../../packages/engine/src/ci-triage/triage-schemas'
import { CHAT_MODEL } from '../../packages/engine/src/ci-triage/writer-prompt'

/**
 * One bench run: the metrics, the run number, the case's true verdict, and
 * whether the answer was right (`null` for not sure or an error). For
 * `system_one_v3*`, `verdict_right` scores the two-step decision;
 * `three_way_right` scores round 3's three-way verdict from the same
 * probabilities and cutoff; `hint_right` scores a fix's hint on a fix case.
 */
export type BenchResult = RunMetrics & {
    run: number
    truth_verdict: Verdict
    verdict_right: boolean | null
    three_way_right: boolean | null
    hint_right: boolean | null
}

type Answer = NonNullable<RunMetrics['answer']>

/**
 * An answer in a word: the decision (with a fix's hint) for the two-step
 * answer, the verdict for a three-way one. Pure.
 *
 * @example
 * answerLabel(answer) // 'fix (hint code 0.88)'
 */
export const answerLabel = (answer: Answer): string =>
    'decision' in answer
        ? answer.hint === null
            ? answer.decision
            : `${answer.decision} (hint ${answer.hint.kind} ${answer.hint.p.toFixed(2)})`
        : answer.verdict

/** A score as right / wrong, `null` for not sure. Pure. */
const asRight = (score: ReturnType<typeof scoreAnswer>): boolean | null =>
    score === 'not_sure' ? null : score === 'right'

/**
 * One run's metrics, scored against the case's `truth`. Pure.
 *
 * @example
 * benchResult({ metrics, run: 1, truth: 'fix_code' }).verdict_right // true
 */
export const benchResult = ({
    metrics,
    run,
    truth,
}: {
    metrics: RunMetrics
    run: number
    truth: Verdict
}): BenchResult => {
    const answer = metrics.answer
    const two_step = answer !== null && 'decision' in answer ? answer : null
    return {
        ...metrics,
        run,
        truth_verdict: truth,
        verdict_right:
            answer === null
                ? null
                : asRight(
                      scoreAnswer({
                          answer:
                              'decision' in answer
                                  ? answer.decision
                                  : answer.verdict,
                          truth,
                      })
                  ),
        three_way_right:
            two_step === null
                ? null
                : asRight(
                      scoreAnswer({
                          answer: decideThreeWay({
                              probabilities: two_step.probabilities,
                              cutoff: two_step.cutoff,
                          }).verdict,
                          truth,
                      })
                  ),
        hint_right:
            two_step === null
                ? null
                : hintRight({ hint: two_step.hint, truth }),
    }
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

/** Whether a run answered not sure. Pure. */
const notSure = (r: BenchResult): boolean =>
    r.answer !== null && answerLabel(r.answer) === 'not_sure'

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
                    `${runs.filter((r) => r.answer !== null && !notSure(r)).length} / ${runs.length}`
            ),
            line('Not sure', (runs) => `${runs.filter(notSure).length}`),
            line(
                'Errors',
                (runs) => `${runs.filter((r) => r.answer === null).length}`
            ),
            line('Right (v3: rerun / fix)', right),
            line(
                'Confident-wrong',
                (runs) =>
                    `${runs.filter((r) => r.verdict_right === false).length}`
            ),
            ...VerdictSchema.options.map((verdict) =>
                line(`Right on ${verdict} cases`, (runs) =>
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

/** A v3 run's two-step answer, when it has one. Pure. */
const decided = (r: BenchResult) =>
    r.answer !== null && 'decision' in r.answer ? r.answer : null

/** The `system_one_v3*` pipelines among the results. Pure. */
const v3Pipelines = (results: BenchResult[]): Pipeline[] =>
    uniq(results.map((r) => r.pipeline)).filter((p) =>
        p.startsWith('system_one_v3')
    )

/** Right / confident-wrong / not sure of one score field. Pure. */
const tally = (
    runs: BenchResult[],
    field: 'verdict_right' | 'three_way_right' | 'hint_right'
): string =>
    `${runs.filter((r) => r[field] === true).length} / ${runs.filter((r) => r[field] === false).length} / ${runs.filter((r) => r[field] === null).length}`

/**
 * Per v3 pipeline: the two-step decision, round 3's three-way verdict from
 * the same probabilities, and the hint, each as right / wrong / unscored.
 * Pure.
 */
const v3Table = (results: BenchResult[]): string => {
    const pipelines = v3Pipelines(results)
    if (pipelines.length === 0) return ''
    const of = (pipeline: Pipeline) =>
        results.filter((r) => r.pipeline === pipeline && decided(r) !== null)
    return `v3 answers (right / confident-wrong / not sure or unscored):\n${table(
        ['', ...pipelines],
        [
            [
                'Two-step decision (rerun / fix)',
                ...pipelines.map((p) => tally(of(p), 'verdict_right')),
            ],
            [
                'Three-way verdict (round 3)',
                ...pipelines.map((p) => tally(of(p), 'three_way_right')),
            ],
            [
                'Hint (fix decisions on fix cases)',
                ...pipelines.map((p) => tally(of(p), 'hint_right')),
            ],
        ]
    )}`
}

/** Each v3 pipeline's tally at each cutoff, from recorded probabilities, per rule. Pure. */
const sweepTables = (results: BenchResult[]): string[] =>
    v3Pipelines(results).flatMap((pipeline) =>
        (['two_step', 'three_way'] as const).map((rule) => {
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
            const rows = cutoffSweep({ runs, rule }).map((tally) => [
                tally.cutoff.toFixed(2),
                `${tally.answered} / ${tally.runs}`,
                `${tally.right}`,
                `${tally.confident_wrong}`,
                `${tally.not_sure}`,
            ])
            return `${pipeline} ${rule === 'two_step' ? 'two-step (rerun / fix)' : 'three-way'} cutoff sweep (from recorded probabilities, ${runs.length} runs with a Clef answer):\n${table(
                ['cutoff', 'answered', 'right', 'confident-wrong', 'not sure'],
                rows
            )}`
        })
    )

/** Clef's decision and three-way top choice per case and run, per v3 pipeline. Pure. */
const clefDecisionTable = (results: BenchResult[]): string => {
    const pipelines = v3Pipelines(results)
    if (pipelines.length === 0) return ''
    const cases = uniq(results.map((r) => r.case_id))
    const cell = (case_id: string, pipeline: Pipeline): string =>
        results
            .filter((r) => r.case_id === case_id && r.pipeline === pipeline)
            .map((r) => {
                const answer = decided(r)
                if (answer === null) return 'error'
                const top = decideThreeWay({
                    probabilities: answer.probabilities,
                    cutoff: 0,
                }).top2[0]
                const mark = r.verdict_right === false ? ' (wrong)' : ''
                return `${answerLabel(answer)} ${answer.confidence.toFixed(2)}${mark}; top ${top?.verdict ?? '-'} ${top?.p.toFixed(2) ?? ''}`
            })
            .join(', ')
    return `Clef's decision and three-way top choice per case, per run:\n${table(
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
        ({ r, choice }) => r.answer !== null && choice === answerLabel(r.answer)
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
 * The bench's summary: the per-pipeline table, step times, the v3 tables,
 * and Clef's cross-check. Pure.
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
        v3Table(results),
        ...sweepTables(results),
        clefDecisionTable(results),
        clefTable(results),
        `Total cost: $${sum(results.map((r) => r.cost_usd)).toFixed(4)}`,
    ]
        .filter((part) => part !== '')
        .join('\n\n')
