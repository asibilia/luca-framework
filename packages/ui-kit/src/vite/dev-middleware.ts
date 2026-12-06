import type { StartMiddleware } from '@solidjs/vite-plugin'
import config from 'virtual:ui-kit/dev-config'
import { serverApp } from 'virtual:ui-kit/server-app'

import { devPlatform } from './dev-platform.ts'

import { renderModeFor } from '../worker/page-routes.ts'
import { finishPage } from '../worker/request-prelude.ts'
import { notFoundResponse, withStatus } from '../worker/security.ts'
import { prepareAppRequest } from '../worker/server-app.ts'

/**
 * Dev only (`vite dev`; the kit's Vite plugin sets it as the Solid plugin's
 * `start.middleware`). `vite dev` runs pages and server functions in Node,
 * not workerd, so there is no Worker `env`: this gives each request the
 * local platform's bindings (`devPlatform`) on `locals.env` / `locals.ctx`,
 * and runs the same request prelude, page status probe and 404 split as
 * the Worker (`prepareAppRequest`), so `vite dev` and workerd answer alike.
 * Vite serves real modules and `public/` files before this runs.
 */
const devMiddleware: StartMiddleware = async (event, next) => {
    const { env, ctx } = await devPlatform(config.local, config.names)
    const { kind, prelude, status } = await prepareAppRequest({
        app: serverApp,
        request: event.request,
        env,
    })
    if (kind._tag === 'NotFoundStatic') return notFoundResponse()
    if (prelude._tag === 'Respond') return prelude.response
    event.locals.env = env
    event.locals.ctx = ctx
    event.locals.session = prelude.session
    event.locals.formFlash = prelude.formFlash
    // Like the Worker: whole pages render whole (`renderMode: "async"`).
    if (kind._tag === 'Page') event.renderMode = renderModeFor(kind)
    const response = await next()
    if (kind._tag === 'ServerFunction') return response
    const page = finishPage({
        response: new Response(response.body, response),
        prelude,
    })
    return kind._tag === 'NotFoundPage' || status === 404
        ? withStatus({ response: page, status: 404 })
        : page
}

export default devMiddleware
