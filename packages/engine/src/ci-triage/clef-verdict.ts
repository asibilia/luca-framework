import { z } from 'zod'

import type { createMeter } from './cost'
import { TIMEOUT_MS } from './triage-facts'
import { VerdictSchema } from './triage-schemas'

import type { ClefCredentials } from '../jev/clef-client'
import { createClefClient } from '../jev/clef-client'

/**
 * Clef's `choice` of verdict (rerun / fix_code / fix_setup) from the facts
 * and signals of `triage-facts.ts` (#814). `luca ci-triage` decides with it
 * (`two-step-decide.ts` merges fix_code and fix_setup into fix).
 */

/** The most characters of facts and signals Clef's state gets. */
const CLEF_STATE_CHARS = 12_000

/**
 * The question's wording, unchanged since round 2 of #814: the 0.74 cutoff
 * was read off it, and round 3's holdout validated it as is. Don't change it
 * without a new holdout.
 */
export const CLEF_VERDICT_INSTRUCTIONS =
    'What should the developer do about this red CI run? rerun: a flaky test or a one-off infrastructure blip, a rerun of the same commit should pass. fix_code: the change or the repo content must change (a real test failure, a lint check, a changeset). fix_setup: the runner, toolchain, secrets or repo settings must change.'

const ClefRawChoiceSchema = z.object({
    choice: z.string().nullish(),
    probabilities: z.record(z.string(), z.number()).nullish(),
    confidence: z.number().nullish(),
})

/** Clef's answer, or why there is none. */
export type ClefVerdict =
    | {
          choice: string | null
          probabilities: Record<string, number> | null
          confidence: number | null
      }
    | { error: string }

/**
 * Asks `model` (`@cf/cloudflare/clef` or `@cf/cloudflare/clef-flash`) to
 * choose a verdict from `facts` (cut to 12,000 characters). Clef reports
 * no usage, so its input tokens are estimated at 4 characters a token, as
 * in round 1, and metered. Never throws.
 *
 * @example
 * const clef = await askClefVerdict({ credentials, facts, meter, model: '@cf/cloudflare/clef' })
 * if (!('error' in clef)) console.log(clef.probabilities)
 */
export const askClefVerdict = async ({
    credentials,
    facts,
    meter,
    model,
}: {
    credentials: ClefCredentials
    facts: string
    meter: ReturnType<typeof createMeter>
    model: string
}): Promise<ClefVerdict> => {
    const request = {
        state: { facts: facts.slice(0, CLEF_STATE_CHARS) },
        questions: {
            verdict: {
                type: 'choice' as const,
                instructions: CLEF_VERDICT_INSTRUCTIONS,
                criteria: Object.fromEntries(
                    VerdictSchema.options.map((verdict) => [verdict, null])
                ),
            },
        },
    }
    const clef = createClefClient({ credentials, model })
    const reply = await clef.ask({
        request,
        signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    meter.add({
        model,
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
