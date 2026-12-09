import { readFileSync } from 'node:fs'
import { join } from 'node:path'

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

import * as logic from '../logic/index.ts'

const defineSecurity = (
    ...args: Parameters<typeof logic.defineSecurity>
): ReturnType<typeof logic.defineSecurity> => logic.defineSecurity(...args)

const nonceCsp = (security: ReturnType<typeof defineSecurity>) =>
    contentSecurityPolicy({
        policy: { _tag: 'Nonce', nonce: 'N' },
        security,
    })
const hashCsp = (security: ReturnType<typeof defineSecurity>) =>
    contentSecurityPolicy({
        policy: { _tag: 'Hashes', scriptHashes: ["'sha256-abc='"] },
        security,
    })
const directiveOf = (csp: string, name: string) =>
    csp.split('; ').find((d) => d.startsWith(`${name} `)) ?? ''

describe('security headers', () => {
    it("SSR pages: nonce for scripts and styles, never 'unsafe-inline' anywhere; only Web Analytics as a third party", () => {
        const nonce = makeNonce()
        expect(nonce).not.toBe(makeNonce())
        const csp = contentSecurityPolicy({ policy: { _tag: 'Nonce', nonce } })
        const directive = (name: string) =>
            csp.split('; ').find((d) => d.startsWith(`${name} `)) ?? ''
        expect(directive('script-src')).toBe(
            `script-src 'self' 'nonce-${nonce}' https://static.cloudflareinsights.com`
        )
        expect(directive('style-src')).toBe(`style-src 'self' 'nonce-${nonce}'`)
        expect(directive('style-src-attr')).toBe('')
        expect(csp).not.toContain('unsafe-inline')
        expect(directive('connect-src')).toBe(
            "connect-src 'self' https://cloudflareinsights.com"
        )
        const custom = contentSecurityPolicy({
            policy: { _tag: 'Nonce', nonce },
            security: defineSecurity({
                cspHosts: { script: ['https://cdn.example'] },
            }),
        })
        expect(custom).toContain(
            `script-src 'self' 'nonce-${nonce}' https://static.cloudflareinsights.com https://cdn.example;`
        )
        expect(custom).toContain(
            "connect-src 'self' https://cloudflareinsights.com"
        )
        expect(custom).not.toContain('unsafe-inline')
    })

    it("prerendered pages: hashes of the inline executable scripts only, strict style-src 'self', never 'unsafe-inline' by default", async () => {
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
        expect(directiveOf(csp, 'style-src')).toBe("style-src 'self'")
        expect(csp).not.toContain('unsafe-inline')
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

describe('the security table in the kit docs', () => {
    it('the README and the structure guide describe src/security.ts, defineSecurity and the new host lists', () => {
        const kit = join(import.meta.dir, '../..')
        const readme = readFileSync(join(kit, 'README.md'), 'utf8')
        const structure = readFileSync(
            join(kit, 'docs/ui-kit-structure.md'),
            'utf8'
        )
        for (const text of [readme, structure]) {
            expect(text).toContain('src/security.ts')
            expect(text).toContain('defineSecurity')
        }
        for (const option of [
            'img',
            'font',
            'frame',
            'wasm',
            'blobWorkers',
            'prerenderedInlineStyles',
        ]) {
            expect(readme).toContain(option)
        }
    })
})

describe('defineSecurity and the policy it builds', () => {
    it('an img host is added to the defaults: img-src keeps self and data:, script-src keeps Web Analytics', () => {
        const csp = nonceCsp(
            defineSecurity({ cspHosts: { img: ['https://wow.zamimg.com'] } })
        )
        expect(directiveOf(csp, 'img-src')).toBe(
            "img-src 'self' data: https://wow.zamimg.com"
        )
        expect(directiveOf(csp, 'script-src')).toContain(
            'https://static.cloudflareinsights.com'
        )
        expect(directiveOf(csp, 'connect-src')).toContain(
            'https://cloudflareinsights.com'
        )
    })

    it("font-src is 'self' data: with no app fonts; a font, style host is listed after the defaults", () => {
        expect(directiveOf(nonceCsp(defineSecurity({})), 'font-src')).toBe(
            "font-src 'self' data:"
        )
        const csp = nonceCsp(
            defineSecurity({
                cspHosts: {
                    font: ['https://fonts.example.com'],
                    style: ['https://css.example.com'],
                },
            })
        )
        expect(directiveOf(csp, 'font-src')).toBe(
            "font-src 'self' data: https://fonts.example.com"
        )
        expect(directiveOf(csp, 'style-src')).toContain(
            'https://css.example.com'
        )
    })

    it("a frame host is in frame-src, and frame-ancestors 'none' stays", () => {
        const csp = hashCsp(
            defineSecurity({
                cspHosts: { frame: ['https://embed.example.com'] },
            })
        )
        expect(directiveOf(csp, 'frame-src')).toContain(
            'https://embed.example.com'
        )
        expect(csp).toContain("frame-ancestors 'none'")
    })

    it('a wss:// host is accepted in connect and rejected in every other list', () => {
        const csp = nonceCsp(
            defineSecurity({
                cspHosts: { connect: ['wss://live.example.com'] },
            })
        )
        expect(directiveOf(csp, 'connect-src')).toContain(
            'wss://live.example.com'
        )
        for (const list of ['script', 'img', 'style', 'font', 'frame']) {
            expect(() =>
                defineSecurity({
                    cspHosts: { [list]: ['wss://live.example.com'] },
                })
            ).toThrow(
                `cspHosts.${list}: "wss://live.example.com" is not an exact https:// origin. Wildcards and bare schemes are not allowed.`
            )
        }
    })

    it('a wildcard img host fails with the exact message', () => {
        expect(() =>
            defineSecurity({ cspHosts: { img: ['*.example.com'] } })
        ).toThrow(
            'cspHosts.img: "*.example.com" is not an exact https:// origin. Wildcards and bare schemes are not allowed.'
        )
    })

    it('a bare scheme in script fails with the exact message', () => {
        expect(() =>
            defineSecurity({ cspHosts: { script: ['https:'] } })
        ).toThrow(
            'cspHosts.script: "https:" is not an exact https:// origin. Wildcards and bare schemes are not allowed.'
        )
    })

    it('a wildcard subdomain in connect fails with the exact message', () => {
        expect(() =>
            defineSecurity({
                cspHosts: { connect: ['https://*.example.com'] },
            })
        ).toThrow(
            'cspHosts.connect: "https://*.example.com" is not an exact https:// origin. Wildcards and bare schemes are not allowed.'
        )
    })

    it("wasm: true adds 'wasm-unsafe-eval' to script-src on nonce and hash policies; unset, it is absent", () => {
        const wasm = defineSecurity({ wasm: true })
        expect(directiveOf(nonceCsp(wasm), 'script-src')).toContain(
            "'wasm-unsafe-eval'"
        )
        expect(directiveOf(hashCsp(wasm), 'script-src')).toContain(
            "'wasm-unsafe-eval'"
        )
        const plain = defineSecurity({})
        expect(nonceCsp(plain)).not.toContain('wasm-unsafe-eval')
        expect(hashCsp(plain)).not.toContain('wasm-unsafe-eval')
    })

    it("every policy has worker-src 'self'; blobWorkers: true makes it worker-src 'self' blob:", () => {
        expect(directiveOf(nonceCsp(defineSecurity({})), 'worker-src')).toBe(
            "worker-src 'self'"
        )
        expect(directiveOf(hashCsp(defineSecurity({})), 'worker-src')).toBe(
            "worker-src 'self'"
        )
        const blob = defineSecurity({ blobWorkers: true })
        expect(directiveOf(nonceCsp(blob), 'worker-src')).toBe(
            "worker-src 'self' blob:"
        )
        expect(directiveOf(hashCsp(blob), 'worker-src')).toBe(
            "worker-src 'self' blob:"
        )
    })

    it("prerenderedInlineStyles: true adds 'unsafe-inline' to style-src on prerendered pages only, never on SSR pages", () => {
        const strict = defineSecurity({})
        expect(directiveOf(hashCsp(strict), 'style-src')).toBe(
            "style-src 'self'"
        )
        expect(hashCsp(strict)).not.toContain('unsafe-inline')
        expect(nonceCsp(strict)).not.toContain('unsafe-inline')

        const optIn = defineSecurity({
            prerenderedInlineStyles: true,
            cspHosts: { style: ['https://css.example.com'] },
        })
        expect(directiveOf(hashCsp(optIn), 'style-src')).toBe(
            "style-src 'self' 'unsafe-inline' https://css.example.com"
        )
        expect(directiveOf(hashCsp(optIn), 'script-src')).not.toContain(
            'unsafe-inline'
        )
        expect(directiveOf(nonceCsp(optIn), 'style-src')).toBe(
            "style-src 'self' 'nonce-N' https://css.example.com"
        )
        expect(nonceCsp(optIn)).not.toContain('unsafe-inline')
    })
})
