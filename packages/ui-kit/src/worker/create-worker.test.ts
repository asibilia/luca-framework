import { describe, expect, it, spyOn } from 'bun:test'
import { Effect, Layer } from 'effect'

import { createWorker, type RenderHandler } from './create-worker.ts'
import { BASE_HEADERS } from './security.ts'
import { defineServerApp } from './server-app.ts'

import {
    fixtureEnv,
    fixtureServerApp,
    requestWithSession,
    routes as fixtureRoutes,
} from '../../testing/worker-fixture-app.ts'
import * as logic from '../logic/index.ts'
import { NOT_FOUND_PAGE_LOCAL } from '../logic/path.ts'
import { DEFAULT_SESSIONS_CRON } from '../logic/resources.ts'
import type { RouteTable } from '../logic/route-table.ts'
import { Guard, type GuardAnswer, type GuardInput } from '../server/guard.ts'
import * as server from '../server/index.ts'
import { runEffectResult } from '../server/run-effect.ts'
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

const SERVER_ERROR_BODY =
    '\x3C!doctype html\x3E\x3Cmeta charset="utf-8"\x3E\x3Ctitle\x3EServer error\x3C/title\x3E\x3Ch1\x3EServer error\x3C/h1\x3E\x3Cp\x3ESomething went wrong. Try again later.\x3C/p\x3E'

/**
 * A Worker over the fixture app plus an `Admin` page, guarded by `guard`;
 * it records the guard's inputs, the render calls and the page modules
 * loaded.
 */
function guardedWorker(
    guard: (input: GuardInput) => Effect.Effect<GuardAnswer>
) {
    const inputs: GuardInput[] = []
    const calls: RenderCall[] = []
    const loaded: string[] = []
    const pageOf = (tag: string) => () => {
        loaded.push(tag)
        return Promise.resolve({ default: () => null })
    }
    const routes = {
        ...fixtureRoutes,
        Account: { ...fixtureRoutes.Account, page: pageOf('Account') },
        Admin: { path: '/admin', render: 'ssr', page: pageOf('Admin') },
    } as const satisfies RouteTable
    const render: RenderHandler = async (request, options) => {
        calls.push({ ...options, url: request.url })
        return new Response('<html>page</html>', {
            headers: { 'Content-Type': 'text/html' },
        })
    }
    const app = createWorker({
        app: defineServerApp({
            ...fixtureServerApp(),
            routes,
            guard: (input: GuardInput) => {
                inputs.push(input)
                return guard(input)
            },
        }),
        render,
    })
    const ctx = { waitUntil: () => {} }
    return {
        inputs,
        calls,
        loaded,
        fetch: (request: Request, db = fakeD1()) =>
            app.fetch(request, fixtureEnv(db), ctx),
    }
}

