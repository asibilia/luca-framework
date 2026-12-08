// Where a file sits in an app built on @alecsibilia/ui-kit: the layer-first
// layout (the kit's docs/ui-kit-structure.md, section 2), worked out
// from the file path alone. Rules that need the app's `src/` find it as the
// nearest `/src/` segment of the path, so a rule fixture can mimic an app
// under `fixtures/<rule>/<case>/src/...`.
import fs from 'node:fs'
import path from 'node:path'

/** The kit's package name. It has no bare import: every import names a subpath. */
export const KIT = '@alecsibilia/ui-kit'

/** Every subpath the kit exports (`@alecsibilia/ui-kit/<subpath>`). */
export const KIT_SUBPATHS = new Set([
    'logic',
    'view',
    'ui',
    'ui/jsx-runtime',
    'ui/jsx-dev-runtime',
    'ui/html',
    'ui/html/jsx-runtime',
    'ui/html/jsx-dev-runtime',
    'ui/styles.css',
    'ui/chart',
    'ui/code-editor',
    'ui/collab-text',
    'tasks',
    'client',
    'render',
    'server',
    'live',
    'live/server',
    'live/cursors',
    'live/collab',
    'worker',
    'vite',
    'build',
    'alchemy',
    'test',
])

/** Is `source` the kit (any subpath, or the bare name)? */
export const isKitSource = (source) =>
    typeof source === 'string' &&
    (source === KIT || source.startsWith(`${KIT}/`))

/**
 * The kit subpath of `source` (`logic` for `@alecsibilia/ui-kit/logic`),
 * `''` for the bare package name, or undefined when `source` is not the kit.
 */
export const kitSubpath = (source) => {
    if (!isKitSource(source)) return undefined
    return source === KIT ? '' : source.slice(KIT.length + 1)
}

/** Layer folders directly under `src/`. */
export const SRC_FOLDERS = new Set([
    'lib',
    'schemas',
    'models',
    'commands',
    'page-models',
    'queries',
    'mutations',
    'components',
    'views',
    'islands',
    'pages',
    'browser-tasks',
])

/** The kit's JSX source for app components (`src/components/` only). */
export const HTML_JSX_SOURCE = `${KIT}/ui/html`

/** Is `source` the `/ui/html` JSX source or its runtime? */
export const isHtmlJsxSource = (source) =>
    typeof source === 'string' &&
    (source === HTML_JSX_SOURCE || source.startsWith(`${HTML_JSX_SOURCE}/`))

/** Layer folders under `src/server/`. */
export const SERVER_FOLDERS = new Set(['functions', 'programs', 'services'])

/** Root tables in `src/` (pure data), by base name. */
export const TABLES = new Set([
    'routes',
    'islands',
    'live-rooms',
    'resources',
    'security',
    'site',
    'sitemap-sources',
    'browser-tasks',
])

/** Other allowed root files in `src/`, with their kind. */
export const ROOT_FILES = new Map([
    ['app.tsx', 'shell'],
    ['document.tsx', 'shell'],
    ['entry-client.tsx', 'entry'],
    ['entry-server.tsx', 'entry'],
    ['env.d.ts', 'env'],
    // The app's theme (its token values), imported only by `document.tsx`.
    ['theme.css', 'theme'],
])

/**
 * Allowed root files in `src/server/`. `bindings.ts` stays until the
 * bindings are derived from the Alchemy declaration (directory-structure.md,
 * "Worker and server").
 */
export const SERVER_ROOT_FILES = new Set([
    'layer.ts',
    'room-hooks.ts',
    'bindings.ts',
])

/** Test-like files: tests, end-to-end tests, browser probes, type checks. */
const TEST_FILE = /\.(?:test|e2e\.test|probe|check)\.[cm]?[jt]sx?$/

/**
 * Is this a test, probe or type-check file (which may import anything)?
 * By name, or by a `tests/` or `fixtures/` folder below the nearest `src/`.
 */
export const isTestFile = (filename) => {
    const posix = toPosix(filename)
    if (TEST_FILE.test(posix)) return true
    const srcAt = posix.lastIndexOf('/src/')
    return (
        srcAt !== -1 &&
        /(?:^|\/)(?:tests|fixtures)\//.test(posix.slice(srcAt + 5))
    )
}

/**
 * Strips a test marker (`x.model.test.ts` -> `x.model`), else undefined.
 * A view probe (`x.view.probe.tsx`) tests the view `x.tsx`, so it gives `x`.
 */
export const stripTestMarker = (base) => {
    const viewProbe = /^(.*)\.view\.probe\.tsx$/.exec(base)
    if (viewProbe) return viewProbe[1]
    const match = /^(.*)\.(?:test|e2e\.test|probe|check)\.[cm]?[jt]sx?$/.exec(
        base
    )
    return match ? match[1] : undefined
}

export const toPosix = (file) => file.replaceAll('\\', '/')

const CODE_EXTENSION = /\.(?:d\.ts|[cm]?[jt]sx?)$/

/** Base name without its code extension (`x.model.ts` -> `x.model`). */
export const stripExtension = (name) => name.replace(CODE_EXTENSION, '')

