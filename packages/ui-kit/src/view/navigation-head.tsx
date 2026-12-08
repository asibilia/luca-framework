/** @jsxImportSource @solidjs/web */

import { getRequestEvent } from '@solidjs/web'
import type { Element as SolidElement } from 'solid-js'

import { currentUrl } from './router.ts'

import {
    CLIENT_NAV_DATA_TYPE,
    clientNavigationFor,
    inlineJson,
    speculationRulesFor,
} from '../logic/navigation-policy.ts'
import type { RouteTable } from '../logic/route-table.ts'

/**
 * The document head's page-transition tags, from the route table
 * (`packages/ui-kit/docs/ui-kit-page-transitions.md`). Server-only (the document shell is static
 * HTML); put it in the document `<head>` next to `<IslandScripts>`.
 *
 * - **Speculation rules** (layer 1, every page): one
 *   `<script type="speculationrules">`, hover prefetch for public page
 *   links, prerender for routes that opt in, never `auth: "required"`
 *   routes or `/_server`. It carries the request's CSP nonce on SSR pages;
 *   on prerendered pages the build hashes it into `_headers` like any inline
 *   script. It is not executable JS, so a page with no island keeps it and
 *   still ships 0 bytes of JS.
 * - **Client navigation data** (layer 2): on an SSR route in a client
 *   section (`navigation: { client: "app" }`), a JSON data block with the
 *   section name and that section's routes (no other section's). The island client
 *   entry loads the navigation runtime only when it finds it, so other
 *   pages (and apps that never opt in) pay nothing.
 *
 * @example
 * ```tsx
 * <DocumentShell lang="en" head={<><PageNavigation routes={routes} /><IslandScripts entry={CLIENT_ENTRY} /></>}>
 * ```
 */
export function PageNavigation(props: {
    readonly routes: RouteTable
}): SolidElement {
    const event = getRequestEvent() as
        | { readonly nonce?: string; readonly request: Request }
        | undefined
    const rules = speculationRulesFor(props.routes)
    // `currentUrl()`, so a guard's NotFound answer for a matched path gets
    // a plain 404's head (no section data that would tell the two apart).
    const client = event
        ? clientNavigationFor({ table: props.routes, url: currentUrl() })
        : undefined
    return (
        <>
            {rules ? (
                <script
                    type="speculationrules"
                    nonce={event?.nonce}
                    innerHTML={inlineJson(rules)}
                />
            ) : null}
            {client ? (
                <script
                    type={CLIENT_NAV_DATA_TYPE}
                    innerHTML={inlineJson(client)}
                />
            ) : null}
        </>
    )
}
