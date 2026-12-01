import { z } from 'zod'

import type { Verdict } from './triage-schemas'

/**
 * The writer prompt of `system_one_v3` (#814). Clef has already decided the
 * verdict; the LLM only explains it, with a cause and evidence. Its JSON
 * schema has no verdict field, so it cannot change the verdict.
 */

/** What each verdict means, as round 2's answer prompt says it. */
const VERDICT_MEANING: Record<Verdict, string> = {
    rerun: 'the failure is flaky or a one-off infrastructure blip, unrelated to the change. Rerunning the same commit should pass.',
    fix_code:
        "the change or the repo's content must change (a real test failure caused by the change, a lint or file-size check, a missing or invalid changeset, docs that a check requires).",
    fix_setup:
        'the runner, toolchain, secrets, or CI or repo settings outside the change must change. A rerun alone would fail the same way.',
}

/**
 * The system prompt for a decided `verdict`. Pure.
 *
 * @example
 * writerSystemPrompt({ verdict: 'rerun' }) // 'You explain red CI runs. The verdict is decided: "rerun" …'
 */
export const writerSystemPrompt = ({ verdict }: { verdict: Verdict }): string =>
    `You explain red CI runs. The verdict is decided: "${verdict}", meaning ${VERDICT_MEANING[verdict]} Do not question or change it.

You get facts read from each failed job's log, and a "signals" block computed by plain code. Write:
- "cause": one or two sentences on why the run failed, consistent with the verdict. Be specific: name the failing step, check or test, the file, and the numbers or message from the log.
- "evidence": short quotes or facts from the input that support the verdict.

Answer with only this JSON object:
{"cause": "<one or two sentences>", "evidence": ["<short quote or fact>", ...]}`

/** `response_format` for the writer call: a strict JSON schema with no verdict. */
export const WRITER_RESPONSE_FORMAT = {
    type: 'json_schema',
    json_schema: {
        name: 'ci_triage_explanation',
        strict: true,
        schema: {
            type: 'object',
            properties: {
                cause: { type: 'string' },
                evidence: { type: 'array', items: { type: 'string' } },
            },
            required: ['cause', 'evidence'],
            additionalProperties: false,
        },
    },
}

const ExplanationSchema = z.object({
    cause: z.string().min(1),
    evidence: z.array(z.string()).catch([]),
})

export type Explanation = z.infer<typeof ExplanationSchema>

/**
 * The writer's `{ cause, evidence }` (the outermost `{…}` of the reply), or
 * `null` when there is none. A `verdict` key, if the model adds one, is dropped. Pure.
 *
 * @example
 * parseExplanation('{"cause":"a 504 from npm","evidence":["504"]}') // { cause: 'a 504 from npm', evidence: ['504'] }
 */
export const parseExplanation = (text: string | null): Explanation | null => {
    const start = text?.indexOf('{') ?? -1
    const end = text?.lastIndexOf('}') ?? -1
    if (text === null || start === -1 || end < start) return null
    try {
        const parsed = ExplanationSchema.safeParse(
            JSON.parse(text.slice(start, end + 1))
        )
        return parsed.success ? parsed.data : null
    } catch {
        return null
    }
}
