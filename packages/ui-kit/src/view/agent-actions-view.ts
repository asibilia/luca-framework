import { createComponent, lazy, type Element as SolidElement } from 'solid-js'

import { useSite } from './app-scope.ts'

import type { AgentActions as AgentActionMap } from '../logic/agent-actions.ts'

export type { PageAgentRegistry } from './agent-surface.ts'

/**
 * Publishes one panel's agent actions (draft; only when the site's `agents`
 * flag is `"on"`): a manifest data block in the `<head>` (SSR, prerender)
 * and, in the browser, each action on `window.ourAgentActions` and as a
 * WebMCP tool (see `agent-surface.ts`).
 *
 * The surface's code is its own lazy chunk, loaded only when the flag is
 * on: with the flag off a page ships none of it. Put it inside an island
 * (a static part of the page never runs in the browser, so it could only
 * publish the manifest).
 *
 * The flag is the same on the server and in the browser, so both sides
 * create the same owners (hydration ids match).
 *
 * @example
 * ```tsx
 * <AgentActions panel="planner" actions={plannerAgent} context={props.server} send={props.send} />
 * ```
 */
export function AgentActions<Msg, Ctx>(props: {
    /** The panel's name: tools are `<panel>.<action>`. */
    readonly panel: string
    readonly actions: AgentActionMap<Msg, Ctx>
    /** What `toMessage` builds from (usually the panel's query value); read at call time. */
    readonly context: Ctx
    readonly send: (msg: Msg) => void
}): SolidElement {
    if (useSite()?.agents !== 'on') return undefined
    const Surface = lazy(() => import('./agent-surface.ts'))
    return createComponent(Surface as (p: typeof props) => SolidElement, props)
}
