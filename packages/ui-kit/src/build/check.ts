import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

import { loadSecuritySync } from './app-modules.ts'
import { componentCssFileProblems } from './component-css-check.ts'
import { themeFileProblems } from './theme-check.ts'

export { componentCssProblems } from './component-css-check.ts'
export { themeProblems } from './theme-check.ts'

/**
 * `ui-kit check`: the import-graph checks lint can't do one file at a
 * time, over a layer-first app's `src/`, plus its migrations' names.
 *
 * 1. No Effect is reachable from a browser folder: from every file in
 *    `lib/`, `models/`, `commands/`, `page-models/`, `queries/`,
 *    `mutations/`, `components/`, `views/`, `islands/`, `pages/` and the
 *    root tables,
 *    following value imports (type-only imports are erased; `import()` is
 *    a lazy chunk, checked on its own; `server/functions/` are RPC stubs in
 *    the browser), nothing reaches `effect` or a server-only kit subpath.
 * 2. A model reaches nothing impure: from `models/`, no Solid, no Effect,
 *    no `.tsx`, and only the kit's `/logic` and `/live`.
 * 3. Migrations use `snake_case` table and column names.
 * 4. An `Image` `src` string literal on another origin is in the app's
 *    `img` hosts (`src/security.ts`).
 * 5. A `src/security.ts` is reached from `worker/` (passed to
 *    `defineServerApp({ security })`), so SSR pages send the same policy
 *    as the prerendered pages `ui-kit prerender` gives it to.
 * 6. `src/theme.css` holds only the app's token values
 *    (`themeProblems`, in `theme-check.ts`).
 * 7. Each `src/components/*.component.css` takes colors, radii and fonts
 *    from `var()` (`componentCssProblems`, in `component-css-check.ts`).
 *
 * The built-bundle check (an app's `client-bundle` e2e test) stays as the
 * final guard.
 */

const BROWSER_FOLDERS = [
    'lib',
    'models',
    'commands',
    'page-models',
    'queries',
    'mutations',
    'components',
    'views',
    'islands',
    'pages',
] as const

const ROOT_BROWSER_FILES = [
    'routes.ts',
    'islands.ts',
    'live-rooms.ts',
    'site.ts',
    'security.ts',
    'browser-tasks.ts',
    'app.tsx',
    'document.tsx',
    'entry-client.tsx',
]

const SERVER_ONLY =
    /^(effect(\/.*)?|@alecsibilia\/ui-kit\/(server|worker|render|live\/server|alchemy|vite|build|test)(\/.*)?)$/
const IMPURE_FOR_MODELS =
    /^(effect(\/.*)?|solid-js(\/.*)?|@solidjs\/.*|@alecsibilia\/ui-kit\/(?!logic$|live$).*)$/

const SNAKE = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/

const isTest = (file: string) =>
    /\.(test|e2e\.test|probe|check)\.tsx?$/.test(file)

function sourceFiles(dir: string): string[] {
    if (!existsSync(dir)) return []
    return readdirSync(dir).flatMap((name) => {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) return sourceFiles(full)
        return /\.(ts|tsx)$/.test(name) &&
            !name.endsWith('.d.ts') &&
            !isTest(name)
            ? [full]
            : []
    })
}

/** A relative specifier resolved to a file (`.ts`, `.tsx`, `/index.ts`), or `undefined`. */
function resolveFile(from: string, spec: string): string | undefined {
    const base = resolve(dirname(from), spec)
    for (const candidate of [
        base,
        `${base}.ts`,
        `${base}.tsx`,
        join(base, 'index.ts'),
    ]) {
        if (existsSync(candidate) && statSync(candidate).isFile())
            return candidate
    }
    return undefined
}

interface Edge {
    readonly spec: string
    readonly file: string | undefined
}

