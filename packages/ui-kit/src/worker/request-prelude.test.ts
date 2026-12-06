import { describe, expect, it } from 'bun:test'

import { classifyPath, DEFAULT_SIGN_IN, signInLocation } from './page-routes.ts'
import {
    ensureCacheControl,
    finishPage,
    prepareRequest,
} from './request-prelude.ts'

import {
    requestWithSession,
    routes,
    sessions,
} from '../../testing/worker-fixture-app.ts'
import { SIGNED_OUT } from '../server/session.ts'
import { fakeD1 } from '../test/fake-bindings.ts'

const prelude = (request: Request, db = fakeD1()) =>
    prepareRequest({
        request,
        kind: classifyPath({
            routes,
            pathname: new URL(request.url).pathname,
            method: request.method,
        }),
        nowMs: Date.now(),
        sessions,
        db: () => db,
        signInLocation: (url) =>
            signInLocation({ routes, signIn: DEFAULT_SIGN_IN, url }),
    })

describe('route guard and page prelude', () => {
    it('an auth-required page with no session redirects to sign-in with ?next=, before any render', async () => {
        const result = await prelude(
            new Request('http://127.0.0.1:4849/account?tab=x')
        )
        if (result._tag !== 'Respond') throw new Error('expected a redirect')
        expect(result.response.status).toBe(303)
        expect(result.response.headers.get('Location')).toBe(
            '/sign-in?next=%2Faccount%3Ftab%3Dx'
        )
        expect(result.response.headers.get('Cache-Control')).toBe('no-store')
    })

    it('an auth-required page resolves the session first; with one it renders private, no-store', async () => {
        const db = fakeD1()
        const request = await requestWithSession({
            db,
            url: 'http://127.0.0.1:4849/account',
            user_id: 'u-voltar',
        })
        const result = await prelude(request, db)
        expect(result).toMatchObject({
            _tag: 'Render',
            session: { _tag: 'SignedIn', user_id: 'u-voltar' },
        })
        expect(db.sessionLookups()).toBe(1)
        expect(
            finishPage({
                response: new Response('<html>'),
                prelude: result,
            }).headers.get('Cache-Control')
        ).toBe('private, no-store')
    })

    it('public pages: anonymous is private, no-cache; with a cookie the session stays lazy (no D1) and the page is private, no-store', async () => {
        const anonymous = await prelude(new Request('http://127.0.0.1:4849/'))
        expect(anonymous).toMatchObject({ _tag: 'Render', session: SIGNED_OUT })
        expect(
            finishPage({
                response: new Response('x'),
                prelude: anonymous,
            }).headers.get('Cache-Control')
        ).toBe('private, no-cache')

        const db = fakeD1()
        const request = await requestWithSession({
            db,
            url: 'http://127.0.0.1:4849/',
            user_id: 'u-voltar',
        })
        const lazy = await prelude(request, db)
        expect(lazy).toMatchObject({
            _tag: 'Render',
            session: { _tag: 'Lazy' },
        })
        expect(
            finishPage({
                response: new Response('x'),
                prelude: lazy,
            }).headers.get('Cache-Control')
        ).toBe('private, no-store')
        expect(db.sessionLookups()).toBe(0)
        expect(
            ensureCacheControl(new Response('x')).headers.get('Cache-Control')
        ).toBe('no-store')
    })
})
