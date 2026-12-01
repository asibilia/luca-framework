import mapValues from 'lodash/mapValues'
import { z } from 'zod'

import { callWorkersAi, modelShortName } from './workers-ai-call'

import type { ClefCredentials } from '../jev/clef-client'

/**
 * Clairic on Workers AI: reads free text (`state`) into typed fields.
 * Body `{ model, state, fields: { <key>: { type, instructions? } } }`;
 * reply `result.answers.<key> = { type, value, p_null, confidence, span, … }`
 * and `result.usage.{ input_tokens, output_tokens }` (probed 2026-12-01).
 * `boolean` works as a field type. Unknown keys on a field are rejected.
 */

/** Above this `p_null`, a field reads as `null`, whatever Clairic guessed. */
export const CLAIRIC_NULL_BAR = 0.5

/** One field to fill. */
export const ClairicFieldSchema = z.object({
    type: z.enum([
        'text',
        'number',
        'boolean',
        'date',
        'time',
        'datetime',
        'duration',
        'estimate',
        'list',
    ]),
    instructions: z.string().optional(),
})

export type ClairicField = z.infer<typeof ClairicFieldSchema>

const AnswerSchema = z.object({
    value: z.unknown(),
    p_null: z.number().nullish().catch(null),
    confidence: z.number().nullish().catch(null),
})

const OutputSchema = z.object({
    answers: z.record(z.string(), z.unknown()),
    usage: z
        .object({
            input_tokens: z.number().catch(0),
            output_tokens: z.number().catch(0),
        })
        .catch({ input_tokens: 0, output_tokens: 0 }),
})

export type ClairicReply =
    | {
          ok: true
          /** Each field's value, or `null` when `p_null` is over the bar. */
          answers: Record<string, unknown>
          confidence: Record<string, number | null>
          input_tokens: number
          output_tokens: number
      }
    | { ok: false; error: string }

/** A field's value, `null` when Clairic thinks it is more likely absent. Pure. */
const readValue = (raw: unknown): unknown => {
    const parsed = AnswerSchema.safeParse(raw)
    if (!parsed.success) return null
    const { value, p_null } = parsed.data
    return (p_null ?? 0) > CLAIRIC_NULL_BAR ? null : (value ?? null)
}

const readConfidence = (raw: unknown): number | null => {
    const parsed = AnswerSchema.safeParse(raw)
    return parsed.success ? (parsed.data.confidence ?? null) : null
}

/**
 * Asks Clairic to fill `fields` from `state`. Never throws.
 *
 * @example
 * const reply = await askClairic({
 *     credentials, model: '@cf/cloudflare/clairic', state: log,
 *     fields: { failing_test: { type: 'text' } }, signal: AbortSignal.timeout(60_000),
 * })
 * if (reply.ok) console.log(reply.answers.failing_test)
 */
export const askClairic = async ({
    credentials,
    model,
    state,
    fields,
    signal,
}: {
    credentials: ClefCredentials
    model: string
    state: string
    fields: Record<string, ClairicField>
    signal: AbortSignal
}): Promise<ClairicReply> => {
    const reply = await callWorkersAi({
        credentials,
        model,
        body: { model: modelShortName(model), state, fields },
        signal,
    })
    if (!reply.ok) return reply
    const output = OutputSchema.safeParse(reply.result)
    if (!output.success) {
        return {
            ok: false,
            error: `${model} answered with no answers: ${z.prettifyError(output.error)}`,
        }
    }
    return {
        ok: true,
        answers: mapValues(output.data.answers, readValue),
        confidence: mapValues(output.data.answers, readConfidence),
        input_tokens: output.data.usage.input_tokens,
        output_tokens: output.data.usage.output_tokens,
    }
}
