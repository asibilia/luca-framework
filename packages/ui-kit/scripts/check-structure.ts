#!/usr/bin/env bun
/**
 * The UI kit's structure check (part of `bun run lint`), the plan's
 * `check-structure.ts` (packages/ui-kit/docs/ui-kit-structure.md):
 *
 * 1. every `exports` key's target sits in `src/<its first segment>/`, and
 *    every folder in `src/` is a subpath or `runtime/`;
 * 2. the kit's own layers, over the whole value-import graph (type-only
 *    imports are erased): see `ALLOWED` below;
 * 3. Effect is unreachable from every browser or both-sides subpath;
 * 4. file and folder names are kebab-case, and a test sits next to the code
 *    it tests (a `<name>.test.ts` beside a `<name>.ts(x)` or in `fixtures/`);
 * 5. every lint plugin rule has `valid*` and `invalid*` fixtures and is
 *    listed in `all.json`;
 * 6. the kit's migrations use `snake_case` table and column names.
 *
 * The pack check (every export target ships, no test ships) is
 * `scripts/check-pack.ts`, a gate step.
 *
 * Usage: bun packages/ui-kit/scripts/check-structure.ts
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

import { migrationNameProblems } from '../src/build/check.ts'

const KIT = resolve(import.meta.dir, '..')
const PLUGIN = resolve(KIT, '../oxlint-plugin-ui-kit')

/** A kit file's layer: its subpath folder (`live/server`), or `live` for the shared live core. */
export function layerOf(path: string): string {
    const parts = path.split('/')
    const [top, second] = parts
    if (top === 'live' || top === 'ui') {
        if (parts.length > 2 && second !== undefined) return `${top}/${second}`
        return top
    }
    return top ?? ''
}

/** Which layers each layer may import values from (itself included). */
export const ALLOWED: Readonly<Record<string, readonly string[]>> = {
    logic: ['logic', 'live'],
    live: ['live', 'logic'],
    runtime: ['runtime', 'logic', 'live'],
    ui: ['ui', 'ui/components', 'ui/styles'],
    // `runtime` for the file parts: they keep a picked or dropped `File`
    // where the `readFile` Command finds it.
    'ui/components': ['ui', 'ui/components', 'runtime'],
    'ui/html': ['ui/html'],
    'ui/chart': ['ui/chart', 'ui', 'ui/components'],
    'ui/code-editor': ['ui/code-editor', 'ui', 'ui/components'],
    'ui/collab-text': ['ui/collab-text', 'ui', 'ui/components'],
    view: ['view', 'logic', 'live', 'runtime', 'ui', 'ui/components'],
    tasks: ['tasks', 'logic'],
    client: ['client', 'view', 'logic', 'live', 'runtime', 'ui'],
    render: ['render', 'view', 'logic', 'runtime', 'ui'],
    server: ['server', 'logic'],
    'live/server': ['live/server', 'live', 'logic'],
    'live/cursors': ['live/cursors', 'live', 'logic', 'runtime', 'view', 'ui'],
    'live/collab': [
        'live/collab',
        'live',
        'logic',
        'runtime',
        'view',
        'ui',
        'ui/collab-text',
    ],
    worker: ['worker', 'server', 'render', 'live/server', 'live', 'logic'],
    vite: ['vite', 'alchemy', 'build', 'worker', 'server', 'logic', 'live'],
    build: ['build', 'vite', 'alchemy', 'worker', 'server', 'logic', 'live'],
    alchemy: ['alchemy', 'logic', 'live'],
    // `server` for fakes of the kit's server services (`fakeMailer`).
    test: [
        'test',
        'logic',
        'live',
        'live/server',
        'runtime',
        'view',
        'ui',
        'server',
    ],
}

/** Layers that run in the browser (or on both sides): Effect must be unreachable from them. */
export const BROWSER_LAYERS: ReadonlySet<string> = new Set([
    'logic',
    'live',
    'runtime',
    'ui',
    'ui/components',
    'ui/html',
    'ui/chart',
    'ui/code-editor',
    'ui/collab-text',
    'view',
    'tasks',
    'client',
    'live/cursors',
    'live/collab',
])

/** Packages a layer may not import at all. */
const BANNED: Readonly<Record<string, RegExp>> = {
    logic: /^(solid-js|@solidjs\/|effect)/,
    live: /^(solid-js|@solidjs\/|effect)/,
    runtime: /^(solid-js|@solidjs\/|effect)/,
}
const NODE_ONLY_LAYERS = new Set(['vite', 'build', 'alchemy', 'test'])
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)*$/
const TEST = /\.(test|e2e\.test|probe|check)\.tsx?$/

function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const full = join(dir, name)
        return statSync(full).isDirectory() ? walk(full) : [full]
    })
}

function resolveImport(from: string, spec: string): string | undefined {
    const base = resolve(dirname(from), spec.split('?')[0] ?? spec)
    for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')])
        if (existsSync(c) && statSync(c).isFile()) return c
    return undefined
}

