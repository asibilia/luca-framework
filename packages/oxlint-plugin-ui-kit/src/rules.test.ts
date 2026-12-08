import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'bun:test'

import {
    FIXTURES_DIR,
    OXLINT_BIN,
    OXLINT_VERSION,
    PLUGIN_ENTRY,
    caseOf,
    codeFilesUnder,
    expectedLines,
    runOxlint,
    sortedEntries,
    type Diagnostic,
} from '../testing/oxlint-run.ts'
import plugin from './index.js'

/**
 * Runs the repo's oxlint over `fixtures/<rule-name>/**`, with only that
 * rule on for its folder. One oxlint process lints every fixture, so the
 * suite stays fast.
 *
 * - A fixture is `valid*` or `invalid*` by the first part of its path under
 *   the rule's folder (a file, or a folder holding a small app tree such as
 *   `invalid/src/models/...`).
 * - `valid` files must report nothing. In every other file, each line
 *   ending in `// expect` must report exactly one diagnostic (`// expect 2`
 *   for two; inside JSX children `{/* expect *\/}`), and no other line may
 *   report.
 *
 * Fixtures only this suite loads, by the glob above, include the view
 * probes in `fixtures/layer-placement/`:
 * - `invalid/src/models/planner.view.probe.tsx`
 * - `invalid/src/views/planner-island.view.probe.tsx`
 * - `valid/src/views/planner-workspace.view.probe.tsx`
 * - `valid/src/views/planner/planner-blocked-panel.view.probe.tsx`
 */
const ruleNames = Object.keys(plugin.rules).sort()

/** Rule options for the fixtures. */
const FIXTURE_OPTIONS: Record<string, unknown> = {
    'client-only-dynamic-import': { lazyModules: ['\\.chunk\\.ts$'] },
    'no-raw-cookies': { allow: ['valid-auth\\.server\\.ts$'] },
    'interactive-only-in-islands': {
        islandTable: 'interactive-only-in-islands/islands.ts',
    },
    'feature-name': { features: ['planner', 'planner-trace', 'shell'] },
}

let tmp = ''
let diagnostics: Diagnostic[] = []
let stderr = ''

beforeAll(() => {
    tmp = mkdtempSync(join(tmpdir(), 'ui-kit-oxlint-fixtures-'))
    const config = {
        plugins: [],
        categories: { correctness: 'off' },
        jsPlugins: [{ name: 'ui-kit', specifier: PLUGIN_ENTRY }],
        overrides: ruleNames.map((rule) => ({
            files: [`**/fixtures/${rule}/**`],
            rules: {
                [`ui-kit/${rule}`]:
                    rule in FIXTURE_OPTIONS
                        ? ['error', FIXTURE_OPTIONS[rule]]
                        : 'error',
            },
        })),
    }
    const configPath = join(tmp, 'oxlintrc.json')
    writeFileSync(configPath, JSON.stringify(config))
    const run = runOxlint({ config: configPath, cwd: FIXTURES_DIR })
    diagnostics = run.diagnostics
    stderr = run.stderr
})

afterAll(() => {
    if (tmp) rmSync(tmp, { recursive: true, force: true })
})

const fixtureFiles = (rule: string): string[] =>
    codeFilesUnder(join(FIXTURES_DIR, rule))

const fixturePath = (d: Diagnostic): string =>
    relative(FIXTURES_DIR, join(FIXTURES_DIR, d.filename))

// Worker fixtures this suite loads by glob, such as
// `fixtures/layer-placement/valid/src/browser-tasks/planner-sim.worker.ts`.
describe('@alecsibilia/oxlint-plugin-ui-kit rules (real oxlint over fixtures)', () => {
    it(`runs the pinned oxlint ${OXLINT_VERSION}`, () => {
        const version = Bun.spawnSync([
            OXLINT_BIN,
            '--version',
        ]).stdout.toString()
        expect(version).toContain(OXLINT_VERSION)
    })

    it('oxlint loads the plugin without errors', () => {
        expect(stderr).not.toContain('Failed')
        expect(
            diagnostics.filter((d) => !d.code.startsWith('ui-kit('))
        ).toEqual([])
    })

    for (const rule of ruleNames) {
        describe(rule, () => {
            for (const file of fixtureFiles(rule)) {
                it(`${file} reports exactly the marked lines`, () => {
                    const rel = join(rule, file)
                    const source = readFileSync(join(FIXTURES_DIR, rel), 'utf8')
                    const expected = expectedLines(source)
                    const kind = caseOf(file)
                    if (kind === 'valid') expect(expected.size).toBe(0)
                    if (
                        kind === 'invalid' &&
                        /^invalid[^/]*\.tsx?$/.test(file)
                    ) {
                        expect(expected.size).toBeGreaterThan(0)
                    }

                    const actual = new Map<number, number>()
                    for (const d of diagnostics) {
                        if (fixturePath(d) !== rel) continue
                        expect(d.code).toBe(`ui-kit(${rule})`)
                        actual.set(d.line, (actual.get(d.line) ?? 0) + 1)
                    }
                    expect(sortedEntries(actual)).toEqual(
                        sortedEntries(expected)
                    )
                })
            }
        })
    }

    it('every diagnostic lands in a fixture of its own rule', () => {
        const strays = diagnostics.filter((d) => {
            const rule = fixturePath(d).split('/')[0] ?? ''
            return d.code !== `ui-kit(${rule})`
        })
        expect(strays).toEqual([])
    })
})

// The layer-imports theme fixture this suite loads by glob:
// `fixtures/layer-imports/invalid/src/views/theme-card.tsx`.
// The component stylesheet fixture, the same way:
// `fixtures/layer-imports/invalid/src/views/card-sheet.tsx`.
