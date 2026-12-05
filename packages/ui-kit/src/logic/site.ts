import type { SiteHead } from './head.ts'

/**
 * Whether pages publish their agent actions (`<AgentActions>`): the page
 * manifest in the head and WebMCP tools in the browser. Draft, off unless
 * the app turns it on.
 */
export type AgentSurfaceFlag = 'on' | 'off'

/** Site-wide settings the kit's head and agent parts read. */
export interface SiteSettings {
    readonly head: SiteHead
    readonly agents: AgentSurfaceFlag
}
