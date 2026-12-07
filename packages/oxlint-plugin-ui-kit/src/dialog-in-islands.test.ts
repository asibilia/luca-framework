import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import { PLUGIN_ENTRY, runOxlint } from '../testing/oxlint-run.ts'

/**
 * `<Dialog>` needs a static page and an island module side by side, so this
 * app is written to a temp folder. The static page gives `<Dialog>` no
 * handler, so only the rule's live-part check can report it.
 */
describe('interactive-only-in-islands: Dialog', () => {
    it('reports <Dialog> in a static page and allows it in an island module', () => {
        const dir = mkdtempSync(join(tmpdir(), 'ui-kit-oxlint-dialog-'))
        try {
            const src = join(dir, 'src')
            mkdirSync(join(src, 'pages'), { recursive: true })
            mkdirSync(join(src, 'islands'), { recursive: true })
            writeFileSync(
                join(src, 'pages', 'shop-page.tsx'),
                'import { Dialog } from "@alecsibilia/ui-kit/ui";\nexport default function ShopPage() {\n  return <Dialog open title="Help" />;\n}\n'
            )
            writeFileSync(
                join(src, 'islands', 'help-island.tsx'),
                'import { Dialog } from "@alecsibilia/ui-kit/ui";\nexport default function HelpIsland() {\n  return <Dialog open title="Help" />;\n}\n'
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
            expect(
                diagnostics.map((d) => [
                    d.filename.replaceAll('\\', '/'),
                    d.code,
                    d.line,
                ])
            ).toEqual([
                [
                    'src/pages/shop-page.tsx',
                    'ui-kit(interactive-only-in-islands)',
                    3,
                ],
            ])
        } finally {
            rmSync(dir, { recursive: true, force: true })
        }
    })
})
