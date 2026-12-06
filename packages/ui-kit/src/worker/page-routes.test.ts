import { describe, expect, it } from 'bun:test'

import {
    classifyPath,
    DEFAULT_SIGN_IN,
    isServerFunctionPath,
    pageRoute,
    RenderMode,
    renderModeFor,
    signInLocation,
} from './page-routes.ts'

import { routes } from '../../testing/worker-fixture-app.ts'

describe('page routes from the route table', () => {
    it('knows its pages; nothing else is a page', () => {
        expect(pageRoute({ routes, pathname: '/' })?.mode).toBe(RenderMode.Ssr)
        expect(pageRoute({ routes, pathname: '/docs' })?.mode).toBe(
            RenderMode.Prerender
        )
        expect(pageRoute({ routes, pathname: '/docs/' })?.mode).toBe(
            RenderMode.Prerender
        )
        expect(pageRoute({ routes, pathname: '/nope' })).toBeUndefined()
        expect(pageRoute({ routes, pathname: '/favicon.ico' })).toBeUndefined()
        expect(isServerFunctionPath('/_server')).toBe(true)
        expect(isServerFunctionPath('/_serverless')).toBe(false)
    })

    it('classifies paths: pages, server functions, the NotFound page for page paths, a static 404 otherwise; whole unless the route streams', () => {
        expect(
            classifyPath({ routes, pathname: '/account', method: 'GET' })
        ).toEqual({
            _tag: 'Page',
            route: {
                tag: 'Account',
                mode: RenderMode.Ssr,
                auth: 'required',
                ssr: 'whole',
            },
        })
        expect(
            renderModeFor(
                classifyPath({ routes, pathname: '/', method: 'GET' })
            )
        ).toBe('async')
        expect(
            renderModeFor(
                classifyPath({ routes, pathname: '/nope', method: 'GET' })
            )
        ).toBe('async')
        expect(
            renderModeFor(
                classifyPath({ routes, pathname: '/live', method: 'GET' })
            )
        ).toBe('stream')
        const tag = (path: string, method = 'GET') =>
            classifyPath({ routes, pathname: path, method })._tag
        expect(tag('/nope')).toBe('NotFoundPage')
        expect(tag('/a/b/', 'HEAD')).toBe('NotFoundPage')
        expect(tag('/plans/a%2Fb')).toBe('NotFoundPage')
        expect(tag('/plans/a%20b')).toBe('Page')
        expect(tag('/nope', 'POST')).toBe('NotFoundStatic')
        expect(tag('/assets/app-abc.js')).toBe('NotFoundStatic')
        expect(tag('/assets/no-extension')).toBe('NotFoundStatic')
        expect(tag('/robots.txt')).toBe('NotFoundStatic')
        expect(tag('/_server/x')).toBe('ServerFunction')
        expect(tag('/_server', 'POST')).toBe('ServerFunction')
    })

    it('signInLocation: the sign-in path with the original path and search as ?next=, or a throw without one', () => {
        expect(
            signInLocation({
                routes,
                signIn: DEFAULT_SIGN_IN,
                url: new URL('https://x.example/account?tab=1'),
            })
        ).toBe('/sign-in?next=%2Faccount%3Ftab%3D1')
        expect(() =>
            signInLocation({
                routes,
                signIn: { route: 'Login', nextParam: 'next' },
                url: new URL('https://x.example/account'),
            })
        ).toThrow('no "Login" route')
    })
})
