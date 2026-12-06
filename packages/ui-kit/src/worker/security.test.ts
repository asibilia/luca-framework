import { describe, expect, it } from 'bun:test'

import {
    contentSecurityPolicy,
    IMMUTABLE_ASSET_HEADERS,
    inlineScripts,
    makeNonce,
    notFoundResponse,
    scriptHashes,
    stripDevHeaders,
} from './security.ts'

describe('security headers', () => {
    it("SSR pages: nonce for scripts and styles, never 'unsafe-inline' scripts; only Web Analytics as a third party", () => {
        const nonce = makeNonce()
        expect(nonce).not.toBe(makeNonce())
        const csp = contentSecurityPolicy({ policy: { _tag: 'Nonce', nonce } })
        const directive = (name: string) =>
            csp.split('; ').find((d) => d.startsWith(`${name} `)) ?? ''
        expect(directive('script-src')).toBe(
            `script-src 'self' 'nonce-${nonce}' https://static.cloudflareinsights.com`
        )
        expect(directive('style-src')).toBe(`style-src 'self' 'nonce-${nonce}'`)
        expect(directive('style-src-attr')).toBe(
            "style-src-attr 'unsafe-inline'"
        )
        expect(directive('connect-src')).toBe(
            "connect-src 'self' https://cloudflareinsights.com"
        )
        const custom = contentSecurityPolicy({
            policy: { _tag: 'Nonce', nonce },
            hosts: { script: ['https://cdn.example'], connect: [] },
        })
        expect(custom).toContain(
            `script-src 'self' 'nonce-${nonce}' https://cdn.example;`
        )
        expect(custom).not.toContain('cloudflareinsights')
    })

    it('prerendered pages: hashes of the inline executable scripts only', async () => {
        const html =
            '<script>a()</script><script type="module" src="/x.js"></script>' +
            '<script type="application/json">{"a":1}</script><script type="application/ld+json">{}</script>' +
            '<script nonce="n">b()</script><script>a()</script>'
        expect(inlineScripts(html)).toEqual(['a()', 'b()', 'a()'])
        const hashes = await scriptHashes(html)
        expect(hashes).toHaveLength(2)
        expect(hashes[0]).toMatch(/^'sha256-[A-Za-z0-9+/]+=*'$/)
        const csp = contentSecurityPolicy({
            policy: { _tag: 'Hashes', scriptHashes: hashes },
        })
        expect(csp).toContain(`script-src 'self' ${hashes.join(' ')}`)
        expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/)
    })

    it('strips Server-Timing from production responses; immutable caching for hashed assets; a short static 404', () => {
        const response = new Response('x', {
            headers: {
                'Server-Timing': 'solid-invocation;dur=3;desc="loadPlan"',
                'X-Keep': '1',
            },
        })
        const stripped = stripDevHeaders(response)
        expect(stripped.headers.has('Server-Timing')).toBe(false)
        expect(stripped.headers.get('X-Keep')).toBe('1')
        expect(IMMUTABLE_ASSET_HEADERS['Cache-Control']).toBe(
            'public, max-age=31536000, immutable'
        )
        const notFound = notFoundResponse()
        expect(notFound.status).toBe(404)
        expect(notFound.headers.get('Referrer-Policy')).toBe('no-referrer')
    })
})
