import {
    mkdirSync,
    mkdtempSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'bun:test'

import {
    PACKAGE_DIR,
    runOxlint,
    type Diagnostic,
} from '../testing/oxlint-run.ts'

/**
 * Browser tasks under the preset: a small app that extends
 * `recommended.json` from `node_modules`, with a task table
 * (`src/browser-tasks.ts`), task files (`src/browser-tasks/*.task.lazy.ts`)
 * and the layers around them. One oxlint run; each test reads the
 * diagnostics of one rule. A line ending in `// <rule>` is a line that rule
 * must report.
 */
const FILES: Record<string, string> = {
    'src/browser-tasks.ts': [
        "import { defineBrowserTasks } from '@alecsibilia/ui-kit/logic'",
        '',
        'export const browserTasks = defineBrowserTasks({',
        '    sim: {',
        "        load: () => import('./browser-tasks/sim.task.lazy.ts'),",
        '        workers: { sim: { wasm: true } },',
        '    },',
        "    net: { load: () => import('./browser-tasks/net.task.lazy.ts') },",
        '    imports: {',
        "        load: () => import('./browser-tasks/imports.task.lazy.ts'),",
        "        once: 'document',",
        '    },',
        "    stray: { load: () => import('./lib/planner-math.ts') }, // table-targets",
        '})',
        '',
    ].join('\n'),
    'src/browser-tasks/sim.task.lazy.ts': [
        "import { Effect } from 'effect'",
        "import { ok } from '@alecsibilia/ui-kit/logic'",
        "import { defineBrowserTask } from '@alecsibilia/ui-kit/tasks'",
        "import { clamp } from '../lib/planner-math.ts'",
        "import type { Plan } from '../schemas/planner.schema.ts'",
        '',
        'export default defineBrowserTask({',
        '    run: async ({ input }: { readonly input: Plan }) =>',
        '        ok(clamp(await Effect.runPromise(Effect.succeed(input.n)))),',
        '})',
        '',
    ].join('\n'),
    'src/browser-tasks/imports.task.lazy.ts': [
        "import { Button } from '@alecsibilia/ui-kit/ui' // layer-imports",
        "import { createModel } from '@alecsibilia/ui-kit/view' // layer-imports",
        "import { planner } from '../models/planner.model.ts' // layer-imports",
        "import { plannerQueries } from '../queries/planner.queries.ts' // layer-imports",
        "import { PlanView } from '../views/planner.tsx' // layer-imports",
        '',
        'export const label = [Button, createModel, planner, plannerQueries, PlanView].length',
        '',
    ].join('\n'),
    'src/browser-tasks/net.task.lazy.ts': [
        "export const a = () => fetch('/_server/planner/save') // browser-task-no-server",
        "export const b = () => fetch('/api/plans') // browser-task-no-server",
        "export const c = () => navigator.sendBeacon('/log', 'x') // browser-task-no-server",
        "export const d = () => new XMLHttpRequest().open('GET', '/_server/plan') // browser-task-no-server",
        "export const e = () => fetch('https://www.wowhead.com/tooltips.js')",
        "const cdn = 'https://cdn.example.com'",
        'export const f = () => fetch(`${cdn}/sim.wasm`)',
        'export const g = (id: string) => fetch(`/_server/plan/${id}`) // browser-task-no-server',
        '',
    ].join('\n'),
    'src/browser-tasks/orphan.task.lazy.ts': 'export default 1\n',
    'src/browser-tasks/wrong-name.ts': 'export const x = 1\n',
    'src/lib/planner-math.ts': [
        'export const clamp = (n: number) => Math.max(0, n)',
        "export const load = () => fetch('/api/plans')",
        '',
    ].join('\n'),
    'src/schemas/planner.schema.ts':
        'export type Plan = { readonly n: number }\n',
    'src/models/planner.model.ts': [
        "import { Effect } from 'effect' // no-effect-value-import",
        "import { browserTasks } from '../browser-tasks.ts'",
        "import sim from '../browser-tasks/sim.task.lazy.ts' // layer-imports",
        '',
        'export const planner = [Effect, browserTasks, sim].length',
        '',
    ].join('\n'),
    'src/commands/planner.commands.ts': [
        "import { browserTasks } from '../browser-tasks.ts'",
        '',
        'export const plannerCommands = browserTasks',
        '',
    ].join('\n'),
    'src/page-models/planner.page-model.ts': [
        "import { browserTasks } from '../browser-tasks.ts'",
        '',
        'export const plannerPage = browserTasks',
        '',
    ].join('\n'),
    'src/queries/planner.queries.ts': 'export const plannerQueries = 1\n',
    'src/views/planner.tsx': [
        "import { browserTasks } from '../browser-tasks.ts' // layer-imports",
        '',
        'export const PlanView = () => browserTasks',
        '',
    ].join('\n'),
}

const NO_SERVER =
    "Browser tasks don't call the app's server. Use a query or a mutation."

let app = ''
let diagnostics: Diagnostic[] = []

beforeAll(() => {
    app = mkdtempSync(join(tmpdir(), 'ui-kit-browser-tasks-'))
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
        })
    )
    for (const [rel, text] of Object.entries(FILES)) write(rel, text)
    const run = runOxlint({ config: join(app, '.oxlintrc.json'), cwd: app })
    diagnostics = run.diagnostics
})

