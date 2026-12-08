import {
    isServerFunctionPath,
    RenderMode,
    renderModeFor,
} from './page-routes.ts'
import {
    ensureCacheControl,
    finishGuardedPage,
    finishPage,
} from './request-prelude.ts'
import {
    BASE_HEADERS,
    contentSecurityPolicy,
    makeNonce,
    notFoundResponse,
    scriptHashes,
    stripDevHeaders,
    withHeaders,
} from './security.ts'
import {
    prepareAppRequest,
    runScheduled,
    type ServerApp,
} from './server-app.ts'

import { withLocalD1 } from '../logic/local-d1.ts'
import { NOT_FOUND_PAGE_LOCAL } from '../logic/path.ts'
import { SERVER_BODY_CEILING } from '../logic/upload-file.ts'

/** The slice of the Workers `ExecutionContext` the kit passes along. */
export interface WorkerContext {
    waitUntil(promise: Promise<unknown>): void
    /** Workers Cache purge API (present when Workers Cache is on). */
    readonly cache?: unknown
}

/** Solid's request handler (`handleRequest` from `virtual:solid-ssr-handler`). */
export type RenderHandler = (
    request: Request,
    options: {
        readonly event: { readonly locals: Record<string, unknown> }
        readonly nonce: string | null
        readonly renderMode: 'stream' | 'async'
    }
) => Promise<Response>

/** A POST to `/_server` whose `Content-Length` is over `SERVER_BODY_CEILING`. */
function isOversizedServerPost(request: Request): boolean {
    if (request.method !== 'POST') return false
    const length = request.headers.get('Content-Length')
    if (length === null) return false
    if (!isServerFunctionPath(new URL(request.url).pathname)) return false
    return Number(length) > SERVER_BODY_CEILING
}

function bodyTooLargeResponse(): Response {
    return new Response(
        `upload: the request body is over ${SERVER_BODY_CEILING} bytes.`,
        {
            status: 413,
            headers: {
                ...BASE_HEADERS,
                'Content-Type': 'text/plain; charset=utf-8',
                'Cache-Control': 'no-store',
            },
        }
    )
}

/** Routes the Worker hands to Durable Objects (WebSocket upgrades): an answer, or `undefined` to go on. */
export type LiveRouter = (
    request: Request,
    env: unknown
) => Promise<Response> | undefined

/**
 * The app's Worker (`worker/index.ts`'s default export). It owns the
 * request: it passes `env` / `ctx` into Solid's request event (`locals`),
 * makes the CSP nonce and sets the security headers.
 *
 * Static assets (the client build, prerendered pages) are served before
 * the Worker runs; their headers come from `_headers`. What reaches it, in
 * order:
 * 1. `live`: the app's Durable Object routes (live rooms, channels);
 * 2. `/_server`: Solid's server functions (`Server-Timing` stripped); a
 *    POST whose `Content-Length` is over 10,551,296 bytes is a 413 first;
 * 3. a page in the route table: rendered (whole by default, streamed when
 *    the route opts in); `auth: "required"` without a session redirects to
 *    sign-in first, then the app's guard decides (render, 404, 410, a
 *    redirect or sign-in; a defect is a fixed 500); a page whose primary
 *    record is missing is a 404;
 * 4. an unknown page path (GET/HEAD): the guard, then the table's
 *    `NotFound` page, 404 (or 410);
 * 5. anything else: a short static 404.
 *
 * `scheduled` runs the sessions cleanup and the app's jobs on their crons.
 *
 * @example
 * ```ts
 * import { handleRequest } from 'virtual:solid-ssr-handler'
 * export { FeedChannel, LiveRoom } from './objects.ts'
 * export default createWorker({ app: serverApp, render: handleRequest, live: routeLive })
 * ```
 */
export function createWorker<R>({
    app,
    render,
    live,
}: {
    app: ServerApp<R>
    render: RenderHandler
    live?: LiveRouter
}) {
    /**
     * A prerendered page (only in the prerender build: the deployed Worker
     * stubs these pages out and static assets serve them), rendered whole
     * with no nonce and a CSP of its inline scripts' hashes.
     */
    const renderPrerendered = async (
        request: Request,
        locals: Record<string, unknown>
    ): Promise<Response> => {
        const response = await render(request, {
            event: { locals },
            renderMode: 'async',
            nonce: null,
        })
        const html = await response.text()
        const csp = contentSecurityPolicy({
            policy: { _tag: 'Hashes', scriptHashes: await scriptHashes(html) },
            security: app.security,
        })
        return withHeaders({
            response: new Response(html, response),
            headers: {
                ...BASE_HEADERS,
                'Content-Security-Policy': csp,
            },
        })
    }

    return {
        async fetch(
            request: Request,
            given: unknown,
            ctx: WorkerContext
        ): Promise<Response> {
            const env = withLocalD1(given)
            const routed = live?.(request, env)
            if (routed) return routed
            if (isOversizedServerPost(request)) return bodyTooLargeResponse()

            const { kind, prelude, status, page, guarded } =
                await prepareAppRequest({ app, request, env })
            if (kind._tag === 'NotFoundStatic') return notFoundResponse()
            if (
                kind._tag === 'Page' &&
                kind.route.mode === RenderMode.Prerender
            ) {
                return renderPrerendered(request, { env, ctx })
            }
            if (prelude._tag === 'Respond') return prelude.response
            const locals = {
                env,
                ctx,
                session: prelude.session,
                formFlash: prelude.formFlash,
                ...(kind._tag === 'Page' && page === 'NotFound'
                    ? { [NOT_FOUND_PAGE_LOCAL]: true }
                    : {}),
            }
            const nonce = makeNonce()
            const response = await render(request, {
                event: { locals },
                nonce,
                renderMode: renderModeFor(kind),
            })
            const answered = stripDevHeaders(
                withHeaders({
                    response,
                    headers: {
                        ...BASE_HEADERS,
                        'Content-Security-Policy': contentSecurityPolicy({
                            policy: { _tag: 'Nonce', nonce },
                            security: app.security,
                        }),
                    },
                })
            )
            if (kind._tag === 'ServerFunction')
                return ensureCacheControl(answered)
            return finishGuardedPage({
                response: finishPage({ response: answered, prelude }),
                status,
                guarded,
            })
        },

        async scheduled(
            controller: { readonly cron: string },
            env: unknown
        ): Promise<void> {
            await runScheduled({
                app,
                cron: controller.cron,
                env: withLocalD1(env),
            })
        },
    }
}
