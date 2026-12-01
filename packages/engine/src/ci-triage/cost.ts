/**
 * Workers AI prices for the CI triage POC (#814), in USD per million tokens
 * (Cloudflare's pricing, 2026-12-01). Clef and Clairic bill input only.
 */
export const PRICES_PER_M: Record<string, { input: number; output: number }> = {
    '@cf/openai/gpt-oss-120b': { input: 0.35, output: 0.75 },
    '@cf/cloudflare/clef-flash': { input: 0.038, output: 0 },
    '@cf/cloudflare/clef': { input: 0.24, output: 0 },
    '@cf/cloudflare/clairic': { input: 0.1, output: 0 },
    '@cf/cloudflare/clairic-flash': { input: 0.1, output: 0 },
}

/**
 * What a call cost, in USD. An unknown model costs 0. Pure.
 *
 * @example
 * costUsd({ model: '@cf/openai/gpt-oss-120b', input_tokens: 1_000_000, output_tokens: 0 }) // 0.35
 */
export const costUsd = ({
    model,
    input_tokens,
    output_tokens,
}: {
    model: string
    input_tokens: number
    output_tokens: number
}): number => {
    const price = PRICES_PER_M[model]
    if (price === undefined) return 0
    return (
        (input_tokens * price.input + output_tokens * price.output) / 1_000_000
    )
}

/**
 * Counts one pipeline run's model calls, tokens and cost as it goes.
 * `chat_model` calls are the run's LLM calls.
 *
 * @example
 * const meter = createMeter({ chat_model: '@cf/openai/gpt-oss-120b' })
 * meter.add({ model: '@cf/openai/gpt-oss-120b', input_tokens: 900, output_tokens: 120 })
 * meter.totals() // { llm_calls: 1, model_calls: { ... }, input_tokens: 900, ... }
 */
export const createMeter = ({ chat_model }: { chat_model: string }) => {
    const model_calls: Record<string, number> = {}
    const by_model: Record<string, { input: number; output: number }> = {}
    let input_tokens = 0
    let output_tokens = 0
    let cost_usd = 0
    return {
        add: (call: {
            model: string
            input_tokens: number
            output_tokens: number
        }): void => {
            model_calls[call.model] = (model_calls[call.model] ?? 0) + 1
            const seen = by_model[call.model] ?? { input: 0, output: 0 }
            by_model[call.model] = {
                input: seen.input + call.input_tokens,
                output: seen.output + call.output_tokens,
            }
            input_tokens += call.input_tokens
            output_tokens += call.output_tokens
            cost_usd += costUsd(call)
        },
        /** Input and output tokens per model. */
        byModel: () => ({ ...by_model }),
        totals: () => ({
            llm_calls: model_calls[chat_model] ?? 0,
            model_calls: { ...model_calls },
            input_tokens,
            output_tokens,
            cost_usd,
        }),
    }
}
