import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

import { beforeAll, describe, expect, it } from 'bun:test'

/**
 * Guard on the built client (`dist/client`). Builds first (`bun run build`,
 * ~5 s) so the check never reads a stale bundle.
 *
 * - No chunk imports `node:*`, and only browser task chunks
 *   (`src/browser-tasks/*.task.lazy.ts`) carry Effect runtime ids
 *   (`EFFECT_ID` below).
 * - The island client entry (the `entry-client` chunk plus every chunk it
 *   imports statically) carries none of the `?raw` source text behind
 *   /architecture (a lazy chunk: `lib/architecture-snippets.lazy.ts`, loaded
 *   with `import()`),
 *   no island's code (each island is its own lazy chunk), none of the
 *   agent surface (a lazy chunk, loaded only when the agent flag is on) and
 *   none of the kit's `/ui/chart` parts (the demo's chart island is a
 *   `wake: 'visible'` lazy chunk; its page renders the same chart at zero JS).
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

/** Does a chunk carry Effect runtime ids? */
function hasEffectIds(code: string): boolean {
    return (
        code.includes(`"${EFFECT_ID}`) ||
        code.includes(`\`${EFFECT_ID}`) ||
        code.includes(`'${EFFECT_ID}`)
    )
}

/**
 * Browser task chunks: every `<name>.task.lazy-<hash>.js` chunk and the
 * chunks it imports statically, minus the shared client entry.
 */
function taskChunks(): string[] {
    const shared = new Set(sharedEntryChunks())
    const seen = new Set<string>()
    const walk = (file: string): void => {
        if (seen.has(file) || shared.has(file) || !chunks.has(file)) return
        seen.add(file)
        for (const m of (chunks.get(file) ?? '').matchAll(
            /(?:\bfrom\s*|\bimport\s*)["'`]\.\/([^"'`]+\.js)["'`]/g
        )) {
            walk(m[1] ?? '')
        }
    }
    for (const file of chunks.keys()) {
        if (/\.task\.lazy-/.test(file)) walk(file)
    }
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
        const tasks = taskChunks()
        for (const [file, code] of chunks) {
            // The lazy /architecture snippet chunk is source TEXT (string
            // literals of server files shown in the editor), not runtime code.
            if (file.startsWith('architecture-snippet')) continue
            // Browser task chunks may carry Effect (checked below).
            if (!tasks.includes(file) && hasEffectIds(code)) {
                offenders.push(`${file}: Effect runtime ids`)
            }
            if (/(?:\bfrom\s*|\bimport\s*\(?\s*)["'`]node:/.test(code))
                offenders.push(`${file}: node: import`)
        }
        expect(offenders).toEqual([])
    })

    it('keeps Effect runtime ids to browser task chunks, and a task chunk carries them', () => {
        const tasks = taskChunks()
        expect(tasks.length).toBeGreaterThan(0)
        const withEffect = [...chunks.entries()]
            .filter(([file]) => !file.startsWith('architecture-snippet'))
            .filter(([, code]) => hasEffectIds(code))
            .map(([file]) => file)
        expect(withEffect.length).toBeGreaterThan(0)
        expect(withEffect.filter((file) => !tasks.includes(file))).toEqual([])
        expect(sharedEntryChunks().filter((f) => tasks.includes(f))).toEqual([])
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

    it('keeps /ui/chart code out of the shared client entry, in a lazy chunk the demo loads', () => {
        // Markers: class names only the kit's /ui/chart parts render.
        const markers = [
            'ui-chart-caption',
            'ui-chart-axis',
            'ui-chart-bars',
            'ui-chart-handle',
        ]
        const hasChart = (file: string) =>
            markers.some((m) => (chunks.get(file) ?? '').includes(m))
        expect(sharedEntryChunks().filter(hasChart)).toEqual([])
        // The demo does draw a /ui/chart chart in the browser (its lazy island).
        expect([...chunks.keys()].filter(hasChart).length).toBeGreaterThan(0)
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

describe("the island client's image fallback watcher (#957)", () => {
    it('rides in the shared entry chunks, and costs under 600 bytes', () => {
        const withWatcher = sharedEntryChunks().filter((file) =>
            chunks.get(file)!.includes('data-ui-image')
        )
        expect(withWatcher.length).toBe(1)
        const code = chunks.get(withWatcher[0]!)!
        const at = code.indexOf('data-ui-image')
        // The watcher's own code: from its attribute to the end of its body.
        const body = code.slice(at, code.indexOf('removeEventListener', at))
        expect(body.length + 'removeEventListener'.length * 2).toBeLessThan(600)
    })
})

describe("the app's theme in the built CSS (#975)", () => {
    it('ships src/theme.css in the client CSS, after the kit tokens it overrides', () => {
        const sheets = readdirSync(assetsDir)
            .filter((f) => f.endsWith('.css'))
            .map((f) => readFileSync(join(assetsDir, f), 'utf8'))
        // `--app-brand` and `--accent: #2dd4bf` are set only in src/theme.css.
        const withTheme = sheets.filter((css) =>
            /--app-brand:\s*#f59e0b/.test(css)
        )
        expect(withTheme.length).toBe(1)
        const css = withTheme[0]!
        const kitAccent = css.search(/--accent:\s*#38bdf8/)
        const appAccent = css.search(/--accent:\s*#2dd4bf/)
        expect(kitAccent).toBeGreaterThanOrEqual(0)
        expect(appAccent).toBeGreaterThan(kitAccent)
    })
})

describe("a shell-only app component's CSS in the built CSS (#979)", () => {
    it('ships it in the stylesheet a page that does not import it links', () => {
        // `.shell-mark-dot` is only in src/components/shell-mark.component.css,
        // which only src/app.tsx reaches (through views/shell-footer.tsx).
        const withMark = readdirSync(assetsDir).filter(
            (f) =>
                f.endsWith('.css') &&
                /\.shell-mark-dot\s*\{/.test(
                    readFileSync(join(assetsDir, f), 'utf8')
                )
        )
        expect(withMark.length).toBe(1)
        // The prerendered /architecture page imports no app component.
        const page = readFileSync(
            join(appDir, 'dist', 'client', 'architecture.html'),
            'utf8'
        )
        expect(page).toContain(`href="/assets/${withMark[0]}"`)
    })
})
