import { ANSWER_SYSTEM_PROMPT, CHAT_MODEL, parseAnswer } from './answer-prompt'
import { CI_TOOLS, findTool } from './ci-tools'
import { createMeter } from './cost'
import { triageQuestion } from './triage-schemas'
import type { RunMetrics, TriageAnswer, TriageCase } from './triage-schemas'
import { chat } from './workers-llm'
import type { ChatMessage, ChatTool } from './workers-llm'

import type { ClefCredentials } from '../jev/clef-client'

/** The most chat turns before the run gives up. */
export const MAX_TURNS = 8

/** How long one chat call may take. */
const CHAT_TIMEOUT_MS = 180_000

const TOOLS_PROMPT = `You have tools. Call them to investigate before you answer; you may call several at once. Use the commit SHA and run id from the question, not the PR's current head. When you know enough, answer with the JSON object and call no more tools.`

/** All 40 tools in the shape the chat model takes. */
const CHAT_TOOLS: ChatTool[] = CI_TOOLS.map((tool) => ({
    type: 'function',
    function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
    },
}))

/**
 * The all-LLM pipeline: one chat model with all 40 tools each turn, running
 * whatever it calls (real or decoy) and feeding the results back, for up
 * to 8 turns, until it answers with no tool calls. Never throws: a failed
 * call or an unreadable answer is the run's `error`.
 *
 * @example
 * const metrics = await runAllLlm({ credentials, kase })
 * console.log(metrics.answer?.verdict, metrics.llm_calls)
 */
export const runAllLlm = async ({
    credentials,
    kase,
}: {
    credentials: ClefCredentials
    kase: TriageCase
}): Promise<RunMetrics> => {
    const started = performance.now()
    const meter = createMeter({ chat_model: CHAT_MODEL })
    const messages: ChatMessage[] = [
        {
            role: 'system',
            content: `${ANSWER_SYSTEM_PROMPT}\n\n${TOOLS_PROMPT}`,
        },
        { role: 'user', content: triageQuestion({ kase }) },
    ]
    const tool_calls: { turn: number; name: string; args: unknown }[] = []
    let answer: TriageAnswer | null = null
    let error: string | null = null
    let final_text: string | null = null
    try {
        for (let turn = 1; turn <= MAX_TURNS; turn += 1) {
            const reply = await chat({
                credentials,
                model: CHAT_MODEL,
                messages,
                tools: CHAT_TOOLS,
                signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
            })
            if (!reply.ok) {
                error = reply.error
                break
            }
            meter.add({
                model: CHAT_MODEL,
                input_tokens: reply.input_tokens,
                output_tokens: reply.output_tokens,
            })
            const calls = reply.message.tool_calls
            if (calls.length === 0) {
                final_text = reply.message.content
                answer = parseAnswer(final_text)
                if (answer === null) {
                    error = `no valid answer in the reply: ${(final_text ?? '(empty)').slice(0, 300)}`
                }
                break
            }
            messages.push({
                role: 'assistant',
                content: reply.message.content ?? '',
                tool_calls: calls.map((call) => ({
                    id: call.id,
                    type: 'function',
                    function: {
                        name: call.name,
                        arguments: JSON.stringify(call.arguments),
                    },
                })),
            })
            const results = await Promise.all(
                calls.map(async (call) => {
                    tool_calls.push({
                        turn,
                        name: call.name,
                        args: call.arguments,
                    })
                    const tool = findTool(call.name)
                    return tool === undefined
                        ? `unknown tool ${call.name}`
                        : // The case's attempt, hidden from the model (see ci-tools.ts).
                          tool.run({
                              ...call.arguments,
                              attempt: kase.attempt,
                          })
                })
            )
            calls.forEach((call, i) =>
                messages.push({
                    role: 'tool',
                    tool_call_id: call.id,
                    content: results[i] ?? '',
                })
            )
            if (turn === MAX_TURNS) {
                error = `no answer after ${MAX_TURNS} turns`
            }
        }
    } catch (caught) {
        error = `all-LLM run failed: ${String(caught)}`
    }
    return {
        pipeline: 'all_llm',
        case_id: kase.id,
        ms: Math.round(performance.now() - started),
        ...meter.totals(),
        answer,
        error,
        trace: { tool_calls, final_text, tokens_by_model: meter.byModel() },
    }
}
