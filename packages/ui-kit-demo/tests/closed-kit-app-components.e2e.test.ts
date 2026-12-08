import {
    existsSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * App components beside the closed kit: the `/ui/html` JSX source takes
 * plain HTML and SVG tags but no `style`, and the demo's type proof files
 * (`src/<folder>/*.check.tsx`) show where plain tags stay type errors.
 *
 * The proof files this test checks:
 * - `src/pages/shell-closed-kit-page.check.tsx`
 * - `src/islands/shell-closed-kit-island.check.tsx`
 * - `src/views/shell-closed-kit.check.tsx`
 * - `src/components/shell-badge.component.check.tsx`
 */
const APP_DIR = join(import.meta.dir, '..')

type TscRun = {
    readonly exitCode: number
    readonly output: string
}

/** Runs tsc on `files` (paths relative to the demo) with the demo's tsconfig. */
function tscOn({ name, files }: { name: string; files: string[] }): TscRun {
    const tsconfig = join(APP_DIR, `tsconfig.__${name}.json`)
    const include = [...files, 'src/env.d.ts']
    try {
        writeFileSync(
            tsconfig,
            JSON.stringify({ extends: './tsconfig.json', include })
        )
        const proc = Bun.spawnSync(
            ['bunx', '--bun', 'tsc', '-p', tsconfig, '--noEmit'],
            { cwd: APP_DIR, stdout: 'pipe', stderr: 'pipe' }
        )
        const output = `${proc.stdout.toString()}${proc.stderr.toString()}`
        return { exitCode: proc.exitCode, output }
    } finally {
        rmSync(tsconfig, { force: true })
    }
}

/** Type-checks `source` as a `.tsx` file in the demo's `tests/`. */
function typeCheckSource({
    name,
    source,
}: {
    name: string
    source: string
}): TscRun {
    const file = join(import.meta.dir, `__${name}.tsx`)
    try {
        writeFileSync(file, source)
        return tscOn({ name, files: [relative(APP_DIR, file)] })
    } finally {
        rmSync(file, { force: true })
    }
}

function checkFilesIn(dir: string): string[] {
    if (!existsSync(dir)) return []
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = join(dir, entry.name)
        if (entry.isDirectory()) return checkFilesIn(full)
        return entry.name.endsWith('.check.tsx') ? [full] : []
    })
}

/**
 * Type-checks the demo's type proof files in `src/<folder>/` with their
 * `@ts-expect-error` directives turned off, so the errors they expect show
 * in the output. Copies sit beside the originals (relative imports still
 * resolve) and are removed after.
 */
function runProofsWithoutDirectives(
    folder: string
): TscRun & { readonly proofs: number } {
    const proofs = checkFilesIn(join(APP_DIR, 'src', folder))
    if (proofs.length === 0) return { proofs: 0, exitCode: 0, output: '' }
    const copies = proofs.map((file) =>
        join(dirname(file), `__proof-${basename(file)}`)
    )
    try {
        proofs.forEach((file, index) => {
            const text = readFileSync(file, 'utf8')
            const off = text.replaceAll('@ts-expect-error', 'directive off')
            writeFileSync(copies[index] ?? '', off)
        })
        const files = copies.map((copy) => relative(APP_DIR, copy))
        const run = tscOn({ name: `proofs_${folder}`, files })
        return { ...run, proofs: proofs.length }
    } finally {
        for (const copy of copies) rmSync(copy, { force: true })
    }
}

describe('app components on the /ui/html JSX source', () => {
    it('accepts plain HTML and SVG tags in an app component on the /ui/html JSX source', () => {
        const res = typeCheckSource({
            name: 'html_jsx_ok_probe',
            source: [
                `/** @jsxImportSource @alecsibilia/ui-kit/ui/html */`,
                `export function GearSlot(props: { readonly label: string }) {`,
                `  return (`,
                `    <figure class="gear-slot">`,
                `      <svg viewBox="0 0 10 10" role="img" aria-label={props.label}>`,
                `        <path d="M0 0L10 10" />`,
                `      </svg>`,
                `      <input type="file" accept=".txt" />`,
                `      <figcaption>{props.label}</figcaption>`,
                `    </figure>`,
                `  );`,
                `}`,
            ].join('\n'),
        })
        expect(res.output).toBe('')
        expect(res.exitCode).toBe(0)
    })

    it('rejects a style attribute on the /ui/html JSX source via TypeScript', () => {
        const res = typeCheckSource({
            name: 'html_jsx_style_probe',
            source: [
                `/** @jsxImportSource @alecsibilia/ui-kit/ui/html */`,
                `export function StyledSlot() {`,
                `  return <div style="color: red">slot</div>;`,
                `}`,
            ].join('\n'),
        })
        expect(res.exitCode).not.toBe(0)
        expect(res.output).toContain("Property 'style' does not exist")
    })
})

describe('type proof files', () => {
    it('show a plain tag is a type error in a page, an island and a view', () => {
        for (const folder of ['pages', 'islands', 'views']) {
            const res = runProofsWithoutDirectives(folder)
            expect(res.proofs).toBeGreaterThan(0)
            expect(res.exitCode).not.toBe(0)
            expect(res.output).toMatch(
                /Property '[\w-]+' does not exist on type 'JSX\.IntrinsicElements'/
            )
        }
    })

    it('show a style attribute is a type error in an app component', () => {
        const res = runProofsWithoutDirectives('components')
        expect(res.proofs).toBeGreaterThan(0)
        expect(res.exitCode).not.toBe(0)
        expect(res.output).toContain("Property 'style' does not exist")
    })
})
