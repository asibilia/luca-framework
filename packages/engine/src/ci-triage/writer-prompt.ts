import { z } from 'zod'

import type { FixHint } from './triage-schemas'

/**
 * The writer of `luca ci-triage` (#814). Clef has already decided rerun or
 * fix; the LLM only explains it, with a cause and evidence. Its JSON schema
 * has no decision field, so it cannot change the decision.
 */

/** The chat model that writes the cause and evidence. */
export const CHAT_MODEL = '@cf/openai/gpt-oss-120b'

/** What each decision means. */
const DECISION_MEANING: Record<'rerun' | 'fix', string> = {
    rerun: 'the failure is flaky or a one-off infrastructure blip, unrelated to the change. Rerunning the same commit should pass.',
    fix: 'a rerun of the same commit would fail the same way: something must change, either in the repo (the change, a test, a lint or file-size check, a changeset, a workflow file) or in the CI setup outside it (runner, toolchain, secrets, repo settings).',
}

/** Where a hint says the fix likely is. */
const HINT_MEANING: Record<FixHint['kind'], string> = {
    code: 'a file in the repo must change',
    setup: 'the CI setup outside the repo (runner, toolchain, secrets, repo settings) must change',
}

/**
 * How a hint reads to a person or the writer: "code 0.88". Pure.
 *
 * @example
 * hintText({ kind: 'setup', p: 0.714 }) // 'setup 0.71'
 */
export const hintText = (hint: FixHint): string =>
    `${hint.kind} ${hint.p.toFixed(2)}`

/**
 * The system prompt for a decided `decision`, with step 2's `hint` for a
 * `fix`. Pure.
 *
 * @example
 * writerSystemPrompt({ decision: 'rerun', hint: null }) // 'You explain red CI runs. The decision is made: "rerun" …'
 */
export const writerSystemPrompt = ({
    decision,
    hint,
}: {
    decision: 'rerun' | 'fix'
    hint: FixHint | null
}): string => {
    const hintLine =
        decision === 'fix' && hint !== null
            ? `\n\nA hint, not a decision: the fix is likely "${hint.kind}" (${hint.p.toFixed(2)}): ${HINT_MEANING[hint.kind]}. Say where the fix likely is only as far as the facts support it.`
            : ''
    return `You explain red CI runs. The decision is made: "${decision}", meaning ${DECISION_MEANING[decision]} Do not question or change it.${hintLine}

You get facts read from each failed job's log, and a "signals" block computed by plain code. Write:
- "cause": one or two sentences on why the run failed, consistent with the decision. Be specific: name the failing step, check or test, the file, and the numbers or message from the log.
- "evidence": short quotes or facts from the input that support the decision.

Answer with only this JSON object:
{"cause": "<one or two sentences>", "evidence": ["<short quote or fact>", ...]}`
}

/** `response_format` for the writer call: a strict JSON schema with no decision. */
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
 * `null` when there is none. Any other key the model adds is dropped. Pure.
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