describe('createWorker: the route guard', () => {
    it('a request to family.example.com reaches the guard with that host, and a 301 to /trainers keeps the host', async () => {
        const w = guardedWorker(({ url }) =>
            Effect.succeed(
                url.host === 'family.example.com'
                    ? Guard.redirect({ to: '/trainers', status: 301 })
                    : Guard.render()
            )
        )
        const response = await w.fetch(
            new Request('https://family.example.com/')
        )
        expect(w.inputs[0]?.url.host).toBe('family.example.com')
        expect(response.status).toBe(301)
        expect(response.headers.get('Location')).toBe(
            'https://family.example.com/trainers'
        )
        expect(response.headers.get('Cache-Control')).toBe('private, no-store')
        expect(w.calls).toHaveLength(0)
    })

    it('an unknown path reaches the guard as NoRoute: render 410 gives the NotFound page with 410, render() with 404', async () => {
        const w = guardedWorker(({ url }) =>
            Effect.succeed(
                url.pathname === '/p/old-token'
                    ? Guard.render({ status: 410 })
                    : Guard.render()
            )
        )
        const gone = await w.fetch(
            new Request('https://example.com/p/old-token')
        )
        expect(w.inputs[0]?.route).toEqual({ _tag: 'NoRoute' })
        expect(gone.status).toBe(410)
        expect(gone.headers.get('Cache-Control')).toBe('private, no-store')
        const missing = await w.fetch(new Request('https://example.com/p/new'))
        expect(w.inputs[1]?.route).toEqual({ _tag: 'NoRoute' })
        expect(missing.status).toBe(404)
        expect(w.calls).toHaveLength(2)
    })

    it('Guard.notFound on /admin for a signed-in non-admin renders the NotFound page with 404, never the admin page', async () => {
        const w = guardedWorker(({ route, session }) =>
            Effect.gen(function* () {
                if (route._tag !== 'Page' || route.tag !== 'Admin')
                    return Guard.render()
                const state = yield* session
                return state._tag === 'SignedIn' && state.user_id === 'u-admin'
                    ? Guard.render()
                    : Guard.notFound()
            })
        )
        const db = fakeD1()
        const player = await w.fetch(
            await requestWithSession({
                db,
                url: 'http://127.0.0.1:4849/admin',
                user_id: 'u-player',
            }),
            db
        )
        expect(w.inputs[0]?.route).toMatchObject({
            _tag: 'Page',
            tag: 'Admin',
        })
        expect(player.status).toBe(404)
        expect(player.headers.get('Cache-Control')).toBe('private, no-store')
        expect(w.calls).toHaveLength(1)
        // The router reads this marker and resolves the NotFound route, not Admin.
        expect(w.calls[0]?.event.locals[NOT_FOUND_PAGE_LOCAL]).toBe(true)
        expect(w.loaded).not.toContain('Admin')

        const admin = await w.fetch(
            await requestWithSession({
                db,
                url: 'http://127.0.0.1:4849/admin',
                user_id: 'u-admin',
            }),
            db
        )
        expect(admin.status).toBe(200)
        expect(w.calls[1]?.event.locals).not.toHaveProperty(
            NOT_FOUND_PAGE_LOCAL
        )
    })

    it('signed out on an auth-required page answers the 303 and never calls the guard', async () => {
        const w = guardedWorker(() => Effect.succeed(Guard.render()))
        const response = await w.fetch(
            new Request('http://127.0.0.1:4849/account')
        )
        expect(response.status).toBe(303)
        expect(response.headers.get('Location')).toBe(
            '/sign-in?next=%2Faccount'
        )
        expect(w.inputs).toHaveLength(0)
        await w.fetch(new Request('http://127.0.0.1:4849/'))
        expect(w.inputs).toHaveLength(1)
    })

    it('a guard that throws synchronously answers 500 with the fixed body and headers and loads no page', async () => {
        const errors = spyOn(console, 'error').mockImplementation(() => {})
        const w = guardedWorker(() => {
            throw new Error('guard bug')
        })
        const response = await w.fetch(
            new Request('http://127.0.0.1:4849/admin')
        )
        const firstArgs = errors.mock.calls.map((call) => call[0])
        errors.mockRestore()
        expect(response.status).toBe(500)
        expect(await response.text()).toBe(SERVER_ERROR_BODY)
        for (const [name, value] of Object.entries(BASE_HEADERS))
            expect(response.headers.get(name)).toBe(value)
        expect(response.headers.get('Content-Type')).toBe(
            'text/html; charset=utf-8'
        )
        expect(response.headers.get('Content-Security-Policy')).toBe(
            "default-src 'none'; base-uri 'none'; frame-ancestors 'none'"
        )
        expect(response.headers.get('Cache-Control')).toBe('private, no-store')
        expect(firstArgs).toContain('[ui-kit guard] defect on /admin')
        expect(w.calls).toHaveLength(0)
        expect(w.loaded).toEqual([])
    })

    it('a guard whose Effect dies answers 500 with the fixed body and headers and loads no page', async () => {
        const errors = spyOn(console, 'error').mockImplementation(() => {})
        const w = guardedWorker(() => Effect.die(new Error('guard bug')))
        const response = await w.fetch(
            new Request('http://127.0.0.1:4849/admin')
        )
        const firstArgs = errors.mock.calls.map((call) => call[0])
        errors.mockRestore()
        expect(response.status).toBe(500)
        expect(await response.text()).toBe(SERVER_ERROR_BODY)
        for (const [name, value] of Object.entries(BASE_HEADERS))
            expect(response.headers.get(name)).toBe(value)
        expect(response.headers.get('Content-Type')).toBe(
            'text/html; charset=utf-8'
        )
        expect(response.headers.get('Content-Security-Policy')).toBe(
            "default-src 'none'; base-uri 'none'; frame-ancestors 'none'"
        )
        expect(response.headers.get('Cache-Control')).toBe('private, no-store')
        expect(firstArgs).toContain('[ui-kit guard] defect on /admin')
        expect(w.calls).toHaveLength(0)
        expect(w.loaded).toEqual([])
    })
})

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

