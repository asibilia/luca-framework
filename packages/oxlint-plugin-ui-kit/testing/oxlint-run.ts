import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    rmSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'

/**
 * Test helpers for the plugin's tests (never shipped): run the repo's
 * oxlint, read its JSON report, and find fixtures.
 */

/** The oxlint the repo pins (root package.json); the tests run that binary. */
export const OXLINT_VERSION = '1.95.0'

export const PACKAGE_DIR = join(import.meta.dir, '..')
export const REPO_DIR = join(PACKAGE_DIR, '..', '..')
export const OXLINT_BIN = join(REPO_DIR, 'node_modules', '.bin', 'oxlint')
export const FIXTURES_DIR = join(PACKAGE_DIR, 'fixtures')
export const PLUGIN_ENTRY = join(PACKAGE_DIR, 'src', 'index.js')

export type Diagnostic = {
    code: string
    filename: string
    message: string
    line: number
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null

/** The first label's line of an oxlint JSON diagnostic, or 0. */
const firstLine = (labels: unknown): number => {
    if (!Array.isArray(labels)) return 0
    const [first]: unknown[] = labels
    if (!isRecord(first) || !isRecord(first.span)) return 0
    return typeof first.span.line === 'number' ? first.span.line : 0
}

/** Parses `oxlint --format json` output into diagnostics. */
export const parseDiagnostics = (stdout: string): Diagnostic[] => {
    const report: unknown = JSON.parse(stdout)
    if (!isRecord(report) || !Array.isArray(report.diagnostics)) {
        throw new Error(`oxlint printed no diagnostics list: ${stdout}`)
    }
    const items: unknown[] = report.diagnostics
    return items.filter(isRecord).map((d) => ({
        code: String(d.code ?? ''),
        filename: String(d.filename ?? ''),
        message: String(d.message ?? ''),
        line: firstLine(d.labels),
    }))
}

/** Runs oxlint with `config` (a path) over `.` in `cwd`. */
export const runOxlint = ({
    config,
    cwd,
}: {
    config: string
    cwd: string
}): { diagnostics: Diagnostic[]; stderr: string } => {
    const proc = Bun.spawnSync(
        [OXLINT_BIN, '-c', config, '--format', 'json', '.'],
        { cwd, stdout: 'pipe', stderr: 'pipe' }
    )
    return {
        diagnostics: parseDiagnostics(proc.stdout.toString()),
        stderr: proc.stderr.toString(),
    }
}

/** The preset path as an app's `.oxlintrc.json` names it. */
const PRESET =
    './node_modules/@alecsibilia/oxlint-plugin-ui-kit/recommended.json'

/**
 * How {@link lintTempApp} configures oxlint: `rules` turns on only those
 * rules (the plugin loaded by path, oxlint's own categories off); `preset`
 * writes an `.oxlintrc.json` that extends `recommended.json` from
 * `node_modules` (the plugin linked in), with optional `settings`.
 */
export type TempAppLint =
    | { readonly rules: Readonly<Record<string, unknown>> }
    | {
          readonly preset: true
          readonly settings?: Readonly<Record<string, unknown>>
      }

/**
 * Writes `files` (paths relative to the app) into a temp folder, lints it
 * with `lint`, removes the folder, and returns the diagnostics.
 *
 * @example
 * ```ts
 * const diagnostics = lintTempApp({
 *     files: { 'src/pages/home.tsx': source },
 *     lint: { rules: { 'ui-kit/layer-placement': 'error' } },
 * })
 * ```
 */
export const lintTempApp = ({
    files,
    lint,
}: {
    files: Readonly<Record<string, string>>
    lint: TempAppLint
}): Diagnostic[] => {
    const dir = mkdtempSync(join(tmpdir(), 'ui-kit-lint-app-'))
    const write = (rel: string, text: string) => {
        mkdirSync(dirname(join(dir, rel)), { recursive: true })
        writeFileSync(join(dir, rel), text)
    }
    try {
        for (const [rel, text] of Object.entries(files)) write(rel, text)
        const config = join(dir, '.oxlintrc.json')
        if ('rules' in lint) {
            const jsPlugins = [{ name: 'ui-kit', specifier: PLUGIN_ENTRY }]
            const categories = { correctness: 'off' }
            const { rules } = lint
            write(
                '.oxlintrc.json',
                JSON.stringify({ plugins: [], categories, jsPlugins, rules })
            )
        } else {
            const scope = join(dir, 'node_modules', '@alecsibilia')
            mkdirSync(scope, { recursive: true })
            symlinkSync(PACKAGE_DIR, join(scope, 'oxlint-plugin-ui-kit'))
            const body = { extends: [PRESET], settings: lint.settings }
            write('.oxlintrc.json', JSON.stringify(body))
        }
        return runOxlint({ config, cwd: dir }).diagnostics
    } finally {
        rmSync(dir, { recursive: true, force: true })
    }
}

/** Every `.ts` / `.tsx` file under `dir`, as paths relative to `dir`, sorted. */
export const codeFilesUnder = (dir: string): string[] => {
    const out: string[] = []
    if (!existsSync(dir)) return out
    const visit = (folder: string) => {
        for (const name of readdirSync(folder)) {
            const full = join(folder, name)
            if (statSync(full).isDirectory()) visit(full)
            else if (/\.tsx?$/.test(name)) out.push(relative(dir, full))
        }
    }
    visit(dir)
    return out.sort()
}

/**
 * A fixture's case, from the first part of its path under the rule's
 * folder: `valid*` and `invalid*` files or folders; anything else is a
 * support file (still checked against its markers).
 */
export const caseOf = (relPath: string): 'valid' | 'invalid' | 'support' => {
    const first = relPath.split('/')[0] ?? ''
    if (first.startsWith('invalid')) return 'invalid'
    if (first.startsWith('valid')) return 'valid'
    return 'support'
}

/**
 * Expected diagnostics per line, from markers at the end of a line:
 * `// expect` (one), `// expect 2` (two), or `{/* expect *\/}` inside JSX
 * children.
 */
export const expectedLines = (source: string): Map<number, number> => {
    const out = new Map<number, number>()
    source.split('\n').forEach((line, index) => {
        const match =
            /(?:\/\/ expect(?: (\d+))?|\{\/\* expect(?: (\d+))? \*\/\})\s*$/.exec(
                line
            )
        if (match) out.set(index + 1, Number(match[1] ?? match[2] ?? 1))
    })
    return out
}

/** A line -> count map as sorted pairs, for comparing. */
export const sortedEntries = (map: Map<number, number>): [number, number][] =>
    [...map.entries()].sort((a, b) => a[0] - b[0])
