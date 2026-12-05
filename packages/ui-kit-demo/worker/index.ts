/// <reference types="@solidjs/vite-plugin/virtual-modules" />
/**
 * The Worker entry (`main` in the Alchemy stack; the ssr build's input, so
 * it is `dist/server/server.js`). The kit's `createWorker` owns the request
 * (session prelude, security headers, the 404 split, page status probes,
 * the sessions cleanup cron); this file only hands it the demo's server
 * side, Solid's renderer and the Durable Object routes, and exports the
 * Durable Object classes.
 */
import { createWorker } from '@alecsibilia/ui-kit/worker'
import { handleRequest } from 'virtual:solid-ssr-handler'

import { routeLive } from './live.ts'
import { serverApp } from './server-app.ts'

export { FeedChannel, LiveRoom } from './objects.ts'

export default createWorker({
    app: serverApp,
    render: handleRequest,
    live: (request, env) => routeLive(request, env),
})
