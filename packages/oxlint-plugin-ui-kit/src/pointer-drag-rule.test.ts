import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'bun:test'

import {
    PLUGIN_ENTRY,
    runOxlint,
    type Diagnostic,
} from '../testing/oxlint-run.ts'

/**
 * `interactive-only-in-islands` lists the kit's `PointerDrag`: it keeps
 * pointer state itself, so it only works as island code. Linted from a
 * scratch app tree, with the rule on for every file.
 */
const SOURCE = `import { PointerDrag } from "@alecsibilia/ui-kit/ui";

export default function Weight() {
  return <PointerDrag label="Weight" valueLabel="Weight value" value={1} min={0} max={9} step={1} />;
}
`

const HANDLE_SOURCE = `import { ChartHandle } from "@alecsibilia/ui-kit/ui/chart";

export default function Radar() {
  return <ChartHandle id="a" label="Strength" x={1} y={2} value={1} min={0} max={9} step={1} />;
}
`

let tmp = ''
let diagnostics: Diagnostic[] = []

beforeAll(() => {
    tmp = mkdtempSync(join(tmpdir(), 'ui-kit-pointer-drag-'))
    for (const file of [
        'src/pages/weight.tsx',
        'src/islands/weight-island.tsx',
    ]) {
        const full = join(tmp, file)
        mkdirSync(dirname(full), { recursive: true })
        writeFileSync(full, SOURCE)
    }
    for (const file of [
        'src/pages/radar.tsx',
        'src/islands/radar-island.tsx',
    ]) {
        const full = join(tmp, file)
        mkdirSync(dirname(full), { recursive: true })
        writeFileSync(full, HANDLE_SOURCE)
    }
    const config = join(tmp, 'oxlintrc.json')
    writeFileSync(
        config,
        JSON.stringify({
            plugins: [],
            categories: { correctness: 'off' },
            jsPlugins: [{ name: 'ui-kit', specifier: PLUGIN_ENTRY }],
            rules: { 'ui-kit/interactive-only-in-islands': 'error' },
        })
    )
    diagnostics = runOxlint({ config, cwd: tmp }).diagnostics
})

afterAll(() => {
    if (tmp) rmSync(tmp, { recursive: true, force: true })
})

describe('interactive-only-in-islands lists PointerDrag', () => {
    it('reports PointerDrag in a static page and allows it in island code', () => {
        const hits = diagnostics.filter((d) =>
            d.filename.endsWith('pages/weight.tsx')
        )
        expect(hits.map((d) => d.code)).toEqual([
            'ui-kit(interactive-only-in-islands)',
        ])
        expect(hits[0]?.message).toContain('PointerDrag')
        expect(
            diagnostics.filter((d) => d.filename.includes('islands/'))
        ).toEqual([])
    })
})

describe('interactive-only-in-islands lists ChartHandle', () => {
    it('reports ChartHandle in a static page and allows it in island code', () => {
        const hits = diagnostics.filter((d) =>
            d.filename.endsWith('pages/radar.tsx')
        )
        expect(hits.map((d) => d.code)).toEqual([
            'ui-kit(interactive-only-in-islands)',
        ])
        expect(hits[0]?.message).toContain('ChartHandle')
        expect(
            diagnostics.filter((d) => d.filename.endsWith('radar-island.tsx'))
        ).toEqual([])
    })
})