/**
 * Where `file` (an absolute path, with or without its extension) sits:
 *
 * - `{ area: "src", src, rel, segments, layer, name }` for a file under the
 *   nearest `src/`. `layer` is a folder (`models`), `server/functions`, ...,
 *   `table`, `shell`, `entry`, `env`, `server-root`, or `unknown`; `name`
 *   is the table or root file name for root files.
 * - `{ area: "worker", app }` for a file under a `worker/` folder.
 * - `{ area: "alchemy", app }` for `alchemy.run.ts`.
 * - undefined elsewhere.
 */
export const locate = (file) => {
    const posix = toPosix(file)
    const srcAt = posix.lastIndexOf('/src/')
    const workerAt = posix.lastIndexOf('/worker/')
    if (workerAt > srcAt) {
        return { area: 'worker', app: posix.slice(0, workerAt) }
    }
    if (srcAt === -1) {
        if (/(?:^|\/)alchemy\.run(?:\.ts)?$/.test(posix)) {
            return { area: 'alchemy', app: path.posix.dirname(posix) }
        }
        return undefined
    }
    const src = posix.slice(0, srcAt + 4)
    const rel = posix.slice(srcAt + 5)
    const segments = rel.split('/')
    return { area: 'src', src, rel, segments, ...layerOf(segments) }
}

const layerOf = (segments) => {
    const [first, second] = segments
    if (segments.length === 1) {
        const base = stripTestMarker(first) ?? stripExtension(first)
        if (TABLES.has(base)) return { layer: 'table', name: base }
        if (SRC_FOLDERS.has(base)) return { layer: base }
        if (base === 'server') return { layer: 'server-root', name: base }
        for (const [file, kind] of ROOT_FILES) {
            if (stripExtension(file) === base)
                return { layer: kind, name: base }
        }
        return { layer: 'unknown', name: first }
    }
    if (first === 'server') {
        if (SERVER_FOLDERS.has(second)) return { layer: `server/${second}` }
        if (segments.length === 2) {
            const base = stripTestMarker(second) ?? stripExtension(second)
            const known = [...SERVER_ROOT_FILES].some(
                (f) => stripExtension(f) === base
            )
            return { layer: known ? 'server-root' : 'unknown', name: base }
        }
        return { layer: 'unknown' }
    }
    if (SRC_FOLDERS.has(first)) return { layer: first }
    return { layer: 'unknown' }
}

/** Where a relative `source` imported from `fromFile` points (no disk access). */
export const locateImport = (fromFile, source) => {
    if (typeof source !== 'string' || !source.startsWith('.')) return undefined
    const target = path.posix.resolve(
        path.posix.dirname(toPosix(fromFile)),
        source
    )
    return { target, where: locate(target) }
}

/** The base name of a target path, without extension or query. */
export const targetBase = (target) =>
    stripExtension(path.posix.basename(target))

/** Kebab-case name part (`plan-notes`, `v2`). */
export const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

// --- Reading other files (for rules that look across the app) ------------

const STATIC_IMPORT_RE =
    /(?:^|[;\n])\s*(?:import|export)\s+(type\s+)?(?:[^"';]*?\bfrom\s*)?["']([^"']+)["']/g
const DYNAMIC_IMPORT_RE = /\bimport\s*\(\s*["']([^"']+)["']/g
const importsCache = new Map()

/**
 * Relative imports of the file at `file` (read from disk), as absolute
 * target paths without their extension: `{ values, dynamics }` (type-only
 * imports and `?raw`-style imports left out). Cached per file and mtime.
 */
export const importsOfFile = (file) => {
    let stat
    try {
        stat = fs.statSync(file)
    } catch {
        return { values: new Set(), dynamics: new Set() }
    }
    const cached = importsCache.get(file)
    if (cached && cached.mtime === stat.mtimeMs) return cached.imports
    const code = fs.readFileSync(file, 'utf8')
    const resolveAll = (specs) =>
        new Set(
            specs
                .filter((s) => s.startsWith('.') && !s.includes('?'))
                .map((s) =>
                    withoutExtension(path.resolve(path.dirname(file), s))
                )
        )
    const imports = {
        values: resolveAll(
            [...code.matchAll(STATIC_IMPORT_RE)]
                .filter((m) => !m[1])
                .map((m) => m[2])
        ),
        dynamics: resolveAll(
            [...code.matchAll(DYNAMIC_IMPORT_RE)].map((m) => m[1])
        ),
    }
    importsCache.set(file, { mtime: stat.mtimeMs, imports })
    return imports
}

/** An absolute path without its code extension. */
export const withoutExtension = (file) =>
    toPosix(file).replace(CODE_EXTENSION, '')

/** Code files in `dir` and one level of subfolders (feature subfolders). */
export const codeFilesIn = (dir) => {
    const out = []
    const visit = (folder, depth) => {
        let entries = []
        try {
            entries = fs.readdirSync(folder, { withFileTypes: true })
        } catch {
            return
        }
        for (const entry of entries) {
            const full = path.join(folder, entry.name)
            if (entry.isDirectory() && depth < 1) visit(full, depth + 1)
            else if (entry.isFile() && CODE_EXTENSION.test(entry.name)) {
                out.push(full)
            }
        }
    }
    visit(dir, 0)
    return out
}
