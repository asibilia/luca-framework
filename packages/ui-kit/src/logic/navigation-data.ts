/**
 * The head's client navigation data block (`<PageNavigation>` writes it,
 * the island client entry and the navigation runtime read it). Tiny and
 * import-free on purpose: the island entry of every page imports it, so it
 * must not pull the route table into the shared client chunks.
 */

/** The `type` of the head's client navigation data block. */
export const CLIENT_NAV_DATA_TYPE = 'application/kit-nav+json'

/**
 * What the head says about client navigation on one page: its named
 * section and that section's route patterns only (a page never learns the
 * other sections' routes; a link there is a plain full load).
 */
export interface ClientNavigationData {
    /** The page's client-navigation section (`"app"`). */
    readonly section: string
    /** Route patterns of this section, reachable by client navigation from here (`/`, `/plans/:planId`). */
    readonly client: readonly string[]
}

/**
 * Reads the head's client navigation data block (the runtime's side).
 * Anything malformed reads as `undefined` (no client navigation).
 */
export function parseClientNavigationData(
    text: string | null | undefined
): ClientNavigationData | undefined {
    if (!text) return undefined
    try {
        const value = JSON.parse(text) as {
            readonly section?: unknown
            readonly client?: unknown
        }
        if (typeof value.section !== 'string' || value.section === '')
            return undefined
        if (
            !Array.isArray(value.client) ||
            !value.client.every((p) => typeof p === 'string')
        )
            return undefined
        return { section: value.section, client: value.client as string[] }
    } catch {
        return undefined
    }
}

/** Why a client navigation becomes a full load instead (`navigationDecision`). */
export type FullLoadReason =
    | 'outside the section'
    | 'the page has no client navigation'
    | 'another section'

/**
 * Whether a fetched page may be swapped into this document (pure; the
 * runtime's last check before the swap). Only a page of the **same named
 * section** is swapped: anything else is a full load, which is what
 * resets persisted islands, page models and held room sockets across
 * sections.
 *
 * @param here - This document's data block.
 * @param finalPath - The fetched page's normalized pathname (after redirects).
 * @param next - The fetched page's data block (`undefined`: none).
 * @param matches - `matchPattern`-style test of a pattern against a path.
 *
 * @example
 * ```ts
 * navigationDecision({ here: { section: "app", client: ["/"] }, finalPath: "/", next: { section: "app", client: ["/"] }, matches: m }); // { swap: true }
 * navigationDecision({ here: { section: "app", client: ["/"] }, finalPath: "/account", next: undefined, matches: m }); // { swap: false, reason: "outside the section" }
 * ```
 */
export function navigationDecision({
    here,
    finalPath,
    next,
    matches,
}: {
    readonly here: ClientNavigationData
    readonly finalPath: string
    readonly next: ClientNavigationData | undefined
    readonly matches: (pattern: string, path: string) => boolean
}):
    | { readonly swap: true }
    | { readonly swap: false; readonly reason: FullLoadReason } {
    if (!here.client.some((pattern) => matches(pattern, finalPath)))
        return { swap: false, reason: 'outside the section' }
    if (!next)
        return { swap: false, reason: 'the page has no client navigation' }
    if (next.section !== here.section)
        return { swap: false, reason: 'another section' }
    return { swap: true }
}
