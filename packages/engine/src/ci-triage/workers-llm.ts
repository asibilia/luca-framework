import { z } from 'zod'

import { callWorkersAi } from './workers-ai-call'

import type { ClefCredentials } from '../jev/clef-client'

/**
 * A chat model with tool calls on Workers AI, OpenAI style. Probed
 * 2026-12-01 with `@cf/openai/gpt-oss-120b` and one tool: the reply is
 * `result.choices[0].message = { role, content: null, tool_calls: [{ id,
 * type: 'function', function: { name, arguments: '<JSON string>' } }],
 * reasoning }` with `finish_reason: 'tool_calls'`, and usage in
 * `result.usage.{ prompt_tokens, completion_tokens }`. Older Workers AI
 * models answer `result.response` and `result.tool_calls: [{ name,
 * arguments }]`; both read.
 */

/**
 * The default output cap. Workers AI's own default is small, and gpt-oss
 * spends tokens on reasoning before the answer, so its JSON came back cut
 * off (probed 2026-12-01).
 */
export const DEFAULT_MAX_TOKENS = 4096

export const ChatToolCallSchema = z.object({
    id: z.string(),
    name: z.string(),
    arguments: z.record(z.string(), z.unknown()),
})

export type ChatToolCall = z.infer<typeof ChatToolCallSchema>

/** One message in the conversation. */
export type ChatMessage =
    | { role: 'system' | 'user'; content: string }
    | {
          role: 'assistant'
          /** Workers AI rejects `null` here: send `''`. */
          content: string
          tool_calls?: {
              id: string
              type: 'function'
              function: { name: string; arguments: string }
          }[]
      }
    | { role: 'tool'; tool_call_id: string; content: string }

/** A tool offered to the model. */
export type ChatTool = {
    type: 'function'
    function: { name: string; description: string; parameters: unknown }
}

export type ChatReply =
    | {
          ok: true
          message: { content: string | null; tool_calls: ChatToolCall[] }
          input_tokens: number
          output_tokens: number
      }
    | { ok: false; error: string }

/** Arguments arrive as a JSON string or an object; anything else is `{}`. */
const ArgumentsSchema = z
    .union([z.string(), z.record(z.string(), z.unknown())])
    .transform((value): Record<string, unknown> => {
        if (typeof value !== 'string') return value
        try {
            const parsed = z
                .record(z.string(), z.unknown())
                .safeParse(JSON.parse(value))
            return parsed.success ? parsed.data : {}
        } catch {
            return {}
        }
    })

const OpenAiCallSchema = z.object({
    id: z.string().catch(''),
    function: z.object({
        name: z.string(),
        arguments: ArgumentsSchema.catch({}),
    }),
})

const LegacyCallSchema = z.object({
    name: z.string(),
    arguments: ArgumentsSchema.catch({}),
})

const UsageSchema = z
    .object({
        prompt_tokens: z.number().catch(0),
        completion_tokens: z.number().catch(0),
    })
    .catch({ prompt_tokens: 0, completion_tokens: 0 })

const OpenAiReplySchema = z.object({
    choices: z
        .array(
            z.object({
                message: z.object({
                    content: z.string().nullish(),
                    tool_calls: z.array(OpenAiCallSchema).nullish(),
                }),
            })
        )
        .min(1),
    usage: UsageSchema,
})

const LegacyReplySchema = z.object({
    response: z.string().nullish(),
    tool_calls: z.array(LegacyCallSchema).nullish(),
    usage: UsageSchema,
})

/**
 * One chat call. Never throws: errors come back as `{ ok: false, error }`.
 * Tool calls without an id get `call_<n>`.
 *
 * @example
 * const reply = await chat({ credentials, model: '@cf/openai/gpt-oss-120b', messages, tools, signal })
 * if (reply.ok && reply.message.tool_calls.length === 0) console.log(reply.message.content)
 */
export const chat = async ({
    credentials,
    model,
    messages,
    tools,
    max_tokens = DEFAULT_MAX_TOKENS,
    response_format,
    signal,
}: {
    credentials: ClefCredentials
    model: string
    messages: ChatMessage[]
    tools?: ChatTool[]
    /** Output cap; gpt-oss spends some on reasoning first. */
    max_tokens?: number
    /**
     * OpenAI-style `response_format`, such as `{ type: 'json_schema', … }`;
     * gpt-oss-120b on Workers AI takes `json_object` and `json_schema`
     * (probed 2026-12-01). Left out, none is sent.
     */
    response_format?: unknown
    signal: AbortSignal
}): Promise<ChatReply> => {
    const reply = await callWorkersAi({
        credentials,
        model,
        body: {
            messages,
            max_tokens,
            ...(tools === undefined ? {} : { tools }),
            ...(response_format === undefined ? {} : { response_format }),
        },
        signal,
    })
    if (!reply.ok) return reply
    const openAi = OpenAiReplySchema.safeParse(reply.result)
    if (openAi.success) {
        const message = openAi.data.choices[0]?.message
        return {
            ok: true,
            message: {
                content: message?.content ?? null,
                tool_calls: (message?.tool_calls ?? []).map((call, i) => ({
                    id: call.id === '' ? `call_${i}` : call.id,
                    name: call.function.name,
                    arguments: call.function.arguments,
                })),
            },
            input_tokens: openAi.data.usage.prompt_tokens,
            output_tokens: openAi.data.usage.completion_tokens,
        }
    }
    const legacy = LegacyReplySchema.safeParse(reply.result)
    if (legacy.success) {
        return {
            ok: true,
            message: {
                content: legacy.data.response ?? null,
                tool_calls: (legacy.data.tool_calls ?? []).map((call, i) => ({
                    id: `call_${i}`,
                    name: call.name,
                    arguments: call.arguments,
                })),
            },
            input_tokens: legacy.data.usage.prompt_tokens,
            output_tokens: legacy.data.usage.completion_tokens,
        }
    }
    return {
        ok: false,
        error: `${model} answered in a shape this client does not read: ${z.prettifyError(openAi.error)}`,
    }
}
