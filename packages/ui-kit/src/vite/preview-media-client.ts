/**
 * Local tooling only: the fetch wrapper `ui-kit preview --media-origin`
 * puts in front of the built Worker, in the entry it generates. A GET under
 * `PREVIEW_MEDIA_PATH` is fetched from the given origin on this machine, so
 * the page loads local pictures from its own origin (`img-src 'self'`) and
 * the production CSP stays as it is. Bundled into that entry by wrangler,
 * so it imports no Node module; the built Worker never imports it.
 */

/** The same-origin path a preview serves the local media under. */
export const PREVIEW_MEDIA_PATH = '/_preview-media/'

/** The var the preview sets for the app: `PREVIEW_MEDIA_PATH`, the base of its picture URLs. */
export const PREVIEW_MEDIA_VAR = 'UI_KIT_PREVIEW_MEDIA'

/** The request headers passed on to the media origin; never a cookie. */
const PASSED_REQUEST = [
    'accept',
    'range',
    'if-none-match',
    'if-modified-since',
] as const

/** The response headers passed back to the page. */
const PASSED_RESPONSE = [
    'content-type',
    'content-length',
    'content-range',
    'accept-ranges',
    'etag',
    'last-modified',
] as const

type Handler<Rest extends unknown[]> = (
    request: Request,
    ...rest: Rest
) => Response | Promise<Response>

/**
 * A fetch handler that answers a GET or HEAD under `PREVIEW_MEDIA_PATH`
 * from `origin` (the rest of the path and the query kept, no cookie sent,
 * `no-store`), refuses any other method there (405), and hands every other
 * request to `handler`. `fetchMedia` is the fetch it uses (a test passes
 * its own).
 */
export function withPreviewMedia<Rest extends unknown[]>({
    handler,
    origin,
    fetchMedia = (request) => fetch(request),
}: {
    readonly handler: Handler<Rest>
    readonly origin: string
    readonly fetchMedia?: (request: Request) => Promise<Response>
}): Handler<Rest> {
    return async (request, ...rest) => {
        const url = new URL(request.url)
        if (!url.pathname.startsWith(PREVIEW_MEDIA_PATH))
            return handler(request, ...rest)
        if (request.method !== 'GET' && request.method !== 'HEAD')
            return new Response('Method not allowed', {
                status: 405,
                headers: { allow: 'GET, HEAD' },
            })
        const headers = new Headers()
        for (const name of PASSED_REQUEST) {
            const value = request.headers.get(name)
            if (value !== null) headers.set(name, value)
        }
        const path = url.pathname.slice(PREVIEW_MEDIA_PATH.length - 1)
        const answer = await fetchMedia(
            new Request(`${origin}${path}${url.search}`, {
                method: request.method,
                headers,
            })
        )
        const out = new Headers({
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
        })
        for (const name of PASSED_RESPONSE) {
            const value = answer.headers.get(name)
            if (value !== null) out.set(name, value)
        }
        return new Response(answer.body, {
            status: answer.status,
            headers: out,
        })
    }
}
