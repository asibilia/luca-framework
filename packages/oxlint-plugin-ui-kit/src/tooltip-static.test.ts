import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import { PLUGIN_ENTRY, runOxlint } from '../testing/oxlint-run.ts'

/**
 * `<Tooltip>` keeps its open state in the browser (hover, focus, Escape), so
 * `interactive-only-in-islands` reports it in a static file and lets island
 * code use it. The app is written to a temp folder.
 */
describe('interactive-only-in-islands: Tooltip', () => {
    it('reports <Tooltip> in a static page and not in an island', () => {
        const dir = mkdtempSync(join(tmpdir(), 'ui-kit-oxlint-tooltip-'))
        try {
            const src = join(dir, 'src')
            mkdirSync(join(src, 'pages'), { recursive: true })
            mkdirSync(join(src, 'islands'), { recursive: true })
            const body = (name: string) =>
                `import { Tooltip } from "@alecsibilia/ui-kit/ui";\nexport default function ${name}() {\n  return <Tooltip label="Info" text="Help" />;\n}\n`
            writeFileSync(join(src, 'pages', 'home-page.tsx'), body('HomePage'))
            writeFileSync(
                join(src, 'islands', 'help-island.tsx'),
                body('HelpIsland')
            )
            const config = join(dir, 'oxlintrc.json')
            writeFileSync(
                config,
                JSON.stringify({
                    plugins: [],
                    categories: { correctness: 'off' },
                    jsPlugins: [{ name: 'ui-kit', specifier: PLUGIN_ENTRY }],
                    rules: { 'ui-kit/interactive-only-in-islands': 'error' },
                })
            )
            const { diagnostics } = runOxlint({ config, cwd: dir })
            const got = diagnostics.map((d) => [d.code, d.filename, d.line])
            expect(got).toEqual([
                [
                    'ui-kit(interactive-only-in-islands)',
                    join('src', 'pages', 'home-page.tsx'),
                    3,
                ],
            ])
        } finally {
            rmSync(dir, { recursive: true, force: true })
        }
    })
})
