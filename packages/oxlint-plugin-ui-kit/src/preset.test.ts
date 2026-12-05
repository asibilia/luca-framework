import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import {
    FIXTURES_DIR,
    PACKAGE_DIR,
    caseOf,
    codeFilesUnder,
    expectedLines,
    runOxlint,
} from '../testing/oxlint-run.ts'
import plugin from './index.js'

/**
 * The package's structure: every rule is documented, has `valid*` and
 * `invalid*` fixtures and is listed in `all.json`; `recommended.json`
 * turns on exactly the real rules; and an app that extends the preset from
 * `node_modules` gets its plugin and its folder-scoped overrides.
 */
const ruleNames = Object.keys(plugin.rules).sort()
const prefixed = ruleNames.map((r) => `ui-kit/${r}`)

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null

const readJson = (name: string): Record<string, unknown> => {
    const parsed: unknown = JSON.parse(
        readFileSync(join(PACKAGE_DIR, name), 'utf8')
    )
    if (!isRecord(parsed)) throw new Error(`${name} is not an object`)
    return parsed
}

const ruleKeys = (rules: unknown): string[] =>
    isRecord(rules) ? Object.keys(rules) : []

const descriptionOf = (rule: unknown): string => {
    if (!isRecord(rule) || !isRecord(rule.meta) || !isRecord(rule.meta.docs)) {
        return ''
    }
    const text = rule.meta.docs.description
    return typeof text === 'string' ? text : ''
}

describe('package structure', () => {
    it('every rule is documented and has valid and invalid fixtures', () => {
        const problems = Object.entries(plugin.rules).flatMap(
            ([name, rule]) => {
                const files = codeFilesUnder(join(FIXTURES_DIR, name))
                const invalidMarkers = files
                    .filter((f) => caseOf(f) === 'invalid')
                    .map((f) =>
                        readFileSync(join(FIXTURES_DIR, name, f), 'utf8')
                    )
                    .reduce((n, source) => n + expectedLines(source).size, 0)
                return [
                    descriptionOf(rule).length > 20 ? [] : [`${name}: no docs`],
                    files.some((f) => caseOf(f) === 'valid')
                        ? []
                        : [`${name}: no valid fixture`],
                    invalidMarkers > 0 ? [] : [`${name}: no invalid fixture`],
                ].flat()
            }
        )
        expect(problems).toEqual([])
    })

    it('all.json turns on every rule', () => {
        expect(ruleKeys(readJson('all.json').rules).sort()).toEqual(prefixed)
    })

    it('recommended.json turns on each real rule once, through the plugin', () => {
        const preset = readJson('recommended.json')
        const overrides: unknown[] = Array.isArray(preset.overrides)
            ? preset.overrides
            : []
        const listed = overrides
            .flatMap((o) => (isRecord(o) ? ruleKeys(o.rules) : []))
            .sort()
        expect(listed).toEqual(prefixed)
        expect(preset.jsPlugins).toEqual([
            { name: 'ui-kit', specifier: '@alecsibilia/oxlint-plugin-ui-kit' },
        ])
    })
})

describe('extending recommended.json from node_modules', () => {
    it('keeps the plugin, its scoped overrides and the feature setting', () => {
        const app = mkdtempSync(join(tmpdir(), 'ui-kit-preset-'))
        try {
            const link = join(
                app,
                'node_modules',
                '@alecsibilia',
                'oxlint-plugin-ui-kit'
            )
            mkdirSync(dirname(link), { recursive: true })
            symlinkSync(PACKAGE_DIR, link)
            const write = (rel: string, text: string) => {
                mkdirSync(dirname(join(app, rel)), { recursive: true })
                writeFileSync(join(app, rel), text)
            }
            write(
                '.oxlintrc.json',
                JSON.stringify({
                    extends: [
                        './node_modules/@alecsibilia/oxlint-plugin-ui-kit/recommended.json',
                    ],
                    settings: { 'ui-kit': { features: ['planner'] } },
                })
            )
            write(
                'src/models/planner.model.ts',
                'export type M = { open: boolean }\n'
            )
            write('src/models/stray.model.ts', 'export const x = 1\n')
            write(
                'src/views/planner-workspace.tsx',
                'export const v = (p: { n: number }) => p.n > 1\n'
            )
            write('src/shared/planner.ts', 'export const x = 1\n')
            const { diagnostics } = runOxlint({
                config: join(app, '.oxlintrc.json'),
                cwd: app,
            })
            const found = diagnostics
                .filter((d) => d.code.startsWith('ui-kit('))
                .map((d) => `${d.code} ${d.filename}`)
                .sort()
            expect(found).toEqual([
                'ui-kit(feature-name) src/models/stray.model.ts',
                'ui-kit(layer-placement) src/shared/planner.ts',
                'ui-kit(no-boolean-in-model) src/models/planner.model.ts',
                'ui-kit(no-logic-in-jsx) src/views/planner-workspace.tsx',
            ])
        } finally {
            rmSync(app, { recursive: true, force: true })
        }
    })
})
