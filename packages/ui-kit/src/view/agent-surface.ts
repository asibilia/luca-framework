import { isServer, useHead } from '@solidjs/web'
import { onSettled, type Element as SolidElement } from 'solid-js'

import {
    AGENT_MANIFEST_TYPE,
    agentToolDescriptors,
    runAgentAction,
    type AgentActionSpec,
    type AgentActions as AgentActionMap,
    type AgentCallResult,
    type AgentInputSpec,
    type AgentToolDescriptor,
} from '../logic/agent-actions.ts'

/**
 * The page's agent registry on `window` (flag on only): what an in-page
 * agent, a test, or a WebMCP polyfill can list and call. Each mounted
 * `<AgentActions>` adds its tools and removes them on unmount.
 */
export interface PageAgentRegistry {
    list(): readonly AgentToolDescriptor[]
    call(name: string, input: unknown): AgentCallResult
}

interface RegistryEntry {
    readonly descriptor: AgentToolDescriptor
    readonly call: (input: unknown) => AgentCallResult
}

/** `window.ourAgentActions`, created on first use (never module state: one per page). */
function pageRegistry(): Map<string, RegistryEntry> {
    const host = window as unknown as {
        ourAgentActions?: PageAgentRegistry & {
            readonly entries: Map<string, RegistryEntry>
        }
    }
    if (!host.ourAgentActions) {
        const entries = new Map<string, RegistryEntry>()
        host.ourAgentActions = {
            entries,
            list: () => [...entries.values()].map((entry) => entry.descriptor),
            call: (name, input) => {
                const entry = entries.get(name)
                return entry
                    ? entry.call(input)
                    : {
                          _tag: 'Rejected',
                          problems: [`no action \`${name}\` on this page`],
                      }
            },
        }
    }
    return host.ourAgentActions.entries
}

/** WebMCP's `ModelContext` (Chrome origin trial; `document.modelContext`, earlier drafts `navigator.modelContext`). */
interface ModelContextLike {
    registerTool(
        tool: {
            readonly name: string
            readonly title?: string
            readonly description: string
            readonly inputSchema: unknown
            readonly annotations?: Readonly<Record<string, boolean>>
            readonly execute: (input: unknown) => Promise<unknown>
        },
        options?: { readonly signal?: AbortSignal }
    ): unknown
}

function modelContext(): ModelContextLike | undefined {
    const fromDocument = (
        document as unknown as { modelContext?: ModelContextLike }
    ).modelContext
    const fromNavigator = (
        navigator as unknown as { modelContext?: ModelContextLike }
    ).modelContext
    return fromDocument ?? fromNavigator
}

/** WebMCP tool names: letters, digits, `_`, `-`, `.` (we use `panel.action`). */
const webMcpName = (name: string): string =>
    name.replace(/[^A-Za-z0-9_.-]/g, '_')

/**
 * Publishes one panel's agent actions (draft; only when the site's `agents`
 * flag is `"on"`):
 * - SSR / prerender: a JSON data block in the `<head>`
 *   (`<script type="application/vnd.our.agent-actions+json" data-agent-panel>`:
 *   names, descriptions, effects, JSON Schemas), readable with JS off. A
 *   data block is not executed, so the CSP doesn't apply to it.
 * - Browser, after hydration: each action on `window.ourAgentActions` and,
 *   where WebMCP exists, as a `modelContext` tool. A call checks the input
 *   against the schema, builds the Message from the panel's current
 *   `context` and sends it through the panel's own `send`: the agent acts
 *   with the user's permissions, through `update` and mutations (which the
 *   server validates again). Unmounting unregisters the tools.
 *
 * Renders nothing.
 *
 * @example
 * ```tsx
 * <AgentActions panel="planner" actions={plannerAgent} context={props.server} send={props.send} />
 * ```
 */
export function AgentSurface<Msg, Ctx>(props: {
    /** The panel's name: tools are `<panel>.<action>`. */
    readonly panel: string
    readonly actions: AgentActionMap<Msg, Ctx>
    /** What `toMessage` builds from (usually the panel's query value); read at call time. */
    readonly context: Ctx
    readonly send: (msg: Msg) => void
}): SolidElement {
    const panel = props.panel
    const descriptors = agentToolDescriptors({
        panel,
        actions: props.actions as AgentActionMap<unknown, unknown>,
    })
    useHead({
        tag: 'script',
        key: `agent-actions:${panel}`,
        props: {
            type: AGENT_MANIFEST_TYPE,
            'data-agent-panel': panel,
            children: JSON.stringify({ panel, tools: descriptors }),
        },
    })
    onSettled(() => {
        if (isServer) return
        const registry = pageRegistry()
        const controller = new AbortController()
        const webMcp = modelContext()
        const handles: unknown[] = []
        for (const descriptor of descriptors) {
            const spec = props.actions[
                descriptor.name.slice(panel.length + 1)
            ] as AgentActionSpec<Msg, Ctx, AgentInputSpec>
            const call = (input: unknown): AgentCallResult =>
                runAgentAction({
                    spec,
                    raw: input,
                    context: props.context,
                    send: props.send,
                })
            registry.set(descriptor.name, { descriptor, call })
            if (webMcp) {
                try {
                    const handle = webMcp.registerTool(
                        {
                            name: webMcpName(descriptor.name),
                            description: descriptor.description,
                            inputSchema: descriptor.inputSchema,
                            annotations: {
                                readOnlyHint: descriptor.effect === 'read',
                                consequentialHint:
                                    descriptor.effect === 'write',
                                untrustedContentHint: false,
                            },
                            execute: async (input) => {
                                const result = call(input)
                                // MCP tool-result shape; a rejected input is a tool error the model can read and retry.
                                return {
                                    content: [
                                        {
                                            type: 'text',
                                            text: JSON.stringify(result),
                                        },
                                    ],
                                    isError: result._tag === 'Rejected',
                                }
                            },
                        },
                        { signal: controller.signal }
                    )
                    // The current draft returns a promise (rejects with
                    // `NotAllowedError` under `Permissions-Policy: tools=()`).
                    ;(handle as Promise<unknown> | undefined)?.then?.(
                        undefined,
                        (error: unknown) =>
                            console.warn(
                                `[agent] WebMCP registerTool(${descriptor.name}) rejected`,
                                error
                            )
                    )
                    handles.push(handle)
                } catch (error) {
                    console.warn(
                        `[agent] WebMCP registerTool(${descriptor.name}) failed`,
                        error
                    )
                }
            }
        }
        return () => {
            controller.abort()
            // Earlier WebMCP drafts returned `{ unregister() }` instead of taking a signal.
            for (const handle of handles) {
                ;(
                    handle as { unregister?: () => void } | undefined
                )?.unregister?.()
            }
            for (const descriptor of descriptors)
                registry.delete(descriptor.name)
        }
    })
    return undefined
}

/** The surface is this module's default export: `<AgentActions>` loads it lazily, only when the flag is on. */
export default AgentSurface
