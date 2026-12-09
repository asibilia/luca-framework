import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'bun:test'

/**
 * The built Worker's answers (not-found, `Server-Timing`, the feed's
 * Origin check), and the kit's dev middleware (under `vite dev`, through
 * the demo) answering the same not-found.
 *
 * Builds first (`bun run build`) and runs `dist/server/server.js` in its
 * own process (`worker-entry.probe.ts`) with an empty `env`: the NotFound
 * page renders with no bindings, so it makes no data queries. Then starts
 * `vite dev` on `DEV_PORT` (`dev-server.vite.config.ts`: the demo's config
 * with its dev Durable Object Worker on `OBJECTS_PORT`, so neither clashes
 * with a running `bun run dev`) and stops it after.
 */

const appDir = join(import.meta.dir, '..')

interface Probe {
    readonly status: number
    readonly contentType: string | null
    readonly serverTiming: string | null
    readonly csp: string | null
    readonly notFoundPage: boolean
    readonly head: {
        readonly title: string
        readonly robots: string
        readonly canonical: boolean
        readonly inHead: boolean
    }
}

/** The text of every `.js` file under `dir`. */
function filesUnder(dir: string): string[] {
    if (!existsSync(dir)) return []
    return readdirSync(dir, { recursive: true, encoding: 'utf8' })
        .filter((f) => f.endsWith('.js'))
        .map((f) => readFileSync(join(dir, f), 'utf8'))
}

const IMPORT_LINE = /^\s*(?:import|export)\b.*\bfrom\b/
const LONG_STRING = /'([^'\\]{12,})'/g

/**
 * Markers of the demo's browser task code: the string literals of 12 or
 * more characters in `src/browser-tasks/*.task.lazy.ts` (import
 * specifiers left out).
 */
function taskMarkers(): string[] {
    const dir = join(appDir, 'src', 'browser-tasks')
    if (!existsSync(dir)) return []
    const lines = readdirSync(dir, { recursive: true, encoding: 'utf8' })
        .filter((f) => f.endsWith('.task.lazy.ts'))
        .flatMap((f) => readFileSync(join(dir, f), 'utf8').split('\n'))
    return lines
        .filter((line) => !IMPORT_LINE.test(line))
        .flatMap((line) => [...line.matchAll(LONG_STRING)])
        .map((m) => m[1] ?? '')
}

/** `_headers` rules: each path line with the header lines under it. */
function headerRules(
    text: string
): Array<{ readonly path: string; readonly headers: string[] }> {
    const rules: Array<{ path: string; headers: string[] }> = []
    for (const line of text.split('\n')) {
        if (line.trim() === '') continue
        if (!line.startsWith(' ')) rules.push({ path: line, headers: [] })
        else rules.at(-1)?.headers.push(line.trim())
    }
    return rules
}

let results: Record<string, Probe> & { feedOpened: string[] }
let failure = ''

beforeAll(() => {
    const build = Bun.spawnSync(['bun', 'run', 'build'], {
        cwd: appDir,
        stdout: 'pipe',
        stderr: 'pipe',
    })
    if (build.exitCode !== 0) {
        failure = `build failed:\n${build.stdout.toString()}${build.stderr.toString()}`
        return
    }
    const run = Bun.spawnSync(
        [
            'bun',
            join(import.meta.dir, 'worker-entry.probe.ts'),
            join(appDir, 'dist/server/server.js'),
        ],
        { cwd: appDir, stdout: 'pipe', stderr: 'pipe' }
    )
    if (run.exitCode !== 0) {
        failure = `probe failed:\n${run.stderr.toString()}`
        return
    }
    results = JSON.parse(
        run.stdout.toString().trim().split('\n').at(-1) ?? '{}'
    )
}, 120_000)