afterAll(() => {
    if (app) rmSync(app, { recursive: true, force: true })
})

const ofRule = (rule: string): Diagnostic[] =>
    diagnostics.filter((d) => d.code === `ui-kit(${rule})`)

/** `file:line` of each diagnostic of `rule`, unique and sorted. */
const reported = (rule: string): string[] => {
    const lines = ofRule(rule).map((d) => `${d.filename}:${d.line}`)
    return [...new Set(lines)].sort()
}

/** Files with a diagnostic of `rule`, unique and sorted. */
const reportedFiles = (rule: string): string[] => {
    const files = ofRule(rule).map((d) => d.filename)
    return [...new Set(files)].sort()
}

/** `file:line` of every line marked `// <rule>`, sorted. */
const marked = (rule: string): string[] => {
    const out: string[] = []
    for (const [file, text] of Object.entries(FILES)) {
        text.split('\n').forEach((line, index) => {
            if (line.endsWith(`// ${rule}`)) out.push(`${file}:${index + 1}`)
        })
    }
    return out.sort()
}

const inTasks = (entry: string): boolean =>
    entry.startsWith('src/browser-tasks/')

describe('browser tasks: placement and the task table', () => {
    it('layer-placement accepts task files and the root table, and reports a task file without the suffix', () => {
        expect(reportedFiles('layer-placement')).toEqual([
            'src/browser-tasks/wrong-name.ts',
        ])
    })

    it('table-targets reports a browser task thunk that does not point at a task file', () => {
        expect(reported('table-targets')).toEqual(marked('table-targets'))
    })

    it('feature-wiring warns about a task file missing from the table', () => {
        const wiring = reportedFiles('feature-wiring').filter(inTasks)
        expect(wiring).toEqual(['src/browser-tasks/orphan.task.lazy.ts'])
    })
})

describe('browser tasks: imports', () => {
    it('models, commands and page models may import the table; a view may not, and only the table imports task files', () => {
        const outside = reported('layer-imports').filter((e) => !inTasks(e))
        const expected = marked('layer-imports').filter((e) => !inTasks(e))
        expect(outside).toEqual(expected)
    })

    it('task files import only lib, schemas, browser-tasks, /logic and /tasks', () => {
        const inside = reported('layer-imports').filter(inTasks)
        expect(inside).toEqual(marked('layer-imports').filter(inTasks))
    })
})

describe('browser tasks: Effect', () => {
    it('no-effect-value-import allows Effect in task files and still reports it in models', () => {
        const rule = 'no-effect-value-import'
        expect(reported(rule)).toEqual(marked(rule))
    })
})

describe('browser tasks: browser-task-no-server', () => {
    it('reports fetch, XMLHttpRequest and sendBeacon to same-origin or /_server URLs in task files', () => {
        const rule = 'browser-task-no-server'
        expect(reported(rule)).toEqual(marked(rule))
        const messages = ofRule(rule).map((d) => d.message)
        expect(new Set(messages)).toEqual(new Set([NO_SERVER]))
    })
})
