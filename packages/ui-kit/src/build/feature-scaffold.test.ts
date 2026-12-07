import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it, test } from 'bun:test'

import { checkApp } from './check.ts'
import {
    applyFeaturePlan,
    describeFeaturePlan,
    planFeatureAdd,
    planFeatureRemove,
} from './feature-scaffold.ts'
import { featureNames, starterFiles } from './feature-templates.ts'
import { featureFiles } from './feature.ts'

/** A small layer-first app in a temp folder: tables, a lint config, one feature. */
const APP: Record<string, string> = {
    '.oxlintrc.json': `{
    "settings": {
        "ui-kit": {
            "features": [
                "plan",
                "plan-detail",
                "shell"
            ]
        }
    }
}
`,
    'src/islands.ts': `import { defineIslands } from '@alecsibilia/ui-kit/logic'

export const islands = defineIslands({
    nav: {
        wake: 'load',
        load: () => import('./islands/shell-nav-island.tsx'),
    },
})
`,
    'src/routes.ts': `import { lazyPage } from '@alecsibilia/ui-kit/logic'

export const routes = {
    PlanDetail: {
        path: '/plans/:id',
        render: 'ssr',
        page: lazyPage(() => import('./pages/plan-detail-page.tsx')),
    },
    NotFound: {
        path: null,
        render: 'ssr',
        page: lazyPage(() => import('./pages/shell-not-found-page.tsx')),
    },
} as const
`,
    'src/islands/shell-nav-island.tsx': 'export default function Nav() {}\n',
    'src/pages/plan-detail-page.tsx': 'export default function P() {}\n',
    'src/pages/shell-not-found-page.tsx': 'export default function N() {}\n',
    'src/models/plan.model.ts': 'export const plan = 1\n',
    'src/models/plan-detail.model.ts': 'export const detail = 1\n',
}

/** The view test and view probe that `--add` scaffolds beside the view. */
const isViewTestFile = (f: string) =>
    /-panel\.(test\.ts|view\.probe\.tsx)$/.test(f)

let appDir = ''
const write = (files: Record<string, string>) => {
    for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(appDir, path)), { recursive: true })
        writeFileSync(join(appDir, path), content)
    }
}
const text = (path: string) => readFileSync(join(appDir, path), 'utf8')
/** Every file of the app (but `node_modules`), path to text. */
const snapshot = () =>
    Object.fromEntries(
        readdirSync(appDir, { recursive: true, encoding: 'utf8' })
            .filter((f) => !f.startsWith('node_modules'))
            .filter((f) => existsSync(join(appDir, f)) && !readdirSafe(f))
            .map((f) => [f, text(f)])
    )
const readdirSafe = (f: string) => {
    try {
        readdirSync(join(appDir, f))
        return true
    } catch {
        return false
    }
}

beforeEach(() => {
    appDir = mkdtempSync(join(tmpdir(), 'ui-kit-feature-'))
    write(APP)
})
afterEach(() => rmSync(appDir, { recursive: true, force: true }))

