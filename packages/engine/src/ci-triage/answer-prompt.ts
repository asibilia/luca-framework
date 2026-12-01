import { TriageAnswerSchema } from './triage-schemas'
import type { TriageAnswer } from './triage-schemas'

/** The chat model both pipelines use. */
export const CHAT_MODEL = '@cf/openai/gpt-oss-120b'

/**
 * The system prompt both pipelines share: the three verdicts, and the JSON
 * answer to end with.
 */
export const ANSWER_SYSTEM_PROMPT = `You triage red CI runs on pull requests. Decide why the run failed and what to do, with one verdict:

- "rerun": the failure is flaky or a one-off infrastructure blip, unrelated to the change (timing, clock, network, a service that was down). Rerunning the same commit should pass.
- "fix_code": the change or the repo's content must change. This includes a real test failure caused by the change, a lint or file-size check, a missing or invalid changeset, docs that a check requires.
- "fix_setup": the runner, toolchain, secrets, or CI configuration outside the PR must change (wrong tool version installed on a runner, a missing secret, a broken runner).

Be specific in "cause": name the failing check or test, the file, and the numbers or message from the log.

Your final answer must be only this JSON object, with no other text:
{"verdict": "rerun" | "fix_code" | "fix_setup", "cause": "<one or two sentences>", "evidence": ["<short quote or fact>", ...]}`

/** The first balanced `{…}` block in `text`, or `null`. Pure. */
const firstJsonBlock = (text: string): string | null => {
    const start = text.indexOf('{')
    if (start === -1) return null
    let depth = 0
    let inString = false
    for (let i = start; i < text.length; i += 1) {
        const char = text[i]
        if (inString) {
            if (char === '\\') i += 1
            else if (char === '"') inString = false
            continue
        }
        if (char === '"') inString = true
        else if (char === '{') depth += 1
        else if (char === '}') {
            depth -= 1
            if (depth === 0) return text.slice(start, i + 1)
        }
    }
    return null
}

/**
 * The answer in a model's reply: the first `{…}` block, parsed and checked
 * against `TriageAnswerSchema`; `null` when there is none or it is invalid.
 * Pure.
 *
 * @example
 * parseAnswer('Done. {"verdict":"rerun","cause":"flaky","evidence":[]}')
 * // { verdict: 'rerun', cause: 'flaky', evidence: [] }
 */
export const parseAnswer = (text: string | null): TriageAnswer | null => {
    const block = text === null ? null : firstJsonBlock(text)
    if (block === null) return null
    try {
        const parsed = TriageAnswerSchema.safeParse(JSON.parse(block))
        return parsed.success ? parsed.data : null
    } catch {
        return null
    }
}
