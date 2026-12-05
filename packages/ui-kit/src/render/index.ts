import { getRequestEvent, renderToStream } from '@solidjs/web'
import { createComponent, type Element as SolidElement } from 'solid-js'

import { ISLAND_ATTR } from '../logic/island-def.ts'

/** Script types that are data, not code (JSON-LD, the agent manifest): kept. */
const DATA_SCRIPT = /\stype="(?!module"|text\/javascript")[^"]+"/

/**
 * Removes every executable `<script>` (Solid's hydration bootstrap and
 * serialization scripts, the client entry) and every
 * `<link rel="modulepreload">` from a whole page that rendered no island
 * root, so the page ships no JS at all. Data blocks (`application/ld+json`,
 * the agent manifest) stay. Kit-internal; exported for tests.
 */
export function withoutIslandScripts(html: string): string {
    if (html.includes(`${ISLAND_ATTR.name}=`)) return html
    return html
        .replace(
            /<script\b([^>]*)>[\s\S]*?<\/script>(?:<!--xs-->)?/g,
            (tag, attrs: string) => (DATA_SCRIPT.test(attrs) ? tag : '')
        )
        .replace(/<link\b[^>]*\brel="modulepreload"[^>]*>/g, '')
}

/**
 * The page renderer for the app's server entry (`src/entry-server.tsx`):
 * `<Document><App /></Document>` through Solid's `renderToStream`, like
 * the Solid plugin's generated entry, plus one step: a page rendered whole
 * (`renderMode: "async"`, the default) that contains no island root gets
 * no JS at all: no client entry, no hydration bootstrap or serialization
 * scripts, no modulepreload links (`withoutIslandScripts`). A streamed
 * page keeps them (its head leaves before the body is known).
 *
 * @example
 * ```ts
 * // src/entry-server.tsx
 * import manifest from "virtual:solid-manifest";
 * export const render = createPageRenderer({ manifest, Document, App });
 * ```
 */
export function createPageRenderer(options: {
    readonly manifest: unknown
    readonly Document: (props: {
        readonly children: SolidElement
    }) => SolidElement
    readonly App: () => SolidElement
}): (request?: Request, context?: unknown) => unknown {
    return () => {
        const event = getRequestEvent() as
            | {
                  readonly nonce?: string
                  readonly renderMode?: string
                  readonly request: Request
              }
            | undefined
        const result = renderToStream(
            () =>
                createComponent(options.Document, {
                    get children() {
                        return createComponent(options.App, {})
                    },
                }),
            {
                manifest: options.manifest,
                nonce: event?.nonce,
                signal: event?.request.signal,
            } as Parameters<typeof renderToStream>[1]
        )
        if (event?.renderMode !== 'async') return result
        return Promise.resolve(result as unknown as PromiseLike<string>).then(
            (html) => withoutIslandScripts(html)
        )
    }
}