/**
 * A Worker whose `render` stands in for Solid's server-function handler:
 * a POST to `/_server` reads its one-file form data and answers a demo
 * upload function's `Result` (`decodeUpload`, then the file's name and
 * size) as JSON. `calls` counts the requests that reached it.
 */
function uploadWorker() {
    const calls: string[] = []
    const receive = server.decodeUpload({
        accept: ['.dsv', '.sav'],
        maxBytes: 1_048_576,
    })
    const render: RenderHandler = async (request) => {
        calls.push(request.url)
        const form = await request.formData().catch(() => undefined)
        if (form === undefined) {
            return new Response('no form data', { status: 400 })
        }
        const [raw] = [...form.values()]
        const result = await runEffectResult({
            effect: Effect.map(receive(raw), ({ name, size, bytes }) => ({
                name,
                size,
                bytes: bytes.length,
            })),
            layer: Layer.empty,
        })
        return Response.json(result)
    }
    const app = createWorker({ app: fixtureServerApp(), render })
    return {
        calls,
        fetch: (request: Request) =>
            app.fetch(request, fixtureEnv(), { waitUntil: () => {} }),
    }
}

const SERVER_URL = 'http://127.0.0.1:4849/_server?id=saves-upload'

describe('createWorker uploads', () => {
    it('a 524288-byte game.dsv POSTed to a demo upload function comes back as its Ok result with size 524288', async () => {
        const w = uploadWorker()
        const body = new FormData()
        body.append('1', new File([new Uint8Array(524_288)], 'game.dsv'))
        const response = await w.fetch(
            new Request(SERVER_URL, { method: 'POST', body })
        )
        expect(response.status).toBe(200)
        expect(await response.json()).toEqual({
            _tag: 'Ok',
            value: { name: 'game.dsv', size: 524_288, bytes: 524_288 },
        })
    })

    it('refuses a /_server POST whose Content-Length is over 10551296 with a 413 before the server function runs', async () => {
        const over = new Request(SERVER_URL, {
            method: 'POST',
            headers: { 'Content-Length': '10551297' },
        })
        expect(over.headers.get('Content-Length')).toBe('10551297')
        const w = uploadWorker()
        const refused = await w.fetch(over)
        expect(refused.status).toBe(413)
        expect(await refused.text()).toBe(
            'upload: the request body is over 10551296 bytes.'
        )
        expect(refused.headers.get('Content-Type')).toBe(
            'text/plain; charset=utf-8'
        )
        expect(refused.headers.get('Cache-Control')).toBe('no-store')
        expect(w.calls).toEqual([])

        const atLimit = await w.fetch(
            new Request(SERVER_URL, {
                method: 'POST',
                headers: { 'Content-Length': '10551296' },
            })
        )
        expect(atLimit.status).not.toBe(413)
        expect(w.calls).toHaveLength(1)
    })
})