/** The value imports of every file (static ones; `import()` is left out). */
function importGraph(files: readonly string[]): Map<string, Edge[]> {
    const ts = new Bun.Transpiler({ loader: 'ts' })
    const tsx = new Bun.Transpiler({ loader: 'tsx' })
    const graph = new Map<string, Edge[]>()
    for (const file of files) {
        const transpiler = file.endsWith('.tsx') ? tsx : ts
        const imports = transpiler
            .scanImports(readFileSync(file, 'utf8'))
            .filter((entry) => entry.kind !== 'dynamic-import')
        graph.set(
            file,
            imports.map((entry) => ({
                spec: entry.path,
                file: entry.path.startsWith('.')
                    ? resolveFile(file, entry.path)
                    : undefined,
            }))
        )
    }
    return graph
}

/** The first path from `start` to a package matching `banned`, or `undefined`. */
function reach(
    graph: Map<string, Edge[]>,
    start: string,
    banned: RegExp,
    stop: (file: string) => boolean,
    bannedFile: (file: string) => boolean = () => false
): string[] | undefined {
    const seen = new Set<string>([start])
    const queue: [string, string[]][] = [[start, [start]]]
    while (queue.length > 0) {
        const [file, path] = queue.shift() ?? ['', []]
        for (const edge of graph.get(file) ?? []) {
            if (edge.file === undefined) {
                if (banned.test(edge.spec)) return [...path, edge.spec]
                continue
            }
            if (bannedFile(edge.file)) return [...path, edge.file]
            if (seen.has(edge.file) || stop(edge.file)) continue
            seen.add(edge.file)
            queue.push([edge.file, [...path, edge.file]])
        }
    }
    return undefined
}

/** `snake_case` problems in a migration's `CREATE TABLE` / `ADD COLUMN` names. */
export function migrationNameProblems(sql: string): string[] {
    const problems: string[] = []
    const body = sql.replace(/--.*$/gm, '')
    for (const match of body.matchAll(
        /CREATE TABLE(?: IF NOT EXISTS)?\s+(\w+)\s*\(([\s\S]*?)\);/gi
    )) {
        const table = match[1] ?? ''
        if (!SNAKE.test(table)) problems.push(`table "${table}"`)
        for (const line of (match[2] ?? '').split(',')) {
            const column = /^\s*(\w+)/.exec(line)?.[1]
            if (
                column === undefined ||
                /^(PRIMARY|FOREIGN|UNIQUE|CHECK|CONSTRAINT)$/i.test(column)
            )
                continue
            if (!SNAKE.test(column))
                problems.push(`column "${table}.${column}"`)
        }
    }
    for (const match of body.matchAll(
        /ALTER TABLE\s+(\w+)\s+ADD COLUMN\s+(\w+)/gi
    )) {
        if (!SNAKE.test(match[2] ?? ''))
            problems.push(`column "${match[1]}.${match[2]}"`)
    }
    return problems
}

