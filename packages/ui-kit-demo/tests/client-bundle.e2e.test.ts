import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

import { beforeAll, describe, expect, it } from 'bun:test'

/**
 * Guard on the built client (`dist/client`). Builds first (`bun run build`,
 * ~5 s) so the check never reads a stale bundle.
 *
 * - No chunk carries Effect runtime ids (`EFFECT_ID` below) or imports `node:*`.
 * - The island client entry (the `entry-client` chunk plus every chunk it
 *   imports statically) carries none of the `?raw` source text behind
 *   /architecture (a lazy chunk: `lib/architecture-snippets.lazy.ts`, loaded
 *   with `import()`),
 *   no island's code (each island is its own lazy chunk) and none of the
 *   agent surface (a lazy chunk, loaded only when the agent flag is on).
 */

const appDir = join(import.meta.dir, '..')
const assetsDir = join(appDir, 'dist', 'client', 'assets')
const srcDir = join(appDir, 'src')
/** Effect runtime ids' prefix, built so no literal looks like a home path. */
const EFFECT_ID = '~' + 'effect/'

let build: { exitCode: number; output: string } = { exitCode: -1, output: '' }
let chunks: Map<string, string> = new Map()

beforeAll(() => {
    const proc = Bun.spawnSync(['bun', 'run', 'build'], {
        cwd: appDir,
        stdout: 'pipe',
        stderr: 'pipe',
    })
    build = {
        exitCode: proc.exitCode,
        output:
            new TextDecoder().decode(proc.stdout) +
            new TextDecoder().decode(proc.stderr),
    }
    if (existsSync(assetsDir)) {
        chunks = new Map(
            readdirSync(assetsDir)
                .filter((f) => f.endsWith('.js'))
                .map((f) => [f, readFileSync(join(assetsDir, f), 'utf8')])
        )
    }
}, 180_000)

/** The entry chunk and everything it imports statically (not `import()`). */
function sharedEntryChunks(): string[] {
    const entry = [...chunks.keys()].find((f) => f.startsWith('entry-client'))
    if (!entry) return []
    const seen = new Set<string>()
    const walk = (file: string): void => {
        if (seen.has(file) || !chunks.has(file)) return
        seen.add(file)
        const code = chunks.get(file)!
        for (const m of code.matchAll(
            /(?:\bfrom\s*|\bimport\s*)["'`]\.\/([^"'`]+\.js)["'`]/g
        )) {
            walk(m[1]!)
        }
    }
    walk(entry)
    return [...seen]
}

/** The longest line of every `?raw` source the demo imports (/architecture's). */
function rawSnippetMarkers(): Array<{
    readonly file: string
    readonly marker: string
}> {
    const importers = readdirSync(srcDir, { recursive: true, encoding: 'utf8' })
        .filter((f) => /\.tsx?$/.test(f))
        .map((f) => join(srcDir, f))
    const raw = importers.flatMap((importer) =>
        [
            ...readFileSync(importer, 'utf8').matchAll(
                /from\s+["']([^"']+)\?raw["']/g
            ),
        ].map((m) => resolve(dirname(importer), m[1]!))
    )
    return [...new Set(raw)].map((file) => {
        const longest = readFileSync(file, 'utf8')
            .split('\n')
            .map((l) => l.trim())
            .reduce((a, b) => (b.length > a.length ? b : a), '')
        return { file, marker: longest }
    })
}

describe("the demo's client bundle (dist/client)", () => {
    it('builds', () => {
        expect(build.exitCode, build.output.slice(-2000)).toBe(0)
        expect(chunks.size).toBeGreaterThan(3)
    })

    it('has no Effect runtime ids or node: imports in any chunk', () => {
        const offenders: string[] = []
        for (const [file, code] of chunks) {
            // The lazy /architecture snippet chunk is source TEXT (string
            // literals of server files shown in the editor), not runtime code.
            if (file.startsWith('architecture-snippet')) continue
            if (
                code.includes(`"${EFFECT_ID}`) ||
                code.includes(`\`${EFFECT_ID}`) ||
                code.includes(`'${EFFECT_ID}`)
            ) {
                offenders.push(`${file}: Effect runtime ids`)
            }
            if (/(?:\bfrom\s*|\bimport\s*\(?\s*)["'`]node:/.test(code))
                offenders.push(`${file}: node: import`)
        }
        expect(offenders).toEqual([])
    })

    it('keeps ?raw snippet source out of the shared client entry', () => {
        const shared = sharedEntryChunks()
        expect(shared.length).toBeGreaterThan(0)
        const markers = rawSnippetMarkers()
        expect(markers.length).toBeGreaterThan(10)
        const leaks: string[] = []
        for (const chunk of shared) {
            const code = chunks.get(chunk)!
            for (const { file, marker } of markers) {
                if (marker.length >= 30 && code.includes(marker))
                    leaks.push(`${chunk} <- ${file}`)
            }
        }
        expect(leaks).toEqual([])
        // ...and the snippet chunk does exist, as a lazy chunk.
        const lazy = [...chunks.keys()].filter((f) =>
            f.startsWith('architecture-snippets')
        )
        expect(lazy.length).toBe(1)
        expect(shared).not.toContain(lazy[0])
    })

    it('keeps islands, page code and the agent surface out of the shared client entry', () => {
        const shared = sharedEntryChunks()
        const lazyOnly = shared.filter((f) =>
            /-island-|-island\.lazy-|-page-|^agent-surface-|^code-editor/.test(
                f
            )
        )
        expect(lazyOnly).toEqual([])
        // The agent surface is its own chunk (`<AgentActions>` imports it lazily).
        expect(
            [...chunks.keys()].some((f) => f.startsWith('agent-surface-'))
        ).toBe(true)
    })

    it('keeps Yjs, the doc provider and CodeMirror out of the shared entry and the Worker', () => {
        // Markers: y-codemirror's caret class, Yjs' "already imported" guard, the kit provider's ping log.
        const markers = [
            'cm-ySelectionInfo',
            'Yjs was already imported',
            '[collab] doc ',
        ]
        const shared = sharedEntryChunks()
        const leaks = shared.filter((f) =>
            markers.some((m) => chunks.get(f)!.includes(m))
        )
        expect(leaks).toEqual([])
        // The collab editor is one lazy chunk (the notes editor island).
        expect(
            [...chunks.keys()].filter((f) =>
                markers.some((m) => chunks.get(f)!.includes(m))
            ).length
        ).toBeGreaterThan(0)
        const worker = readFileSync(
            join(appDir, 'dist', 'server', 'server.js'),
            'utf8'
        )
        expect(
            markers
                .filter((m) => m !== 'Yjs was already imported')
                .filter((m) => worker.includes(m))
        ).toEqual([])
    })
})
