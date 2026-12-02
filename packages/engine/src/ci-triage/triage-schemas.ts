import { z } from 'zod'

/**
 * Shapes for `luca ci-triage` (#814): the red run to triage, Clef's
 * three-way choice, the two-step answer, and what one triage cost.
 */

/**
 * The three choices Clef is asked between: `rerun` (flaky or a one-off
 * infra blip), `fix_code` (the change or repo content must change),
 * `fix_setup` (runner, toolchain, secrets or CI config outside the PR must
 * change). The two-step answer merges the last two into `fix`.
 */
export const VerdictSchema = z.enum(['rerun', 'fix_code', 'fix_setup'])

export type Verdict = z.infer<typeof VerdictSchema>

/** What started the run: a pull request, or a push (often the merge). */
export const RunEventSchema = z.enum(['pull_request', 'push'])

export type RunEvent = z.infer<typeof RunEventSchema>

/** One red run to triage: what `luca ci-triage` builds. */
export const TriageTargetSchema = z.object({
    id: z.string().min(1),
    /** `owner/name`. */
    repo: z.string().regex(/^[^/\s]+\/[^/\s]+$/),
    /** The PR the run belongs to (for a push run, the PR it came from); 0 for a direct push with no PR. */
    pr: z.number().int().nonnegative(),
    /** The full commit the run tested (not the PR's current head). */
    sha: z.string().regex(/^[0-9a-f]{40}$/),
    run_id: z.number().int().positive(),
    /**
     * The attempt to triage. Tools read this attempt's jobs and log, and
     * never report a later one (a run may have been rerun green since).
     */
    attempt: z.number().int().positive().default(1),
    event: RunEventSchema.default('pull_request'),
})

export type TriageTarget = z.infer<typeof TriageTargetSchema>

/** Step 1's answer: rerun, fix, or `not_sure` below the cutoff. */
export const DecisionSchema = z.enum(['rerun', 'fix', 'not_sure'])

export type Decision = z.infer<typeof DecisionSchema>

/** Step 2's hint, only for `fix`: where the fix likely is, and Clef's share for it. */
export const FixHintSchema = z.object({
    kind: z.enum(['code', 'setup']),
    p: z.number(),
})

export type FixHint = z.infer<typeof FixHintSchema>

/** Clef's probability of each of the three choices; one Clef left out is 0. */
export const VerdictProbabilitiesSchema = z.object({
    rerun: z.number(),
    fix_code: z.number(),
    fix_setup: z.number(),
})

export type VerdictProbabilities = z.infer<typeof VerdictProbabilitiesSchema>

/**
 * `luca ci-triage`'s two-step answer. Clef decides `decision` (rerun or
 * fix, `not_sure` below `cutoff`); `hint` is only a hint, for `fix`. For
 * rerun and fix, one LLM call wrote `cause` and `evidence` and could not
 * change the decision. For `not_sure`, no LLM was called, `cause` is a line
 * built in code from Clairic's facts, and `facts` and `signals` are here for
 * the human who decides.
 */
export const CiTriageAnswerSchema = z.object({
    decision: DecisionSchema,
    decided_by: z.literal('clef'),
    /** The larger of `p_rerun` and `p_fix`. */
    confidence: z.number(),
    p_rerun: z.number(),
    /** `fix_code` + `fix_setup`. */
    p_fix: z.number(),
    hint: FixHintSchema.nullable(),
    /** Clef's three-way probabilities. */
    probabilities: VerdictProbabilitiesSchema,
    cutoff: z.number(),
    clef_model: z.string(),
    cause: z.string(),
    evidence: z.array(z.string()),
    facts: z.record(z.string(), z.unknown()).optional(),
    signals: z.record(z.string(), z.unknown()).optional(),
})

export type CiTriageAnswer = z.infer<typeof CiTriageAnswerSchema>

/** What one triage did and cost. `error` is set when it failed. */
export const CiTriageResultSchema = z.object({
    ms: z.number(),
    /** Calls to the chat LLM only. */
    llm_calls: z.number().int(),
    /** Calls per model id, chat LLM and Clef/Clairic alike. */
    model_calls: z.record(z.string(), z.number().int()),
    input_tokens: z.number().int(),
    output_tokens: z.number().int(),
    cost_usd: z.number(),
    answer: CiTriageAnswerSchema.nullable(),
    error: z.string().nullable(),
    /** What the run did: Clairic's inputs and facts, the signals, step times. */
    trace: z.record(z.string(), z.unknown()).optional(),
})

export type CiTriageResult = z.infer<typeof CiTriageResultSchema>

/**
 * The question asked about a run: about the PR for a `pull_request` run,
 * about the commit for a `push` run. Clairic fills the tool inputs from it.
 * Pure.
 */
export const triageQuestion = ({ kase }: { kase: TriageTarget }): string =>
    kase.event === 'push'
        ? `CI run ${kase.run_id} on ${kase.repo} at commit ${kase.sha} ${kase.pr > 0 ? `(from PR #${kase.pr}) ` : ''}failed. Why, and should I rerun it, fix the code, or fix the CI setup?`
        : `CI is red on ${kase.repo} PR #${kase.pr} at commit ${kase.sha} (run ${kase.run_id}). Why did it fail, and should I rerun it, fix the code, or fix the CI setup?`