describe('ui-kit feature --add', () => {
    it('writes the starter files per layer and wires the island, the route and the feature list', () => {
        const plan = planFeatureAdd({ appDir, name: 'reading-list' })
        expect(plan.problems).toEqual([])
        expect(plan.manual).toEqual([])
        applyFeaturePlan({ appDir, plan })
        expect(
            featureFiles({ appDir, name: 'reading-list' }).filter(
                (f) => !isViewTestFile(f)
            )
        ).toEqual([
            'src/islands/reading-list-island.tsx',
            'src/models/reading-list.model.test.ts',
            'src/models/reading-list.model.ts',
            'src/pages/reading-list-page.tsx',
            'src/views/reading-list-panel.tsx',
        ])
        expect(text('src/models/reading-list.model.ts')).toContain(
            'export function updateReadingList('
        )
        expect(text('src/islands/reading-list-island.tsx')).toContain(
            '<ReadingListPanel state={state()} send={send} />'
        )
        expect(text('src/pages/reading-list-page.tsx')).toContain(
            '<Island of={islands.readingList} props={{}} />'
        )
        expect(text('src/islands.ts')).toContain(
            "    readingList: {\n        wake: 'load',\n        load: () => import('./islands/reading-list-island.tsx'),\n    },\n})"
        )
        const routes = text('src/routes.ts')
        expect(routes.indexOf('ReadingList: {')).toBeLessThan(
            routes.indexOf('NotFound: {')
        )
        expect(routes).toContain("path: '/reading-list',")
        expect(text('.oxlintrc.json')).toContain(
            '"plan-detail",\n                "reading-list",\n                "shell"'
        )
        expect(describeFeaturePlan({ plan, applied: true })).toContain(
            'Created:\n  src/models/reading-list.model.ts'
        )
    })

    it('runs the starter model test it writes', () => {
        applyFeaturePlan({
            appDir,
            plan: planFeatureAdd({ appDir, name: 'notes' }),
        })
        // The kit's subpaths resolve from this package, so link the app to it.
        mkdirSync(join(appDir, 'node_modules/@alecsibilia'), {
            recursive: true,
        })
        symlinkSync(
            join(import.meta.dir, '../..'),
            join(appDir, 'node_modules/@alecsibilia/ui-kit')
        )
        const run = Bun.spawnSync(
            [process.execPath, 'test', 'src/models/notes.model.test.ts'],
            { cwd: appDir, stdout: 'pipe', stderr: 'pipe' }
        )
        expect(run.stderr.toString()).toContain('1 pass')
        expect(run.exitCode).toBe(0)
    })

    it('refuses a bad name, a file in the way and a key already in a table, writing nothing', () => {
        for (const name of [
            'ReadingList',
            'reading_list',
            '1-up',
            'a--b',
            '',
        ]) {
            expect(planFeatureAdd({ appDir, name }).problems).toHaveLength(1)
        }
        write({ 'src/views/notes-panel.tsx': 'keep me\n' })
        const blocked = planFeatureAdd({ appDir, name: 'notes' })
        expect(blocked.problems).toEqual([
            'src/views/notes-panel.tsx already exists; nothing was written.',
        ])
        expect(() => applyFeaturePlan({ appDir, plan: blocked })).toThrow(
            'refusing to apply'
        )
        expect(text('src/views/notes-panel.tsx')).toBe('keep me\n')
        expect(featureFiles({ appDir, name: 'notes' })).toEqual([
            'src/views/notes-panel.tsx',
        ])
        expect(planFeatureAdd({ appDir, name: 'nav' }).problems).toEqual([
            'src/islands.ts already has `nav`; pick another feature name.',
        ])
    })

    it('prints the registry changes it cannot make safely', () => {
        write({
            'src/islands.ts': 'export const islands = makeTable()\n',
            '.oxlintrc.json': '{}\n',
        })
        rmSync(join(appDir, 'src/routes.ts'))
        const plan = planFeatureAdd({ appDir, name: 'notes' })
        expect(plan.problems).toEqual([])
        expect(plan.edit).toEqual([])
        expect(plan.manual).toHaveLength(3)
        expect(plan.manual[0]).toContain(
            "load: () => import('./islands/notes-island.tsx'),"
        )
        expect(plan.manual[1]).toStartWith('src/routes.ts is missing')
        expect(plan.manual[2]).toContain('settings["ui-kit"].features')
    })
})

describe('ui-kit feature --add view tests', () => {
    test('scaffolds a renderHtml test and a view probe with its runViewProbe test beside the model test', () => {
        const files = starterFiles(featureNames('notes'))
        const paths = files.map((f) => f.path)
        expect(paths).toContain('src/models/notes.model.test.ts')
        const probe = files.find((f) => /\.view\.probe\.tsx$/.test(f.path))
        expect(probe?.content).toContain('renderView')
        const html = files.find(
            (f) => f.path !== probe?.path && f.content.includes('renderHtml')
        )
        expect(html?.path).toMatch(/\.test\.ts$/)
        const probeTest = files.find((f) => f.content.includes('runViewProbe'))
        expect(probeTest?.path).toMatch(/\.test\.ts$/)
    })

    test('runs the scaffolded view test and view probe on the real kit parts', () => {
        applyFeaturePlan({
            appDir,
            plan: planFeatureAdd({ appDir, name: 'notes' }),
        })
        mkdirSync(join(appDir, 'node_modules/@alecsibilia'), {
            recursive: true,
        })
        symlinkSync(
            join(import.meta.dir, '../..'),
            join(appDir, 'node_modules/@alecsibilia/ui-kit')
        )
        // What an app must configure so a .tsx view loads under plain bun test.
        writeFileSync(
            join(appDir, 'bunfig.toml'),
            '[test]\npreload = ["@alecsibilia/ui-kit/test/solid-preload"]\n'
        )
        const run = Bun.spawnSync(
            [process.execPath, 'test', 'src/views/notes-panel.test.ts'],
            { cwd: appDir, stdout: 'pipe', stderr: 'pipe' }
        )
        const out = run.stderr.toString()
        expect(out).toContain('2 pass')
        expect(out).toContain('0 fail')
        expect(run.exitCode).toBe(0)
    }, 60_000)
})

