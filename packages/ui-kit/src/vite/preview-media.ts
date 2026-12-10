import { fileURLToPath } from 'node:url'

export {
    PREVIEW_MEDIA_PATH,
    PREVIEW_MEDIA_VAR,
} from './preview-media-client.ts'

/**
 * `ui-kit preview --media-origin http://127.0.0.1:<port>`: local pictures
 * on a preview, with the production CSP unchanged. The preview's generated
 * entry answers a GET under `PREVIEW_MEDIA_PATH` by fetching the same path
 * from the given origin on this machine, so the page loads its pictures
 * from its own origin (`img-src 'self'`). Only `ui-kit preview` writes that
 * entry (beside `.ui-kit/wrangler.json`): the built Worker, `_headers`,
 * `prerender` and every deploy never see the path, the origin or the var.
 */

/** The `withPreviewMedia` module, which the generated entry imports (wrangler bundles it). */
export const PREVIEW_MEDIA_MODULE = fileURLToPath(
    new URL(
        `./preview-media-client${import.meta.url.endsWith('.ts') ? '.ts' : '.js'}`,
        import.meta.url
    )
)

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]'])

/**
 * The origin of `value` when it is an `http:` or `https:` origin on this
 * machine (`127.0.0.1`, `localhost` or `[::1]`, any port, no path), else
 * `undefined`.
 *
 * @example
 * ```ts
 * previewMediaOrigin('http://127.0.0.1:5179') // 'http://127.0.0.1:5179'
 * previewMediaOrigin('https://cdn.example.com') // undefined
 * ```
 */
export function previewMediaOrigin(value: string): string | undefined {
    if (!URL.canParse(value)) return undefined
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
    if (!LOOPBACK.has(url.hostname)) return undefined
    if (url.pathname !== '/' || url.search !== '' || url.hash !== '')
        return undefined
    return url.origin
}

/**
 * Generated entry lines that put `withPreviewMedia` in front of the entry's
 * `handlers.fetch` (the lines run after `handlers` is built).
 */
export function previewMediaEntryLines(origin: string): string[] {
    return [
        `import { withPreviewMedia } from ${JSON.stringify(PREVIEW_MEDIA_MODULE)}`,
        "if (typeof handlers.fetch === 'function') {",
        '    const appFetch = handlers.fetch',
        `    handlers.fetch = withPreviewMedia({ handler: (request, env, ctx) => appFetch.call(worker, request, env, ctx), origin: ${JSON.stringify(origin)} })`,
        '}',
    ]
}
