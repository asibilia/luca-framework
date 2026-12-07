import { describe, expect, it } from 'bun:test'

import { createWorker, type RenderHandler } from './create-worker.ts'

import {
    fixtureEnv,
    fixtureServerApp,
    requestWithSession,
} from '../../testing/worker-fixture-app.ts'
import * as logic from '../logic/index.ts'
import { DEFAULT_SESSIONS_CRON } from '../logic/resources.ts'
import { fakeD1 } from '../test/fake-bindings.ts'

type RenderCall = Parameters<RenderHandler>[1] & { readonly url: string }

/** A Worker over the fixture app with a fake Solid `render` that records its calls. */
function worker(
    html = '<html><script>boot()</script></html>',
    live?: (request: Request) => Promise<Response> | undefined
) {
    const calls: RenderCall[] = []
    const render: RenderHandler = async (request, options) => {
        calls.push({ ...options, url: request.url })
        return new Response(html, {
            headers: {
                'Content-Type': 'text/html',
                'Server-Timing': 'solid-shell;dur=1',
            },
        })
    }
    const ctx = { waitUntil: () => {} }
    const app = createWorker({ app: fixtureServerApp(), render, live })
    const env = fixtureEnv()
    return {
        calls,
        env,
        fetch: (path: string, init?: RequestInit) =>
            app.fetch(
                new Request(`http://127.0.0.1:4849${path}`, init),
                env,
                ctx
            ),
        fetchRequest: (request: Request, db: ReturnType<typeof fakeD1>) =>
            app.fetch(request, fixtureEnv(db), ctx),
        scheduled: app.scheduled,
    }
}

describe('createWorker', () => {
    it('SSR pages: rendered with a fresh nonce in the CSP, the base headers, Server-Timing stripped, the session on locals', async () => {
        const w = worker()
        const response = await w.fetch('/live')
        expect(response.status).toBe(200)
        const call = w.calls[0]
        expect(call?.renderMode).toBe('stream')
        expect(call?.nonce).toEqual(expect.any(String))
        expect(call?.event.locals).toMatchObject({
            env: w.env,
            session: { _tag: 'SignedOut' },
        })
        expect(response.headers.get('Content-Security-Policy')).toContain(
            `'nonce-${call?.nonce}'`
        )
        expect(response.headers.get('Referrer-Policy')).toBe('no-referrer')
        expect(response.headers.has('Server-Timing')).toBe(false)
        expect(response.headers.get('Cache-Control')).toBe('private, no-cache')

        const fn = await w.fetch('/_server?id=x', { method: 'POST' })
        expect(fn.headers.get('Cache-Control')).toBe('no-store')
        expect(w.calls[1]?.renderMode).toBe('async')
    })

    it('404 split: unknown page paths and missing records render the NotFound/page with 404; asset paths get the static 404 with no render', async () => {
        const w = worker()
        expect((await w.fetch('/nope')).status).toBe(404)
        expect((await w.fetch('/plans/missing')).status).toBe(404)
        expect((await w.fetch('/plans/voltar-main')).status).toBe(200)
        expect(w.calls).toHaveLength(3)
        const asset = await w.fetch('/assets/app-abc.js')
        expect(asset.status).toBe(404)
        expect(asset.headers.get('Content-Security-Policy')).toBe(
            "default-src 'none'; base-uri 'none'; frame-ancestors 'none'"
        )
        expect(w.calls).toHaveLength(3)
    })

    it('auth pages redirect to sign-in without rendering; signed in they render private, no-store', async () => {
        const w = worker()
        const redirect = await w.fetch('/account')
        expect(redirect.status).toBe(303)
        expect(redirect.headers.get('Location')).toBe(
            '/sign-in?next=%2Faccount'
        )
        expect(w.calls).toHaveLength(0)

        const db = fakeD1()
        const page = await w.fetchRequest(
            await requestWithSession({
                db,
                url: 'http://127.0.0.1:4849/account',
                user_id: 'u-voltar',
            }),
            db
        )
        expect(page.status).toBe(200)
        expect(page.headers.get('Cache-Control')).toBe('private, no-store')
        expect(w.calls[0]?.event.locals.session).toMatchObject({
            _tag: 'SignedIn',
        })
    })

    it('prerendered pages render whole with no nonce and a CSP of their inline scripts’ hashes', async () => {
        const w = worker()
        const response = await w.fetch('/docs')
        expect(w.calls[0]).toMatchObject({ nonce: null, renderMode: 'async' })
        const csp = response.headers.get('Content-Security-Policy') ?? ''
        expect(csp).toMatch(/script-src 'self' 'sha256-[^']+' /)
        expect(csp).not.toContain('nonce-')
        expect(await response.text()).toContain('boot()')
    })

    it("the app's security table shapes the CSP of SSR and prerendered pages alike", async () => {
        const app = createWorker({
            app: {
                ...fixtureServerApp(),
                security: logic.defineSecurity({
                    cspHosts: { img: ['https://wow.zamimg.com'] },
                    wasm: true,
                    blobWorkers: true,
                }),
            },
            render: async () =>
                new Response('<html><script>boot()</script></html>', {
                    headers: { 'Content-Type': 'text/html' },
                }),
        })
        const ctx = { waitUntil: () => {} }
        for (const path of ['/live', '/docs']) {
            const response = await app.fetch(
                new Request(`http://127.0.0.1:4849${path}`),
                fixtureEnv(),
                ctx
            )
            const csp = response.headers.get('Content-Security-Policy') ?? ''
            expect(csp).toContain("img-src 'self' data: https://wow.zamimg.com")
            expect(csp).toContain("'wasm-unsafe-eval'")
            expect(csp).toContain("worker-src 'self' blob:")
        }
    })

    it('live routes answer first; scheduled runs the sessions cleanup on its cron', async () => {
        const w = worker(undefined, (request) =>
            new URL(request.url).pathname === '/live/room'
                ? Promise.resolve(new Response(null, { status: 204 }))
                : undefined
        )
        expect((await w.fetch('/live/room')).status).toBe(204)
        expect(w.calls).toHaveLength(0)

        const db = fakeD1()
        await requestWithSession({
            db,
            url: 'http://127.0.0.1:4849/',
            user_id: 'u-old',
            expiresMs: Date.now() - 1000,
        })
        const info = console.info
        console.info = () => {}
        try {
            await w.scheduled({ cron: DEFAULT_SESSIONS_CRON }, fixtureEnv(db))
        } finally {
            console.info = info
        }
        expect(db.db.query('SELECT * FROM sessions').all()).toEqual([])
    })
})
