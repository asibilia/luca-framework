import { z } from 'zod'

import rawCases from './cases.json'

import {
    CiTriageAnswerSchema,
    TriageTargetSchema,
    VerdictSchema,
} from '../../packages/engine/src/ci-triage/triage-schemas'
import type {
    CiTriageResult,
    TriageTarget,
} from '../../packages/engine/src/ci-triage/triage-schemas'

/**
 * Shapes for the CI triage bench (#814): the hand-labeled cases, the
 * three-way answer the older pipelines give, and what one run of a
 * pipeline costs.
 */

/** One red run to triage, with its hand-written label. */
export const TriageCaseSchema = TriageTargetSchema.extend({
    truth: z.object({ verdict: VerdictSchema, cause: z.string().min(1) }),
})

export type TriageCase = z.infer<typeof TriageCaseSchema>

/** The three-way answer of the all-LLM, System One and v2 pipelines. */
export const TriageAnswerSchema = z.object({
    verdict: VerdictSchema,
    cause: z.string().min(1),
    evidence: z.array(z.string()).catch([]),
})

export type TriageAnswer = z.infer<typeof TriageAnswerSchema>

/**
 * The pipelines the bench races. `system_one_v3` is what `luca ci-triage`
 * ships (full Clef, two-step answer); `system_one_v3_flash` is the same on
 * clef-flash.
 */
export const PipelineSchema = z.enum([
    'all_llm',
    'system_one',
    'system_one_v2',
    'system_one_v3',
    'system_one_v3_flash',
])

export type Pipeline = z.infer<typeof PipelineSchema>

/** One pipeline run on one case. `error` is set when the run failed. */
export const RunMetricsSchema = z.object({
    pipeline: PipelineSchema,
    case_id: z.string(),
    ms: z.number(),
    /** Calls to the chat LLM only. */
    llm_calls: z.number().int(),
    /** Calls per model id, chat LLM and Clef/Clairic alike. */
    model_calls: z.record(z.string(), z.number().int()),
    input_tokens: z.number().int(),
    output_tokens: z.number().int(),
    cost_usd: z.number(),
    answer: z.union([CiTriageAnswerSchema, TriageAnswerSchema]).nullable(),
    error: z.string().nullable(),
    /** What the run did: tools called, Clef's picks, Clairic's fields. */
    trace: z.record(z.string(), z.unknown()).optional(),
})

export type RunMetrics = z.infer<typeof RunMetricsSchema>

/**
 * A `luca ci-triage` result as one bench run of `pipeline` on `kase`. Pure.
 *
 * @example
 * toRunMetrics({ pipeline: 'system_one_v3', kase, result }).case_id // 'luca-795'
 */
export const toRunMetrics = ({
    pipeline,
    kase,
    result,
}: {
    pipeline: Pipeline
    kase: TriageTarget
    result: CiTriageResult
}): RunMetrics => ({ pipeline, case_id: kase.id, ...result })

/**
 * Hand-labeled cases from `raw` (a cases file's parsed JSON). Throws when
 * it does not parse, naming `source`: it is data the bench was pointed at,
 * so a bad edit should stop the bench at once.
 *
 * @example
 * parseCases({ raw: JSON.parse(text), source: 'holdout.json' })
 */
export const parseCases = ({
    raw,
    source,
}: {
    raw: unknown
    source: string
}): TriageCase[] => {
    const parsed = z.array(TriageCaseSchema).safeParse(raw)
    if (!parsed.success) {
        throw new Error(
            `${source} is invalid: ${z.prettifyError(parsed.error)}`
        )
    }
    return parsed.data
}

/** The cases in the bench's `cases.json` (the tuning set). Throws when invalid. */
export const loadCases = (): TriageCase[] =>
    parseCases({ raw: rawCases, source: 'cases.json' })
