import {
    classifyPath,
    createWorker,
    defineServerApp,
    finishPage,
    prepareAppRequest,
    renderModeFor,
} from '@alecsibilia/ui-kit/worker'
import { describe, expect, it } from 'bun:test'
import { Effect } from 'effect'

import { serverApp } from './server-app.ts'

import { routes } from '../src/routes.ts'
import { signInProgram } from '../src/server/programs/account.programs.ts'
import {
    callProgram,
    fakeAppEnv,
    fakeDemoD1,
    withCookie,
} from '../tests/support/fake-app-env.ts'

const at = (path: string) => `http://127.0.0.1:5400${path}`

describe("the demo's server app: page status, the sign-in guard and its pages", () => {
    it('/plans/<unknown> is 404, a known plan and other pages are 200; with no bindings a probe never claims 404', async () => {
        const env = fakeAppEnv()
        const statusOf = async (path: string, e: unknown = env) =>
            (
                await prepareAppRequest({
                    app: serverApp,
                    request: new Request(at(path)),
                    env: e,
                })
            ).status
        expect(await statusOf('/plans/nope')).toBe(404)
        expect(await statusOf('/plans/nope?tab=stats')).toBe(404)
        expect(await statusOf('/plans/voltar-main')).toBe(200)
        expect(await statusOf('/')).toBe(200)
        // The failed probe's defect is logged server-side; keep it out of the run.
        const log = console.error
        console.error = () => {}
        try {
            expect(await statusOf('/plans/nope', {})).toBe(200)
        } finally {
            console.error = log
        }
    })

    it('/account without a session redirects to sign-in with ?next=; with one it renders privately', async () => {
        const db = fakeDemoD1()
        const env = fakeAppEnv({ DB: db })
        const anonymous = await prepareAppRequest({
            app: serverApp,
            request: new Request(at('/account?tab=x')),
            env,
        })
        expect(anonymous.prelude._tag).toBe('Respond')
        if (anonymous.prelude._tag === 'Respond') {
            expect(anonymous.prelude.response.status).toBe(303)
            expect(anonymous.prelude.response.headers.get('Location')).toBe(
                '/sign-in?next=%2Faccount%3Ftab%3Dx'
            )
        }

        const signed = await callProgram(
            signInProgram({ display_name: 'Voltar' }),
            { env }
        )
        const page = await prepareAppRequest({
            app: serverApp,
            request: withCookie(at('/account'), signed.record.cookies[0]!),
            env,
        })
        expect(page.prelude).toMatchObject({
            _tag: 'Render',
            session: { _tag: 'SignedIn' },
        })
        expect(
            finishPage({
                response: new Response('<html>'),
                prelude: page.prelude,
            }).headers.get('Cache-Control')
        ).toBe('private, no-store')
    })

    it("the demo's guard moves the old /plan/<id> path to /plans/<id> with a 301", async () => {
        const rendered: string[] = []
        const worker = createWorker({
            app: serverApp,
            render: async (request) => {
                rendered.push(request.url)
                return new Response('<html></html>', {
                    headers: { 'Content-Type': 'text/html' },
                })
            },
        })
        const response = await worker.fetch(
            new Request(at('/plan/voltar-main')),
            fakeAppEnv(),
            { waitUntil: () => {} }
        )
        expect(response.status).toBe(301)
        expect(response.headers.get('Location')).toBe(at('/plans/voltar-main'))
        expect(response.headers.get('Cache-Control')).toBe('private, no-store')
        expect(rendered).toEqual([])
    })

    it('a no-JS kit Form submit posts to its server function and never calls the guard', async () => {
        let guardCalls = 0
        const app = defineServerApp({
            ...serverApp,
            guard: () =>
                Effect.sync(() => {
                    guardCalls += 1
                    return { _tag: 'Render', status: 200 } as const
                }),
        })
        const env = fakeAppEnv()
        const submit = new Request(at('/_server?id=account-sign-in'), {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                display_name: 'Voltar',
                next: '/account',
            }).toString(),
        })
        const prepared = await prepareAppRequest({ app, request: submit, env })
        expect(prepared.kind._tag).toBe('ServerFunction')
        expect(guardCalls).toBe(0)
        await prepareAppRequest({ app, request: new Request(at('/')), env })
        expect(guardCalls).toBe(1)
    })

    it("classifies the demo's paths: its pages, the NotFound page, static 404s", () => {
        const kind = (path: string, method = 'GET') =>
            classifyPath({ routes, pathname: path, method })
        expect(kind('/')).toMatchObject({
            _tag: 'Page',
            route: { tag: 'LiveDemo', auth: 'public' },
        })
        expect(kind('/account')).toMatchObject({
            _tag: 'Page',
            route: { tag: 'Account', auth: 'required' },
        })
        expect(kind('/architecture')).toMatchObject({
            _tag: 'Page',
            route: { tag: 'Architecture', mode: 'prerender' },
        })
        // Every demo page is sent whole (no streamed route).
        for (const path of ['/', '/account', '/sign-in', '/plans/x', '/nope']) {
            expect(renderModeFor(kind(path))).toBe('async')
        }
        // An encoded slash in a param matches no route: the NotFound page (404).
        expect(kind('/plans/a%2Fb')).toEqual({ _tag: 'NotFoundPage' })
        expect(kind('/plans/a%20b')._tag).toBe('Page')
        expect(kind('/nope', 'POST')._tag).toBe('NotFoundStatic')
        expect(kind('/assets/app-abc.js')._tag).toBe('NotFoundStatic')
    })
})