describe('built Worker: not-found, headers, feed origin', () => {
    it('builds and runs', () => {
        expect(failure).toBe('')
    })

    it("unknown page paths: the route table's NotFound page, SSR, status 404", () => {
        for (const key of ['nope', 'nestedNope']) {
            const probe = results[key]
            expect(probe?.status).toBe(404)
            expect(probe?.notFoundPage).toBe(true)
            expect(probe?.contentType).toContain('text/html')
            expect(probe?.csp).toContain("'nonce-")
            expect(probe?.csp).not.toContain('unsafe-inline')
        }
    })

    it('the NotFound page carries its route head: title, noindex, no canonical', () => {
        const head = results.nope?.head
        expect(head?.title).toBe('Page not found · Forever Turbo Spike')
        expect(head?.robots).toBe('noindex')
        expect(head?.canonical).toBe(false)
        expect(head?.inHead).toBe(true)
    })

    it('writes sitemap.xml and robots.txt from the route table into the static assets', async () => {
        const sitemap = await Bun.file(
            join(appDir, 'dist/client/sitemap.xml')
        ).text()
        expect(sitemap).toContain('<loc>https://spike.foreverturbo.com/</loc>')
        expect(sitemap).toContain(
            '<loc>https://spike.foreverturbo.com/architecture</loc>'
        )
        expect(sitemap).toContain(
            '<loc>https://spike.foreverturbo.com/plans/voltar-main</loc>'
        )
        // auth-only and noindex routes stay out
        expect(sitemap).not.toContain('/account')
        expect(sitemap).not.toContain('/sign-in')
        const robots = await Bun.file(
            join(appDir, 'dist/client/robots.txt')
        ).text()
        expect(robots).toContain('Disallow: /_server/')
        expect(robots).toContain('Disallow: /account')
        expect(robots).toContain(
            'Sitemap: https://spike.foreverturbo.com/sitemap.xml'
        )
        const headers = await Bun.file(
            join(appDir, 'dist/client/_headers')
        ).text()
        expect(headers).toContain(
            '/sitemap.xml\n  Cache-Control: public, max-age=3600'
        )
    })

    it('the prerendered /architecture has its head; JSON-LD data blocks are not in the CSP hashes', async () => {
        const html = await Bun.file(
            join(appDir, 'dist/client/architecture.html')
        ).text()
        expect(html).toContain(
            '<title data-dh="title">Architecture · Forever Turbo Spike</title>'
        )
        expect(html).toContain(
            '<link rel="canonical" href="https://spike.foreverturbo.com/architecture"'
        )
        expect(html).toContain('<script type="application/ld+json"')
        const csp = /\/architecture\n {2}Content-Security-Policy: (.*)/.exec(
            await Bun.file(join(appDir, 'dist/client/_headers')).text()
        )?.[1]
        const ldJson =
            /<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/.exec(
                html
            )?.[1] ?? ''
        const digest = new Uint8Array(
            await crypto.subtle.digest(
                'SHA-256',
                new TextEncoder().encode(ldJson)
            )
        )
        expect(csp).toBeDefined()
        expect(csp).not.toContain(Buffer.from(digest).toString('base64'))
    })

    it('unknown asset paths and non-GET: the short static 404, no render', () => {
        for (const key of ['asset', 'image', 'postNope']) {
            const probe = results[key]
            expect(probe?.status).toBe(404)
            expect(probe?.notFoundPage).toBe(false)
            expect(probe?.csp).toBe(
                "default-src 'none'; base-uri 'none'; frame-ancestors 'none'"
            )
        }
        expect(results.serverFunction?.status).toBe(404)
    })

    it('the server bundle holds no browser task code', () => {
        const markers = taskMarkers()
        expect(markers.length).toBeGreaterThan(0)
        const client = filesUnder(join(appDir, 'dist/client'))
        const server = filesUnder(join(appDir, 'dist/server'))
        const inClient = (m: string) => client.some((code) => code.includes(m))
        const inServer = (m: string) => server.some((code) => code.includes(m))
        // Each marker is real task code: it ships in a client chunk...
        expect(markers.filter((m) => !inClient(m))).toEqual([])
        // ...and never in the Worker.
        expect(markers.filter(inServer)).toEqual([])
    })

    it("writes each browser-task worker script's own CSP rule, with script-src 'self', for the file the client loads", async () => {
        const workerSources = readdirSync(
            join(appDir, 'src', 'browser-tasks')
        ).filter((f) => f.endsWith('.worker.ts'))
        expect(workerSources.length).toBeGreaterThan(0)
        const headers = await Bun.file(
            join(appDir, 'dist/client/_headers')
        ).text()
        // A rule for one built script (not the `/assets/*` glob).
        const scriptRules = headerRules(headers).filter((rule) =>
            /^\/assets\/[^*\s]+\.js$/.test(rule.path)
        )
        expect(scriptRules).toHaveLength(workerSources.length)
        const assets = join(appDir, 'dist/client/assets')
        const chunkNames = readdirSync(assets).filter((f) => f.endsWith('.js'))
        for (const rule of scriptRules) {
            const file = rule.path.slice('/assets/'.length)
            expect(chunkNames).toContain(file)
            const csp = rule.headers.find((h) =>
                h.startsWith('Content-Security-Policy: ')
            )
            expect(csp).toContain("script-src 'self'")
            // It is the script a task starts: another client chunk names it.
            const loaders = chunkNames
                .filter((name) => name !== file)
                .filter((name) =>
                    readFileSync(join(assets, name), 'utf8').includes(file)
                )
            expect(loaders.length).toBeGreaterThan(0)
        }
    })

    it("strips Solid's Server-Timing (server function ids) in production", () => {
        for (const key of ['nope', 'serverFunction']) {
            expect(results[key]?.serverTiming).toBeNull()
        }
    })

    it('feed upgrades: same origin reaches the Durable Object, cross-origin is a 403', () => {
        expect(results.sameOrigin?.status).toBe(204)
        expect(results.crossOrigin?.status).toBe(403)
        expect(results.feedOpened).toEqual(['https://spike.example'])
    })
})

