import { describe, expect, it } from 'bun:test'

import {
    formActionHandler,
    readFormFlash,
    safeLocalPath,
} from './form-actions.ts'

import { err, ok } from '../logic/result.ts'

/*
 * The no-JS form protocol (`formActionHandler`, installed as Solid's
 * `handleNoJS`): what a `<form method="post" action={fn.url}>` gets back.
 */

const ACTION = 'http://127.0.0.1:4849/_server/abc'

/** An urlencoded form post, and the body as Solid hands it to the function. */
function formPost(fields: Record<string, string>) {
    const request = new Request(ACTION, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(fields),
    })
    return { request, form: new URLSearchParams(fields) }
}

describe('no-JS form protocol (formActionHandler)', () => {
    it('Ok: 303 to _next (else _return), no-store', async () => {
        const { request, form } = formPost({
            display_name: 'A',
            _return: '/sign-in?next=x',
            _next: '/account',
        })
        const response = await formActionHandler(
            ok({ user_id: 'u' }),
            request,
            [form]
        )
        expect(response.status).toBe(303)
        expect(response.headers.get('Location')).toBe('/account')
        expect(response.headers.get('Cache-Control')).toBe('no-store')
    })

    it('Err: 303 back to _return (never _next)', async () => {
        const { request, form } = formPost({
            _return: '/sign-in?next=%2Faccount',
            _next: '/account',
        })
        const failed = err({
            _tag: 'ValidationFailed',
            message: 'x',
            field_errors: [],
        })
        const response = await formActionHandler(failed, request, [form])
        expect(response.status).toBe(303)
        expect(response.headers.get('Location')).toBe(
            '/sign-in?next=%2Faccount'
        )
    })

    it('refuses open redirects', async () => {
        const { request, form } = formPost({
            _return: '//evil.example/x',
            _next: 'https://evil.example',
        })
        const response = await formActionHandler(ok(1), request, [form])
        expect(response.headers.get('Location')).toBe('/')
        expect(
            safeLocalPath({ raw: '/a?b#c', origin: 'https://x.example' })
        ).toBe('/a?b#c')
        expect(
            safeLocalPath({
                raw: '/\\evil.example',
                origin: 'https://x.example',
            })
        ).toBeUndefined()
        expect(
            safeLocalPath({
                raw: 'javascript:alert(1)',
                origin: 'https://x.example',
            })
        ).toBeUndefined()
    })

    it('the flash round-trips: the next render reads the values and the Err; a tampered one reads as none', async () => {
        // Solid's flash cookie is encrypted with the build's secret.
        if (!Reflect.has(globalThis, '__SOLID_SECRET__'))
            Reflect.set(
                globalThis,
                '__SOLID_SECRET__',
                'test-secret-0123456789abcdef0123456789abcdef'
            )
        const { request, form } = formPost({
            display_name: '!!',
            _return: '/sign-in',
        })
        const failed = err({
            _tag: 'ValidationFailed',
            message: 'x',
            field_errors: [{ field: 'display_name', message: 'bad' }],
        })
        const response = await formActionHandler(failed, request, [form])
        const cookie = response.headers
            .getSetCookie()
            .find((c) => c.startsWith('flash='))
        expect(cookie).toBeDefined()
        const next = new Request('http://127.0.0.1:4849/sign-in', {
            headers: { cookie: cookie?.split(';')[0] ?? '' },
        })
        expect(await readFormFlash(next)).toEqual({
            present: true,
            flash: {
                action: '/_server/abc',
                values: { display_name: '!!' },
                outcome: { _tag: 'Returned', result: failed },
            },
        })
        const tampered = await readFormFlash(
            new Request('http://127.0.0.1:4849/', {
                headers: { cookie: 'flash=1.AAAA' },
            })
        )
        expect(tampered).toEqual({ present: true, flash: undefined })
    })

    it('non-form callers at the bare address get JSON, not a redirect', async () => {
        const request = new Request(ACTION, { method: 'POST' })
        const response = await formActionHandler(ok(1), request, [])
        expect(response.status).toBe(200)
        expect(await response.json()).toEqual(ok(1))
    })
})
