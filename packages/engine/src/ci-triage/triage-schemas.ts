import { z } from 'zod'

import rawCases from './cases.json'

/**
 * Shapes for the CI triage POC (#814): the hand-labeled cases, the answer
 * both pipelines give, and what one run of a pipeline costs.
 */

/**
 * What to do about a red run: `rerun` (flaky or a one-off infra blip),
 * `fix_code` (the change or repo content must change), `fix_setup` (runner,
 * toolchain, secrets or CI config outside the PR must change).
 */
export const VerdictSchema = z.enum(['rerun', 'fix_code', 'fix_setup'])

export type Verdict = z.infer<typeof VerdictSchema>

/** One red run to triage, with its hand-written label. */
export const TriageCaseSchema = z.object({
    id: z.string().min(1),
    /** `owner/name`. */
    repo: z.string().regex(/^[^/\s]+\/[^/\s]+$/),
    pr: z.number().int().positive(),
    /** The full commit the run tested (not the PR's current head). */
    sha: z.string().regex(/^[0-9a-f]{40}$/),
    run_id: z.number().int().positive(),
    truth: z.object({ verdict: VerdictSchema, cause: z.string().min(1) }),
})

export type TriageCase = z.infer<typeof TriageCaseSchema>

/** A pipeline's answer. */
export const TriageAnswerSchema = z.object({
    verdict: VerdictSchema,
    cause: z.string().min(1),
    evidence: z.array(z.string()).catch([]),
})

export type TriageAnswer = z.infer<typeof TriageAnswerSchema>

export const PipelineSchema = z.enum(['all_llm', 'system_one'])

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
    answer: TriageAnswerSchema.nullable(),
    error: z.string().nullable(),
    /** What the run did: tools called, Clef's picks, Clairic's fields. */
    trace: z.record(z.string(), z.unknown()).optional(),
})

export type RunMetrics = z.infer<typeof RunMetricsSchema>

/**
 * The cases in `cases.json`. Throws when the file does not parse: it is
 * checked-in data, so a bad edit should stop the bench at once.
 */
export const loadCases = (): TriageCase[] => {
    const parsed = z.array(TriageCaseSchema).safeParse(rawCases)
    if (!parsed.success) {
        throw new Error(
            `cases.json is invalid: ${z.prettifyError(parsed.error)}`
        )
    }
    return parsed.data
}

/** The question both pipelines answer for a case. Pure. */
export const triageQuestion = ({ kase }: { kase: TriageCase }): string =>
    `CI is red on ${kase.repo} PR #${kase.pr} at commit ${kase.sha} (run ${kase.run_id}). Why did it fail, and should I rerun it, fix the code, or fix the CI setup?`
