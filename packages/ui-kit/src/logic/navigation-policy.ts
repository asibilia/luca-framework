import type { ClientNavigationData } from './navigation-data.ts'
import { normalizePathname } from './path.ts'
import {
    effectiveSpeculation,
    routeEntryFor,
    routeSection,
    type RouteEntry,
    type RouteTable,
} from './route-table.ts'

/**
 * Page transitions, as data from the route table (`packages/ui-kit/docs/ui-kit-page-transitions.md`).
 * Pure and import-free (no Solid, no DOM), so the server head, tests and
 * the client navigation runtime share it.
 *
 * - Layer 1 (every page, zero JS): `speculationRulesFor(table)` is the
 *   page's `<script type="speculationrules">`: hover prefetch for public
 *   GET page links, prerender where a route opts in, never `auth:
 *   "required"` routes or `/_server`.
 * - Layer 2 (opt-in, `navigation: { client: "<section>" }`):
 *   `clientNavigationFor({ table, url })` says whether the page at `url`
 *   installs the kit's client navigation runtime, its named section, and
 *   that section's route patterns (the only ones it may follow without a
 *   full load; `application/kit-nav+json` data block in the head).
 */

/** Links the rules never cover: the kit's opt-out, `nofollow`, downloads, new tabs. */
export const SPECULATION_EXCLUDED_LINKS =
    '[data-kit-reload], [rel~="nofollow"], [download], [target="_blank"]'

/** Chrome's `moderate`: on 200 ms hover or pointerdown, at most 2 at once. */
export const SPECULATION_EAGERNESS = 'moderate'

type SpeculationRule = {
    readonly where: unknown
    readonly eagerness: typeof SPECULATION_EAGERNESS
}

/** A `speculationrules` document (only the keys the kit writes). */
export interface SpeculationRules {
    readonly prefetch?: readonly SpeculationRule[]
    readonly prerender?: readonly SpeculationRule[]
}

const pathEntries = (
    table: RouteTable
): Array<readonly [string, RouteEntry & { readonly path: string }]> =>
    Object.entries(table).filter(
        (pair): pair is [string, RouteEntry & { readonly path: string }] =>
            pair[1].path !== null
    )

/**
 * Set on `<html>` by the client navigation runtime once it is installed,
 * with the page's section as its value (`data-kit-client-nav="app"`):
 * links to that section's routes are then fetched by the runtime itself,
 * so the browser's speculative prefetch of the same URL (a second,
 * concurrent server render) is switched off for them. Links into other
 * sections (full loads) keep theirs, and so does every link with JS off.
 */
export const CLIENT_NAV_ACTIVE_ATTR = 'data-kit-client-nav'

/** One rule over the given route patterns (URL Pattern pathnames, same origin, any search). */
function ruleFor(
    patterns: readonly string[],
    excluded: string = SPECULATION_EXCLUDED_LINKS
): SpeculationRule {
    return {
        where: {
            and: [
                {
                    or: patterns.map((pathname) => ({
                        href_matches: { pathname },
                    })),
                },
                { not: { href_matches: { pathname: '/_server/*' } } },
                { not: { selector_matches: excluded } },
            ],
        },
        eagerness: SPECULATION_EAGERNESS,
    }
}

/**
 * The page's speculation rules from the route table, or `undefined` when
 * no route speculates. Patterns are the routes' own paths (`/plans/:planId`
 * is a URL Pattern too), matched on this origin with any query string.
 *
 * @example
 * ```ts
 * speculationRulesFor(routes);
 * // { prefetch: [{ where: { and: [{ or: [{ href_matches: { pathname: "/" } }, ...] }, ...] }, eagerness: "moderate" }],
 * //   prerender: [{ ... "/architecture" ... }] }
 * ```
 */
export function speculationRulesFor(
    table: RouteTable
): SpeculationRules | undefined {
    const prefetch: string[] = []
    /** Client routes by section: the browser prefetches them only from other sections' pages. */
    const prefetchClient = new Map<string, string[]>()
    const prerender: string[] = []
    for (const [, entry] of pathEntries(table)) {
        const how = effectiveSpeculation(entry)
        const pattern = normalizePathname(entry.path)
        const section = routeSection(entry)
        if (how === 'prefetch') {
            if (section === undefined) prefetch.push(pattern)
            else
                prefetchClient.set(section, [
                    ...(prefetchClient.get(section) ?? []),
                    pattern,
                ])
        } else if (how === 'prerender') prerender.push(pattern)
    }
    const prefetchRules = [
        ...(prefetch.length > 0 ? [ruleFor(prefetch)] : []),
        // A section's routes: not while that section's runtime runs (it fetches
        // them itself); from any other page the browser still prefetches them.
        ...[...prefetchClient].map(([section, patterns]) =>
            ruleFor(
                patterns,
                `${SPECULATION_EXCLUDED_LINKS}, html[${CLIENT_NAV_ACTIVE_ATTR}="${section}"] a`
            )
        ),
    ]
    if (prefetchRules.length === 0 && prerender.length === 0) return undefined
    return {
        ...(prefetchRules.length > 0 ? { prefetch: prefetchRules } : {}),
        ...(prerender.length > 0 ? { prerender: [ruleFor(prerender)] } : {}),
    }
}

/**
 * JSON text for an inline `<script>` body: `<` is escaped so no value can
 * close the element (route paths are literals, but the escape is free).
 */
export function inlineJson(value: unknown): string {
    return JSON.stringify(value).replace(/</g, '\\u003c')
}

/**
 * Whether the page at `url` installs the client navigation runtime: its
 * named section and that section's route patterns (no other section's).
 * Only a route in a section rendered per request (`render: "ssr"`, nonce
 * CSP) gets it: a prerendered page has a hash CSP and can't run the next
 * page's inline scripts, so links from it are full loads. `undefined` = a
 * plain document (every link is a full load).
 *
 * @example
 * ```ts
 * clientNavigationFor({ table: routes, url: "/plans/voltar-main" }); // { section: "app", client: ["/", "/plans/:planId"] }
 * clientNavigationFor({ table: routes, url: "/account" });           // { section: "account", client: ["/account", "/sign-in"] }
 * clientNavigationFor({ table: routes, url: "/architecture" });      // undefined (prerendered, a document route)
 * ```
 */
export function clientNavigationFor({
    table,
    url,
}: {
    readonly table: RouteTable
    readonly url: string
}): ClientNavigationData | undefined {
    const matched = routeEntryFor({ table, url })
    const section = matched.path === null ? undefined : routeSection(matched)
    if (section === undefined) return undefined
    const client = pathEntries(table)
        .filter(([, entry]) => routeSection(entry) === section)
        .map(([, entry]) => normalizePathname(entry.path))
    return { section, client }
}

export {
    CLIENT_NAV_DATA_TYPE,
    navigationDecision,
    parseClientNavigationData,
    type ClientNavigationData,
    type FullLoadReason,
} from './navigation-data.ts'
