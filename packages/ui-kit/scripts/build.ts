#!/usr/bin/env bun
/**
 * Builds the kit's `dist/`, and swaps its `exports` between source and
 * build for packing.
 *
 * In this repo every `exports` target points at `src/` (`bun test`, Vite and
 * `tsc` read the source directly). The published package ships `dist/`
 * instead: JS and `.d.ts` emitted by TypeScript 7 from `tsconfig.build.json`
 * (Solid JSX kept as `.jsx` for the app's Solid compiler; relative imports
 * rewritten to `.js` / `.jsx`), plus the CSS.
 *
 * Usage:
 * - `bun scripts/build.ts`: build `dist/`;
 * - `bun scripts/build.ts --pack` (`prepack`): build, then point `exports`
 *   at `dist/` (the source manifest is kept in `.package.src.json`);
 * - `bun scripts/build.ts --unpack` (`postpack`): restore the source manifest.
 */
import { copyFile, mkdir, readdir, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const PACKAGE_DIR = join(import.meta.dir, '..')
const MANIFEST = join(PACKAGE_DIR, 'package.json')
const SOURCE_MANIFEST = join(PACKAGE_DIR, '.package.src.json')

/** `./src/x/y.ts(x)` -> its built file (`./dist/x/y.js(x)`), or `.d.ts` for types. */
export function builtTarget({
    target,
    types,
}: {
    target: string
    types: boolean
}): string {
    if (!target.startsWith('./src/')) return target
    const rest = target.slice('./src/'.length)
    if (rest.endsWith('.css')) return `./dist/${rest}`
    const base = rest.replace(/\.tsx?$/, '')
    if (types) return `./dist/${base}.d.ts`
    return `./dist/${base}${rest.endsWith('.tsx') ? '.jsx' : '.js'}`
}

type ExportEntry = string | Readonly<Record<string, string>>

/** The packed `exports`: every source target swapped for its built file. */
export function packedExports(
    exports: Readonly<Record<string, ExportEntry>>
): Record<string, ExportEntry> {
    return Object.fromEntries(
        Object.entries(exports).map(([key, entry]) => [
            key,
            typeof entry === 'string'
                ? builtTarget({ target: entry, types: false })
                : Object.fromEntries(
                      Object.entries(entry).map(([condition, target]) => [
                          condition,
                          builtTarget({ target, types: condition === 'types' }),
                      ])
                  ),
        ])
    )
}

async function run(cmd: string[]): Promise<void> {
    const child = Bun.spawn(cmd, {
        cwd: PACKAGE_DIR,
        stdout: 'inherit',
        stderr: 'inherit',
    })
    if ((await child.exited) !== 0) throw new Error(`${cmd.join(' ')} failed`)
}

async function cssFiles(dir: string): Promise<string[]> {
    const out: string[] = []
    for (const entry of await readdir(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name)
        if (entry.isDirectory()) out.push(...(await cssFiles(full)))
        else if (entry.name.endsWith('.css')) out.push(full)
    }
    return out
}

async function build(): Promise<void> {
    await rm(join(PACKAGE_DIR, 'dist'), { recursive: true, force: true })
    await run([process.execPath, 'x', 'tsc', '-p', 'tsconfig.build.json'])
    const src = join(PACKAGE_DIR, 'src')
    for (const file of await cssFiles(src)) {
        const out = join(PACKAGE_DIR, 'dist', file.slice(src.length + 1))
        await mkdir(dirname(out), { recursive: true })
        await copyFile(file, out)
    }
    console.log('built dist/')
}

const mode = process.argv[2]
if (mode === '--unpack') {
    const source = Bun.file(SOURCE_MANIFEST)
    if (await source.exists()) {
        await Bun.write(MANIFEST, await source.text())
        await rm(SOURCE_MANIFEST)
    }
} else if (import.meta.main) {
    await build()
    if (mode === '--pack') {
        const text = await Bun.file(MANIFEST).text()
        await Bun.write(SOURCE_MANIFEST, text)
        const manifest = JSON.parse(text)
        manifest.exports = packedExports(manifest.exports)
        await Bun.write(MANIFEST, `${JSON.stringify(manifest, null, 4)}\n`)
    }
}
