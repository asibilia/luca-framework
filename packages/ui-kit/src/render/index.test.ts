import { describe, expect, it } from 'bun:test'

import { withoutIslandScripts } from './index.ts'

describe('withoutIslandScripts (a page with no island ships no JS)', () => {
    const head =
        '<head><link rel="modulepreload" href="/assets/web.js"><script nonce="n">window._$HY||(1)</script>' +
        '<script type="module" src="/src/entry-client.tsx" async nonce="n"></script>' +
        '<script type="application/ld+json">{"@type":"WebSite"}</script></head>'
    const tail = '<script nonce="n">_$HY.s[""]=1</script><!--xs-->'

    it('removes executable scripts and modulepreloads, keeps data blocks', () => {
        const out = withoutIslandScripts(
            `<html>${head}<body><main>hi</main>${tail}</body></html>`
        )
        expect(out).not.toContain('<script nonce')
        expect(out).not.toContain('type="module"')
        expect(out).not.toContain('modulepreload')
        expect(out).toContain('type="application/ld+json"')
        expect(out).toContain('<main>hi</main>')
    })

    it('leaves a page with an island root untouched', () => {
        const html = `<html>${head}<body><div data-kit-island="counter"></div>${tail}</body></html>`
        expect(withoutIslandScripts(html)).toBe(html)
    })
})
