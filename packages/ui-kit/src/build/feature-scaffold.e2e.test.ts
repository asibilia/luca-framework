import {
    mkdirSync,
    mkdtempSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'

import { applyFeaturePlan, planFeatureAdd } from './feature-scaffold.ts'

/**
 * Builds a practice app, scaffolds a feature into it with `ui-kit feature
 * --add`, links the kit into its `node_modules`, and runs the scaffolded
 * view test (a `renderHtml` check, and a `runViewProbe` run of the view
 * probe on Solid's browser build) with `bun test` in the app.
 */
const APP: Record<string, string> = {
    'src/islands.ts': `import { defineIslands } from '@alecsibilia/ui-kit/logic'

export const islands = defineIslands({})
`,
    'src/routes.ts': `export const routes = {} as const
`,
    // What an app must configure so a .tsx view loads under plain bun test.
    'bunfig.toml':
        '[test]\npreload = ["@alecsibilia/ui-kit/test/solid-preload"]\n',
}

let appDir = ''
let run: { exitCode: number; out: string } = { exitCode: -1, out: '' }

beforeAll(() => {
    appDir = mkdtempSync(join(tmpdir(), 'ui-kit-feature-e2e-'))
    for (const [path, content] of Object.entries(APP)) {
        mkdirSync(dirname(join(appDir, path)), { recursive: true })
        writeFileSync(join(appDir, path), content)
    }
    applyFeaturePlan({
        appDir,
        plan: planFeatureAdd({ appDir, name: 'notes' }),
    })
    mkdirSync(join(appDir, 'node_modules/@alecsibilia'), { recursive: true })
    symlinkSync(
        join(import.meta.dir, '../..'),
        join(appDir, 'node_modules/@alecsibilia/ui-kit')
    )
    const proc = Bun.spawnSync(
        [process.execPath, 'test', 'src/views/notes-panel.test.ts'],
        { cwd: appDir, stdout: 'pipe', stderr: 'pipe' }
    )
    run = { exitCode: proc.exitCode, out: proc.stderr.toString() }
}, 60_000)

afterAll(() => {
    if (appDir) rmSync(appDir, { recursive: true, force: true })
})

describe('ui-kit feature --add view tests', () => {
    test('runs the scaffolded view test and view probe on the real kit parts', () => {
        expect(run.out).toContain('2 pass')
        expect(run.out).toContain('0 fail')
        expect(run.exitCode).toBe(0)
    })
})
