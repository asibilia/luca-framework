import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, describe, expect, it, spyOn } from 'bun:test'

import { prerender } from './prerender.ts'

const dirs: string[] = []

afterEach(() => {
    for (const dir of dirs.splice(0))
        rmSync(dir, { recursive: true, force: true })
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

/** A built app plus extra files (path → text) written over it. */
function builtAppWith(files: Record<string, string>, security?: string) {
    const appDir = builtApp(security)
    for (const [path, text] of Object.entries(files)) {
        mkdirSync(dirname(join(appDir, path)), { recursive: true })
        writeFileSync(join(appDir, path), text)
    }
    return appDir
}

const TASK_TABLE = `export const browserTasks = {
    armorySim: { name: 'armorySim', load: () => import('./x.ts'), workers: { armorySim: { wasm: true } } },
    plainJob: { name: 'plainJob', load: () => import('./y.ts'), workers: { plainJob: { wasm: false } } },
}\n`

const WORKER_MANIFEST = JSON.stringify({
    'src/entry-client.tsx': {
        file: 'assets/index-0a1b2c3d.js',
        isEntry: true,
    },
    'src/browser-tasks/armory-sim.task.lazy.ts': {
        file: 'assets/armory-sim-fff00000.js',
        isDynamicEntry: true,
    },
    'src/browser-tasks/armory-sim.worker.ts': {
        file: 'assets/armory-sim-abc12345.js',
    },
    // Vite 8's shape for a worker a task starts: a `_worker_` key, the
    // source only in `src`.
    '_worker_assets/plain-job-def67890.js': {
        file: 'assets/plain-job-def67890.js',
        src: 'src/browser-tasks/plain-job.worker.ts',
    },
})

/** The `_headers` block that starts with `path`. */
function blockOf(headers: string, path: string): string {
    const lines = headers.split('\n')
    const start = lines.indexOf(path)
    if (start < 0) return ''
    const end = lines.findIndex((l, i) => i > start && !l.startsWith(' '))
    return lines.slice(start, end < 0 ? undefined : end).join('\n')
}

describe("ui-kit prerender: worker scripts and the app's own _headers", () => {
    it('writes a CSP rule for each declared worker script, wasm-unsafe-eval only for a wasm worker', async () => {
        const headers = await headersOf(
            builtAppWith(
                {
                    'src/browser-tasks.ts': TASK_TABLE,
                    'dist/client/.vite/manifest.json': WORKER_MANIFEST,
                },
                "export const security = { cspHosts: { connect: ['https://api.example.com'], script: ['https://cdn.example.com'] } }\n"
            )
        )
        const wasm = blockOf(headers, '/assets/armory-sim-abc12345.js')
        expect(wasm).toContain('Content-Security-Policy')
        expect(wasm).toContain("script-src 'self' 'wasm-unsafe-eval'")
        expect(wasm).toContain('https://api.example.com')
        expect(wasm).not.toContain('cdn.example.com')
        const plain = blockOf(headers, '/assets/plain-job-def67890.js')
        expect(plain).toContain("script-src 'self'")
        expect(plain).toContain('https://api.example.com')
        expect(plain).not.toContain('wasm-unsafe-eval')
        expect(blockOf(headers, '/assets/armory-sim-fff00000.js')).toBe('')
        expect(blockOf(headers, '/assets/index-0a1b2c3d.js')).toBe('')
    })

    it('fails the build for a declared worker whose script is not in src/browser-tasks/', async () => {
        const manifest = {
            '_worker_assets/plain-job-def67890.js': {
                file: 'assets/plain-job-def67890.js',
                src: 'src/browser-tasks/plain-job.worker.ts',
            },
            'src/workers/armory-sim.worker.ts': {
                file: 'assets/armory-sim-abc12345.js',
            },
        }
        const appDir = builtAppWith({
            'src/browser-tasks.ts': TASK_TABLE,
            'dist/client/.vite/manifest.json': JSON.stringify(manifest),
        })
        await expect(headersOf(appDir)).rejects.toThrow(
            'prerender: the worker "armorySim" in src/browser-tasks.ts has no built script in Vite\'s manifest (expected src/browser-tasks/armory-sim.worker.ts).'
        )
    })

    it('fails the build for a src/browser-tasks/ worker script that no table entry declares', async () => {
        const manifest = {
            ...(JSON.parse(WORKER_MANIFEST) as Record<string, unknown>),
            'src/browser-tasks/orphan.worker.ts': {
                file: 'assets/orphan-0f0f0f0f.js',
            },
        }
        const appDir = builtAppWith({
            'src/browser-tasks.ts': TASK_TABLE,
            'dist/client/.vite/manifest.json': JSON.stringify(manifest),
        })
        await expect(headersOf(appDir)).rejects.toThrow(
            "prerender: src/browser-tasks/orphan.worker.ts is a worker script that no entry in src/browser-tasks.ts declares, so it would ship with no CSP. Add it to its task's workers: { orphan: { wasm: false } }."
        )
    })

    it("keeps the app's own _headers rules, after the kit's rules", async () => {
        const headers = await headersOf(
            builtAppWith({
                'dist/client/_headers': '/downloads/*\n  X-Custom: yes\n',
            })
        )
        expect(headers).toContain('/downloads/*\n  X-Custom: yes')
        const mine = headers.indexOf('/downloads/*')
        expect(mine).toBeGreaterThan(headers.indexOf('/robots.txt'))
        expect(mine).toBeGreaterThan(headers.indexOf('Content-Security-Policy'))
    })

    it("fails the build when the app's _headers sets a Content-Security-Policy", async () => {
        const appDir = builtAppWith({
            'dist/client/_headers':
                "/private/*\n  Content-Security-Policy: default-src 'none'\n",
        })
        await expect(headersOf(appDir)).rejects.toThrow(
            "The app's _headers sets a Content-Security-Policy. The kit writes every CSP; remove it and use src/security.ts."
        )
    })

    it("fails the build when the app's _headers detaches the CSP (`! Content-Security-Policy`)", async () => {
        const appDir = builtAppWith({
            'dist/client/_headers': '/*\n  ! Content-Security-Policy\n',
        })
        await expect(headersOf(appDir)).rejects.toThrow(
            "The app's _headers sets a Content-Security-Policy."
        )
    })

    it('fails the build, naming the path and the limit, for a line over 2,000 characters', async () => {
        const appDir = builtAppWith({
            'dist/client/_headers': `/big/*\n  X-Long: ${'a'.repeat(2100)}\n`,
        })
        const error = await headersOf(appDir).then(
            () => '',
            (e: Error) => e.message
        )
        expect(error).toContain('dist/client/_headers')
        expect(error).toMatch(/2,?000/)
    })

    it('fails the build, naming the path and the limit, for more than 100 rules in the whole file', async () => {
        let rules = ''
        for (let i = 0; i < 100; i++) rules += `/r${i}/*\n  X-N: ${i}\n`
        const appDir = builtAppWith({ 'dist/client/_headers': rules })
        const error = await headersOf(appDir).then(
            () => '',
            (e: Error) => e.message
        )
        expect(error).toContain('dist/client/_headers')
        expect(error).toMatch(/100/)
    })
})

describe('ui-kit prerender: the security table', () => {
    it("writes the page's CSP from the app's src/security.ts when the file exists", async () => {
        const headers = await headersOf(
            builtApp(
                "export const security = { cspHosts: { img: ['https://wow.zamimg.com'] }, wasm: true, blobWorkers: true }\n"
            )
        )
        const lines = headers.split('\n')
        const csp = lines.find((l) => l.includes('Content-Security')) ?? ''
        expect(csp).toContain("img-src 'self' data: https://wow.zamimg.com")
        expect(csp).toContain("'wasm-unsafe-eval'")
        expect(csp).toContain("worker-src 'self' blob:")
        expect(csp).toContain('https://static.cloudflareinsights.com')
    })

    it('writes the kit defaults when the app has no src/security.ts', async () => {
        const headers = await headersOf(builtApp())
        expect(headers).toContain("style-src 'self';")
        expect(headers).not.toContain('unsafe-inline')
        expect(headers).toContain("img-src 'self' data:;")
        expect(headers).toContain("font-src 'self' data:")
        expect(headers).toContain("worker-src 'self'")
        expect(headers).not.toContain('wasm-unsafe-eval')
        expect(headers).toContain('https://static.cloudflareinsights.com')
    })

    it("adds 'unsafe-inline' to prerendered style-src when src/security.ts sets prerenderedInlineStyles: true", async () => {
        const headers = await headersOf(
            builtApp(
                'export const security = { prerenderedInlineStyles: true }\n'
            )
        )
        expect(headers).toContain("style-src 'self' 'unsafe-inline';")
    })
})
