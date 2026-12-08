import { describe, expect, it } from 'bun:test'

import { guardOutcome } from './guard.ts'

import { Guard } from '../server/index.ts'

const url = new URL('https://next.example.com/t/9?x=1')
const page = { _tag: 'Page', tag: 'Trainer', params: { id: '9' } } as const
const noRoute = { _tag: 'NoRoute' } as const
const signInLocation = (target: URL) =>
    `/sign-in?next=${encodeURIComponent(`${target.pathname}${target.search}`)}`

const outcome = (
    answer: Parameters<typeof guardOutcome>[0]['answer'],
    route: Parameters<typeof guardOutcome>[0]['route']
) => guardOutcome({ answer, url, route, signInLocation })

describe('guardOutcome', () => {
    it('Render 200: the matched page, or NotFound 404 with no route', () => {
        expect(outcome(Guard.render(), page)).toEqual({
            _tag: 'Render',
            page: 'Matched',
            status: 200,
        })
        expect(outcome(Guard.render(), noRoute)).toEqual({
            _tag: 'Render',
            page: 'NotFound',
            status: 404,
        })
    })

    it('Render 410: the matched page, or NotFound 410 with no route', () => {
        expect(outcome(Guard.render({ status: 410 }), page)).toEqual({
            _tag: 'Render',
            page: 'Matched',
            status: 410,
        })
        expect(outcome(Guard.render({ status: 410 }), noRoute)).toEqual({
            _tag: 'Render',
            page: 'NotFound',
            status: 410,
        })
    })

    it('NotFound: the NotFound page with 404, for either route', () => {
        const expected = {
            _tag: 'Render',
            page: 'NotFound',
            status: 404,
        } as const
        expect(outcome(Guard.notFound(), page)).toEqual(expected)
        expect(outcome(Guard.notFound(), noRoute)).toEqual(expected)
    })

    it('Redirect: a path resolves against the request URL, for either route', () => {
        for (const route of [page, noRoute]) {
            const result = outcome(
                Guard.redirect({ to: '/trainers/abc', status: 301 }),
                route
            )
            if (result._tag !== 'Respond') throw new Error('expected Respond')
            expect(result.response.status).toBe(301)
            expect(result.response.headers.get('Location')).toBe(
                'https://next.example.com/trainers/abc'
            )
        }
    })

    it('Redirect: an https URL keeps its absolute Location', () => {
        const result = outcome(
            Guard.redirect({ to: 'https://example.com/trainers', status: 308 }),
            page
        )
        if (result._tag !== 'Respond') throw new Error('expected Respond')
        expect(result.response.status).toBe(308)
        expect(result.response.headers.get('Location')).toBe(
            'https://example.com/trainers'
        )
    })

    it('SignIn: a 303 to the sign-in location with next, for either route', () => {
        for (const route of [page, noRoute]) {
            const result = outcome(Guard.signIn(), route)
            if (result._tag !== 'Respond') throw new Error('expected Respond')
            expect(result.response.status).toBe(303)
            expect(result.response.headers.get('Location')).toBe(
                signInLocation(url)
            )
        }
    })

    it('every Respond is private, no-store, and a 3xx body is empty', async () => {
        const answers = [
            Guard.redirect({ to: '/a', status: 301 }),
            Guard.redirect({ to: '/a', status: 302 }),
            Guard.redirect({ to: '/a', status: 307 }),
            Guard.signIn(),
        ]
        for (const answer of answers) {
            const result = outcome(answer, page)
            if (result._tag !== 'Respond') throw new Error('expected Respond')
            expect(result.response.headers.get('Cache-Control')).toBe(
                'private, no-store'
            )
            expect(await result.response.text()).toBe('')
        }
    })
})