describe("the kit's dev middleware matches the Worker's not-found", () => {
    const DEV_PORT = 5410
    const OBJECTS_PORT = 5411
    const origin = `http://127.0.0.1:${DEV_PORT}`
    let server: ReturnType<typeof Bun.spawn> | undefined
    let devFailure = ''

    beforeAll(async () => {
        server = Bun.spawn(
            [
                'bunx',
                'vite',
                '--config',
                'tests/dev-server.vite.config.ts',
                '--host',
                '127.0.0.1',
                '--port',
                String(DEV_PORT),
                '--strictPort',
            ],
            {
                cwd: appDir,
                env: {
                    ...process.env,
                    UI_KIT_DEV_OBJECTS_PORT: String(OBJECTS_PORT),
                    WRANGLER_SEND_METRICS: 'false',
                },
                stdout: 'ignore',
                stderr: 'pipe',
            }
        )
        // Ready once a known page answers (the local platform is up by then).
        const deadline = Date.now() + 60_000
        while (Date.now() < deadline) {
            try {
                const response = await fetch(`${origin}/`)
                if (response.ok) return
            } catch {
                // Not listening yet.
            }
            await Bun.sleep(250)
        }
        devFailure = 'vite dev did not answer / within 60 s'
    }, 90_000)

    afterAll(async () => {
        server?.kill()
        await server?.exited
    })

    it('unknown page path: the rendered NotFound page with status 404', async () => {
        expect(devFailure).toBe('')
        const response = await fetch(`${origin}/nope`, {
            headers: { accept: 'text/html' },
        })
        expect(response.status).toBe(404)
        expect(await response.text()).toContain('not-found-card')
    })

    it('known page: rendered with status 200', async () => {
        const response = await fetch(`${origin}/`)
        expect(response.status).toBe(200)
        expect(await response.text()).not.toContain('not-found-card')
    })

    it("unknown asset path or non-GET: the Worker's static 404, no render", async () => {
        for (const response of [
            await fetch(`${origin}/assets/x.js`),
            await fetch(`${origin}/nope`, { method: 'POST' }),
        ]) {
            expect(response.status).toBe(404)
            expect(response.headers.get('Content-Security-Policy')).toContain(
                "default-src 'none'"
            )
            expect(await response.text()).not.toContain('not-found-card')
        }
    })
})
