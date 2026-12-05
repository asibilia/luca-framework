import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import { PLUGIN_ENTRY, runOxlint } from '../testing/oxlint-run.ts'

/**
 * `persist-in-client-section` needs a route table with no client section at
 * all, which the shared fixture tree can't hold next to the one that has
 * sections, so this app is written to a temp folder.
 */
describe('persist-in-client-section: a table without client sections', () => {
    it('warns on `definePageModel({ persist: true })` (every navigation is a full load)', () => {
        const dir = mkdtempSync(join(tmpdir(), 'ui-kit-oxlint-persist-'))
        try {
            const src = join(dir, 'src')
            mkdirSync(join(src, 'page-models'), { recursive: true })
            writeFileSync(
                join(src, 'routes.ts'),
                'export const routes = { Home: { path: "/", render: "ssr", page: () => import("./pages/home-page.tsx") }, NotFound: { path: null, render: "ssr", page: () => import("./pages/not-found-page.tsx") } } as const;\n'
            )
            writeFileSync(
                join(src, 'page-models', 'draft.page-model.ts'),
                'import { definePageModel } from "@alecsibilia/ui-kit/logic";\nexport const a = definePageModel({ name: "a", persist: true, init: 0, update: (m: number) => m });\nexport const b = definePageModel({ name: "b", init: 0, update: (m: number) => m });\n'
            )
            const config = join(dir, 'oxlintrc.json')
            writeFileSync(
                config,
                JSON.stringify({
                    plugins: [],
                    categories: { correctness: 'off' },
                    jsPlugins: [{ name: 'ui-kit', specifier: PLUGIN_ENTRY }],
                    rules: { 'ui-kit/persist-in-client-section': 'warn' },
                })
            )
            const { diagnostics } = runOxlint({ config, cwd: dir })
            expect(diagnostics.map((d) => [d.code, d.line])).toEqual([
                ['ui-kit(persist-in-client-section)', 2],
            ])
        } finally {
            rmSync(dir, { recursive: true, force: true })
        }
    })
})