/** Every `<Image src="...">` string literal in a `.tsx` source. */
function imageSrcLiterals(source: string): string[] {
    return [
        ...source.matchAll(
            /<Image\b[^>]*?\ssrc=(?:"([^"]*)"|'([^']*)'|\{\s*(["'`])([^"'`$]*)\3\s*\})/g
        ),
    ].map((match) => match[1] ?? match[2] ?? match[4] ?? '')
}

/** The origin of an absolute (or protocol-relative) URL, or `undefined`. */
function absoluteOrigin(src: string): string | undefined {
    if (!/^([a-z][a-z0-9+.-]*:)?\/\//i.test(src)) return undefined
    try {
        return new URL(src, 'https://self.invalid').origin
    } catch {
        return undefined
    }
}

/**
 * An `Image` whose `src` literal is an absolute URL on a host outside the
 * app's `img` hosts (the security table, loaded as `ui-kit prerender`
 * loads it). A non-literal `src` is left to the browser's CSP.
 */
function imageHostProblems({
    appDir,
    files,
}: {
    readonly appDir: string
    readonly files: readonly string[]
}): string[] {
    const outside = files
        .filter((file) => file.endsWith('.tsx'))
        .flatMap((file) => imageSrcLiterals(readFileSync(file, 'utf8')))
        .filter((src) => absoluteOrigin(src) !== undefined)
    if (outside.length === 0) return []
    const allowed = new Set(
        (loadSecuritySync(appDir).cspHosts.img ?? []).map(
            (host) => absoluteOrigin(host) ?? host
        )
    )
    return outside
        .filter((src) => !allowed.has(absoluteOrigin(src) ?? ''))
        .map(
            (src) =>
                `Image src "${src}" is on a host that isn't in the app's img hosts (src/security.ts).`
        )
}

/** Whether any of `starts` imports `target`, directly or through other files. */
function reachesFile({
    graph,
    starts,
    target,
}: {
    readonly graph: ReadonlyMap<string, Edge[]>
    readonly starts: readonly string[]
    readonly target: string
}): boolean {
    const seen = new Set(starts)
    const queue = [...starts]
    for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
        for (const edge of graph.get(file) ?? []) {
            if (edge.file === target) return true
            if (edge.file === undefined || seen.has(edge.file)) continue
            seen.add(edge.file)
            queue.push(edge.file)
        }
    }
    return false
}

const SECURITY_NOT_WIRED =
    'src/security.ts is not imported by the Worker: pass it as defineServerApp({ security }) in worker/, or SSR pages keep the kit default CSP while prerendered pages use src/security.ts.'

/**
 * A `src/security.ts` that no file under `worker/` reaches: `ui-kit
 * prerender` reads it by its place, but the Worker gets it only through
 * `defineServerApp({ security })`, so SSR pages would keep the kit
 * defaults while prerendered pages send the app's policy.
 */
function securityWiringProblems({
    appDir,
    graph,
}: {
    readonly appDir: string
    readonly graph: ReadonlyMap<string, Edge[]>
}): string[] {
    const table = resolve(appDir, 'src/security.ts')
    if (!existsSync(table)) return []
    const workerFiles = sourceFiles(resolve(appDir, 'worker'))
    const all = new Map([...graph, ...importGraph(workerFiles)])
    const wired = reachesFile({
        graph: all,
        starts: workerFiles,
        target: table,
    })
    return wired ? [] : [SECURITY_NOT_WIRED]
}

/** Every problem in the app at `appDir` (empty when it passes). */
export function checkApp(appDir: string): string[] {
    const src = resolve(appDir, 'src')
    const files = sourceFiles(src)
    const graph = importGraph(files)
    const rel = (file: string) => relative(appDir, file)
    // A file as a path relative to the app, a package as its specifier.
    const show = (step: string) => (step.startsWith('/') ? rel(step) : step)
    const problems: string[] = []
    const isFunctions = (file: string) =>
        rel(file).startsWith('src/server/functions/')

    const browserRoots = files.filter((file) => {
        const path = relative(src, file)
        const folder = path.split('/')[0] ?? ''
        return (
            (BROWSER_FOLDERS as readonly string[]).includes(folder) ||
            ROOT_BROWSER_FILES.includes(path)
        )
    })
    for (const root of browserRoots) {
        const path = reach(graph, root, SERVER_ONLY, isFunctions)
        if (path)
            problems.push(
                `browser code reaches server-only ${show(path.at(-1) ?? '')}: ${path.map(show).join(' -> ')}`
            )
    }
    for (const model of files.filter((f) =>
        relative(src, f).startsWith('models/')
    )) {
        const path = reach(
            graph,
            model,
            IMPURE_FOR_MODELS,
            () => false,
            (file) => file.endsWith('.tsx')
        )
        if (path)
            problems.push(
                `model reaches impure ${show(path.at(-1) ?? '')}: ${path.map(show).join(' -> ')}`
            )
    }
    problems.push(...imageHostProblems({ appDir, files }))
    problems.push(...securityWiringProblems({ appDir, graph }))
    problems.push(...themeFileProblems(appDir))
    problems.push(...componentCssFileProblems(appDir))
    const migrations = resolve(appDir, 'migrations')
    if (existsSync(migrations)) {
        for (const file of readdirSync(migrations).filter((f) =>
            f.endsWith('.sql')
        )) {
            for (const problem of migrationNameProblems(
                readFileSync(join(migrations, file), 'utf8')
            ))
                problems.push(
                    `migrations/${file}: ${problem} is not snake_case`
                )
        }
    }
    return problems
}