describe('ui-kit feature --remove', () => {
    it("plans the feature's files, its table entries and its name, and leaves a longer registered feature alone", () => {
        const plan = planFeatureRemove({ appDir, name: 'plan' })
        expect(plan.remove).toEqual(['src/models/plan.model.ts'])
        expect(plan.edit.map((e) => e.summary)).toEqual([
            'remove "plan" from settings["ui-kit"].features',
        ])
        expect(describeFeaturePlan({ plan, applied: false })).toStartWith(
            'Would delete:\n  src/models/plan.model.ts'
        )
    })

    it('is a no-op plan until applied, then puts the app back as it was before --add', () => {
        const before = snapshot()
        applyFeaturePlan({
            appDir,
            plan: planFeatureAdd({ appDir, name: 'notes' }),
        })
        const plan = planFeatureRemove({ appDir, name: 'notes' })
        expect(plan.edit.map((e) => e.summary)).toEqual([
            'remove island `notes`',
            'remove route `Notes`',
            'remove "notes" from settings["ui-kit"].features',
        ])
        expect(plan.importers).toEqual([])
        expect(
            featureFiles({ appDir, name: 'notes' }).filter(
                (f) => !isViewTestFile(f)
            )
        ).toHaveLength(5)
        applyFeaturePlan({ appDir, plan })
        expect(featureFiles({ appDir, name: 'notes' })).toEqual([])
        expect(snapshot()).toEqual(before)
    })

    it('reports other files that still import the removed files, and drops an emptied feature subfolder', () => {
        write({
            'src/views/plan/plan-summary.tsx': 'export const S = 1\n',
            'src/pages/shell-home-page.tsx': `import { plan } from '../models/plan.model.ts'
import type { S } from '../views/plan/plan-summary.tsx'
export const lazy = () => import('../models/plan.model')
`,
            'worker/index.ts': "import '../src/models/plan.model.ts'\n",
        })
        const plan = planFeatureRemove({ appDir, name: 'plan' })
        expect(plan.remove).toEqual([
            'src/models/plan.model.ts',
            'src/views/plan/plan-summary.tsx',
        ])
        expect(plan.importers).toEqual([
            {
                file: 'src/pages/shell-home-page.tsx',
                specifier: '../models/plan.model.ts',
            },
            {
                file: 'src/pages/shell-home-page.tsx',
                specifier: '../views/plan/plan-summary.tsx',
            },
            {
                file: 'src/pages/shell-home-page.tsx',
                specifier: '../models/plan.model',
            },
            {
                file: 'worker/index.ts',
                specifier: '../src/models/plan.model.ts',
            },
        ])
        expect(describeFeaturePlan({ plan, applied: false })).toContain(
            "Still imported by (fix these by hand):\n  src/pages/shell-home-page.tsx imports '../models/plan.model.ts'"
        )
        applyFeaturePlan({ appDir, plan })
        expect(
            featureFiles({ appDir, name: 'plan', features: ['plan-detail'] })
        ).toEqual([])
        expect(() => text('src/views/plan/plan-summary.tsx')).toThrow()
        expect(existsSync(join(appDir, 'src/views/plan'))).toBe(false)
        expect(existsSync(join(appDir, 'src/views'))).toBe(true)
        expect(text('src/models/plan-detail.model.ts')).toBe(
            'export const detail = 1\n'
        )
    })

    it("treats components/ as a layer: `ui-kit check` follows it as browser code, and --remove deletes a feature's app components and reports their importers", () => {
        write({
            'src/components/plan-slot.component.tsx':
                'export const PlanSlot = () => null\n',
            'src/components/shell-badge.component.tsx':
                "import { Effect } from 'effect'\nexport const ShellBadge = () => Effect.void\n",
            'src/views/shell-panel.tsx':
                "import { PlanSlot } from '../components/plan-slot.component.tsx'\nexport const ShellPanel = () => PlanSlot\n",
        })
        expect(checkApp(appDir)).toContain(
            'browser code reaches server-only effect: src/components/shell-badge.component.tsx -> effect'
        )
        const plan = planFeatureRemove({ appDir, name: 'plan' })
        expect(plan.remove).toEqual([
            'src/components/plan-slot.component.tsx',
            'src/models/plan.model.ts',
        ])
        expect(plan.importers).toEqual([
            {
                file: 'src/views/shell-panel.tsx',
                specifier: '../components/plan-slot.component.tsx',
            },
        ])
    })

    it('refuses a name with nothing to remove', () => {
        expect(planFeatureRemove({ appDir, name: 'ghost' }).problems).toEqual([
            'No files or registry entries for feature "ghost".',
        ])
    })
})