/** Every structure problem in the kit (empty when it passes). */
export function structureProblems(): string[] {
    const src = join(KIT, 'src')
    const problems: string[] = []
    const files = walk(src)
    const rel = (file: string) => relative(src, file)

    // 1. exports <-> folders
    const manifest = JSON.parse(readFileSync(join(KIT, 'package.json'), 'utf8'))
    const subpathFolders = new Set<string>()
    for (const [key, entry] of Object.entries<unknown>(manifest.exports)) {
        if (key === './package.json' || key.startsWith('./migrations')) continue
        const first = key.slice(2).split('/')[0] ?? ''
        subpathFolders.add(first)
        const target =
            typeof entry === 'string'
                ? entry
                : (entry as Record<string, string>).default
        if (!target?.startsWith(`./src/${first}/`))
            problems.push(
                `exports ${key}: target ${target} is not in src/${first}/`
            )
    }
    for (const name of readdirSync(src)) {
        if (!statSync(join(src, name)).isDirectory()) continue
        if (name !== 'runtime' && !subpathFolders.has(name))
            problems.push(`src/${name}/ is neither a subpath nor runtime/`)
    }

    // 2 + 3. the import graph (value imports; tests left out)
    const ts = new Bun.Transpiler({ loader: 'ts' })
    const tsx = new Bun.Transpiler({ loader: 'tsx' })
    const code = files.filter(
        (f) =>
            /\.tsx?$/.test(f) &&
            !f.endsWith('.d.ts') &&
            !TEST.test(f) &&
            !f.includes('/fixtures/')
    )
    const edges = new Map<string, { spec: string; file?: string }[]>()
    for (const file of code) {
        const transpiler = file.endsWith('.tsx') ? tsx : ts
        const imports = transpiler.scanImports(readFileSync(file, 'utf8'))
        edges.set(
            file,
            imports.map((i) => ({
                spec: i.path,
                file: i.path.startsWith('.')
                    ? resolveImport(file, i.path)
                    : undefined,
            }))
        )
    }
    for (const [file, list] of edges) {
        const layer = layerOf(rel(file))
        const allowed = ALLOWED[layer]
        if (!allowed) {
            problems.push(`${rel(file)}: layer "${layer}" has no rule`)
            continue
        }
        for (const edge of list) {
            if (edge.file === undefined) {
                if (BANNED[layer]?.test(edge.spec))
                    problems.push(
                        `${rel(file)}: ${layer}/ may not import ${edge.spec}`
                    )
                continue
            }
            if (!edge.file.startsWith(src)) continue
            const target = layerOf(rel(edge.file))
            if (!allowed.includes(target))
                problems.push(
                    `${rel(file)}: ${layer}/ may not import ${target}/ (${rel(edge.file)})`
                )
            if (!NODE_ONLY_LAYERS.has(layer) && NODE_ONLY_LAYERS.has(target))
                problems.push(
                    `${rel(file)}: a runtime layer reaches the Node-only ${target}/`
                )
        }
    }
    for (const file of code.filter((f) =>
        BROWSER_LAYERS.has(layerOf(rel(f)))
    )) {
        const seen = new Set([file])
        const queue = [file]
        while (queue.length > 0) {
            const next = queue.shift() ?? ''
            for (const edge of edges.get(next) ?? []) {
                if (edge.file === undefined) {
                    if (/^effect(\/|$)/.test(edge.spec)) {
                        problems.push(
                            `${rel(file)}: Effect is reachable (through ${rel(next)})`
                        )
                        queue.length = 0
                        break
                    }
                    continue
                }
                if (!seen.has(edge.file) && edge.file.startsWith(src)) {
                    seen.add(edge.file)
                    queue.push(edge.file)
                }
            }
        }
    }

    // 4. names and test placement
    for (const file of walk(KIT).filter(
        (f) => !/\/(node_modules|dist)\//.test(f)
    )) {
        const path = relative(KIT, file)
        for (const part of path.split('/')) {
            if (
                !KEBAB.test(part) &&
                !/^[A-Z]+(\.md)?$/.test(part) &&
                !part.startsWith('.') &&
                part !== 'package.json' &&
                !/^tsconfig(\.build)?\.json$/.test(part)
            )
                problems.push(`${path}: "${part}" is not kebab-case`)
        }
        if (
            !/\.test\.tsx?$/.test(file) ||
            /\/fixtures\//.test(file) ||
            !path.startsWith('src/')
        )
            continue
        const base = file.replace(/(\.e2e)?\.test\.tsx?$/, '')
        const subject = [
            `${base}.ts`,
            `${base}.tsx`,
            join(base, 'index.ts'),
            join(base, 'index.tsx'),
        ]
        if (!subject.some((s) => existsSync(s)) && !existsSync(dirname(file)))
            problems.push(`${path}: no ${relative(KIT, base)}.ts(x) next to it`)
    }

    // 5. plugin rules: fixtures and all.json
    if (existsSync(PLUGIN)) {
        const all = JSON.parse(readFileSync(join(PLUGIN, 'all.json'), 'utf8'))
        const listed = new Set(
            Object.keys(all.rules ?? {}).map((r) => r.replace(/^ui-kit\//, ''))
        )
        for (const name of readdirSync(join(PLUGIN, 'src', 'rules'))) {
            const rule = name.replace(/\.js$/, '')
            if (!listed.has(rule))
                problems.push(`plugin rule ${rule} is not in all.json`)
            const fixtures = join(PLUGIN, 'fixtures', rule)
            const entries = existsSync(fixtures) ? readdirSync(fixtures) : []
            if (!entries.some((e) => e.startsWith('valid')))
                problems.push(`plugin rule ${rule} has no valid* fixture`)
            if (!entries.some((e) => e.startsWith('invalid')))
                problems.push(`plugin rule ${rule} has no invalid* fixture`)
        }
    }

    // 6. migrations
    for (const file of readdirSync(join(KIT, 'migrations')).filter((f) =>
        f.endsWith('.sql')
    )) {
        for (const problem of migrationNameProblems(
            readFileSync(join(KIT, 'migrations', file), 'utf8')
        ))
            problems.push(`migrations/${file}: ${problem} is not snake_case`)
    }
    return problems
}

if (import.meta.main) {
    const problems = structureProblems()
    for (const problem of problems) console.error(problem)
    console.log(
        problems.length === 0
            ? 'ui-kit structure: ok'
            : `ui-kit structure: ${problems.length} problem(s)`
    )
    process.exitCode = problems.length === 0 ? 0 : 1
}
