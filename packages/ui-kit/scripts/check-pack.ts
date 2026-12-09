#!/usr/bin/env bun
/**
 * Packs the UI kit and its lint plugin with `bun pm pack` into a throwaway
 * folder and checks each tarball (a gate step):
 *
 * - every `exports` target in the packed `package.json` ships;
 * - no test, probe, type check, fixture or test helper ships
 *   (`*.test.ts`, `*.e2e.test.ts`, `*.probe.ts`, `*.check.tsx`,
 *   `fixtures/`, `testing/`), and the kit ships no `src/`;
 * - no `catalog:` or `workspace:` range is left (an install would fail);
 * - the kit ships its README, its guides (`docs/*.md`) and the UI kit
 *   advocate (`agents/ui-kit-advocate.md`), which reads them in an app.
 *
 * Usage: bun packages/ui-kit/scripts/check-pack.ts [package dir ...]
 * (default: `packages/ui-kit` and `packages/oxlint-plugin-ui-kit`).
 */
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { ADVOCATE_FILE } from '../src/build/advocate.ts'

const REPO = resolve(import.meta.dir, '../../..')
const DEFAULT_PACKAGES = ['packages/ui-kit', 'packages/oxlint-plugin-ui-kit']

const NEVER_SHIPS =
    /(\.test\.tsx?|\.probe\.ts|\.check\.tsx)$|(^|\/)(fixtures|testing)\//

/** Every file path an `exports` value names (conditions flattened; `*` patterns left out). */
export function exportTargets(exports: unknown): string[] {
    if (typeof exports === 'string') return [exports]
    if (typeof exports !== 'object' || exports === null) return []
    return Object.values(exports).flatMap((value) => exportTargets(value))
}

/** Problems with a packed package: its manifest and its file list (paths under `package/`). */
export function packProblems({
    manifest,
    files,
    shipsSource,
    required,
}: {
    manifest: Readonly<Record<string, unknown>>
    files: readonly string[]
    shipsSource: boolean
    /** Files the package must ship besides its exports, such as the kit's guides. */
    required: readonly string[]
}): string[] {
    const shipped = new Set(files)
    const problems: string[] = []
    for (const path of required) {
        if (!shipped.has(path)) problems.push(`${path} is not in the package`)
    }
    for (const target of exportTargets(manifest.exports)) {
        if (target.includes('*')) continue
        const path = target.replace(/^\.\//, '')
        if (!shipped.has(path))
            problems.push(`export target ${target} is not in the package`)
    }
    for (const file of files) {
        if (NEVER_SHIPS.test(file))
            problems.push(
                `${file} ships (tests, probes, checks and fixtures never do)`
            )
        if (!shipsSource && file.startsWith('src/'))
            problems.push(`${file} ships (the kit ships dist/, not src/)`)
        if (file.startsWith('examples/'))
            problems.push(`${file} ships (examples never ship in the tarball)`)
    }
    for (const field of [
        'dependencies',
        'peerDependencies',
        'optionalDependencies',
    ]) {
        const ranges = manifest[field]
        if (typeof ranges !== 'object' || ranges === null) continue
        for (const [name, range] of Object.entries(ranges)) {
            if (
                typeof range === 'string' &&
                /^(catalog|workspace):/.test(range)
            )
                problems.push(`${field}.${name}: ${range} is unresolved`)
        }
    }
    return problems
}

/** What the kit must ship besides its exports: its README, guides and advocate. */
export async function kitRequiredFiles(kitDir: string): Promise<string[]> {
    const guides = (await readdir(join(kitDir, 'docs'))).filter((file) =>
        file.endsWith('.md')
    )
    return [
        'README.md',
        `agents/${ADVOCATE_FILE}`,
        ...guides.toSorted().map((file) => `docs/${file}`),
    ]
}

async function run(cmd: string[], cwd: string): Promise<string> {
    const child = Bun.spawn(cmd, { cwd, stdout: 'pipe', stderr: 'inherit' })
    const out = await new Response(child.stdout).text()
    if ((await child.exited) !== 0) throw new Error(`${cmd.join(' ')} failed`)
    return out
}

async function checkPackage(dir: string, work: string): Promise<string[]> {
    const packageDir = resolve(REPO, dir)
    const dest = join(work, dir.replace(/\//g, '-'))
    await run(
        [process.execPath, 'pm', 'pack', '--destination', dest],
        packageDir
    )
    const tarball = (await readdir(dest)).find((f) => f.endsWith('.tgz'))
    if (tarball === undefined) return [`${dir}: bun pm pack made no tarball`]
    const listing = await run(['tar', '-tzf', tarball], dest)
    const files = listing
        .split('\n')
        .filter((line) => line.startsWith('package/') && !line.endsWith('/'))
        .map((line) => line.slice('package/'.length))
    await run(['tar', '-xzf', tarball, 'package/package.json'], dest)
    const manifest = await Bun.file(
        join(dest, 'package', 'package.json')
    ).json()
    const isPlugin = dir.endsWith('oxlint-plugin-ui-kit')
    const problems = packProblems({
        manifest,
        files,
        shipsSource: isPlugin,
        required: isPlugin ? [] : await kitRequiredFiles(packageDir),
    })
    console.log(
        `${tarball}: ${files.length} files, ${problems.length === 0 ? 'ok' : `${problems.length} problem(s)`}`
    )
    return problems.map((p) => `${dir}: ${p}`)
}

if (import.meta.main) {
    const packages =
        process.argv.length > 2 ? process.argv.slice(2) : DEFAULT_PACKAGES
    const work = await mkdtemp(join(tmpdir(), 'ui-kit-check-pack-'))
    try {
        const problems: string[] = []
        for (const dir of packages)
            problems.push(...(await checkPackage(dir, work)))
        for (const problem of problems) console.error(problem)
        process.exitCode = problems.length === 0 ? 0 : 1
    } finally {
        await rm(work, { recursive: true, force: true })
    }
}
