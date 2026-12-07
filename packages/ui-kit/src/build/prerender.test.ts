import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, describe, expect, it, spyOn } from 'bun:test'

import { prerender } from './prerender.ts'

const dirs: string[] = []

afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/** A built app on disk: one prerendered page `/docs`, a fake prerender Worker, no hashed assets. */
function builtApp(securityModule?: string): string {
    const appDir = mkdtempSync(join(tmpdir(), 'ui-kit-prerender-'))
    dirs.push(appDir)
    const put = (path: string, text: string) => {
        mkdirSync(dirname(join(appDir, path)), { recursive: true })
        writeFileSync(join(appDir, path), text)
    }
    put(
        'src/routes.ts',
        "export const routes = { Docs: { path: '/docs', render: 'prerender' } }\n"
    )
    if (securityModule !== undefined) put('src/security.ts', securityModule)
    put(
        'dist/prerender/server/server.js',
        'export default { fetch: async () => new Response("<html><script>boot()</script></html>", { headers: { "Content-Type": "text/html" } }) }\n'
    )
    put('dist/prerender/client/.vite/manifest.json', '{}')
    put('dist/client/.vite/manifest.json', '{}')
    return appDir
}

async function headersOf(appDir: string): Promise<string> {
    const log = spyOn(console, 'log').mockImplementation(() => {})
    try {
        await prerender({ appDir })
    } finally {
        log.mockRestore()
    }
    return readFileSync(join(appDir, 'dist/client/_headers'), 'utf8')
}

describe('ui-kit prerender: the security table', () => {
    it("writes the page's CSP from the app's src/security.ts when the file exists", async () => {
        const headers = await headersOf(
            builtApp(
                "export const security = { cspHosts: { img: ['https://wow.zamimg.com'] }, wasm: true, blobWorkers: true }\n"
            )
        )
        const csp =
            headers
                .split('\n')
                .find((line) => line.includes('Content-Security-Policy')) ?? ''
        expect(csp).toContain("img-src 'self' data: https://wow.zamimg.com")
        expect(csp).toContain("'wasm-unsafe-eval'")
        expect(csp).toContain("worker-src 'self' blob:")
        expect(csp).toContain('https://static.cloudflareinsights.com')
    })

    it('writes the kit defaults when the app has no src/security.ts', async () => {
        const headers = await headersOf(builtApp())
        expect(headers).toContain("img-src 'self' data:;")
        expect(headers).toContain("font-src 'self' data:")
        expect(headers).toContain("worker-src 'self'")
        expect(headers).not.toContain('wasm-unsafe-eval')
        expect(headers).toContain('https://static.cloudflareinsights.com')
    })
})
