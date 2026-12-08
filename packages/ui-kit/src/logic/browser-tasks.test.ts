import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * Browser tasks: the `/logic` and `/tasks` exports, the task table, and
 * one-shot `runTask` through the kit's Command runner. The runner checks
 * run `testing/browser-tasks.probe.ts` under the browser build of Solid
 * (`bun --conditions=browser`) and assert on the JSON it prints.
 */
const KIT_DIR = join(import.meta.dir, '..', '..')
const PLUGIN_DIR = join(KIT_DIR, '..', 'oxlint-plugin-ui-kit')

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null

const tasksExport = (): Record<string, unknown> => {
    const pkg: unknown = JSON.parse(
        readFileSync(join(KIT_DIR, 'package.json'), 'utf8')
    )
    const exports = isRecord(pkg) ? pkg.exports : undefined
    const entry = isRecord(exports) ? exports['./tasks'] : undefined
    return isRecord(entry) ? entry : {}
}

let probe: Record<string, unknown> | undefined
const runProbe = (): Record<string, unknown> => {
    if (probe) return probe
    const proc = Bun.spawnSync(
        [
            'bun',
            '--conditions=browser',
            join(KIT_DIR, 'testing', 'browser-tasks.probe.ts'),
        ],
        { cwd: KIT_DIR, stdout: 'pipe', stderr: 'pipe' }
    )
    const stdout = new TextDecoder().decode(proc.stdout)
    const stderr = new TextDecoder().decode(proc.stderr)
    if (proc.exitCode !== 0) {
        throw new Error(`browser-tasks.probe.ts failed:\n${stderr}`)
    }
    const parsed: unknown = JSON.parse(stdout.trim().split('\n').at(-1) ?? '')
    probe = isRecord(parsed) ? parsed : {}
    return probe
}

describe('browser task exports', () => {
    it('/logic exports defineBrowserTasks, runTask and TaskUnavailable', async () => {
        const logic: object = await import('./index.ts')
        const exported = (name: string) => Reflect.get(logic, name)
        expect(typeof exported('defineBrowserTasks')).toBe('function')
        expect(typeof exported('runTask')).toBe('function')
        expect(exported('TaskUnavailable')).toBeDefined()
    })

    it('/tasks is a browser-only subpath that exports defineBrowserTask', async () => {
        const entry = tasksExport()
        expect(entry.workerd).toBe('./guards/browser-only.js')
        expect(typeof entry.default).toBe('string')
        const path = join(KIT_DIR, String(entry.default))
        const tasks: object = await import(path)
        expect(typeof Reflect.get(tasks, 'defineBrowserTask')).toBe('function')
    })
})

describe('the browser task table', () => {
    it('keeps an entry with its workers (wasm) and once: document', () => {
        expect(runProbe().table).toEqual({
            doubleWorkers: { double: { wasm: true } },
            tooltipsOnce: 'document',
        })
    })
})

describe('runTask (Command runner, Solid client build)', () => {
    it('delivers Ok, the task own tagged error, or Unexpected to toMessage', () => {
        expect(runProbe().results).toMatchObject([
            {
                label: 'ok',
                result: { _tag: 'Ok', value: { total: 6 } },
            },
            {
                label: 'tagged',
                result: {
                    _tag: 'Err',
                    error: { _tag: 'SimFailed', reason: 'negative gear' },
                },
            },
            {
                label: 'thrown',
                result: { _tag: 'Err', error: { _tag: 'Unexpected' } },
            },
        ])
    })

    it('a second runTask with the same key aborts the first, which delivers nothing', () => {
        expect(runProbe().reusedKey).toEqual({
            delivered: [{ label: 'second', result: { _tag: 'Ok', value: 2 } }],
            firstAborted: true,
            secondAborted: false,
        })
    })

    it('a task chunk that fails to load delivers TaskUnavailable', () => {
        expect(runProbe().unavailable).toEqual({
            tag: 'Err',
            errorTag: 'TaskUnavailable',
        })
    })

    it('runs a once: document task once for two models, and both get its result', () => {
        expect(runProbe().once).toEqual({
            runs: 1,
            delivered: [
                { label: 'a', result: { _tag: 'Ok', value: 'tips ready' } },
                { label: 'b', result: { _tag: 'Ok', value: 'tips ready' } },
            ],
        })
    })
})

/** The first line of `text` that starts with `start`, or `''`. */
const rowOf = (text: string, start: string): string =>
    text.split('\n').find((line) => line.startsWith(start)) ?? ''

describe('browser task docs', () => {
    const read = (path: string): string =>
        readFileSync(join(KIT_DIR, path), 'utf8')

    it('the rules, structure and architecture guides describe browser tasks and the Effect exemption', () => {
        const rules = read('docs/ui-kit-rules.md')
        expect(rules).toContain('2026-12-07')
        expect(rules.toLowerCase()).toContain('browser task')
        expect(rules).toContain(
            'Effect is allowed only in `browser-tasks/` modules'
        )
        const structure = read('docs/ui-kit-structure.md')
        expect(structure).toContain('.task.lazy.ts')
        expect(structure).toContain('browser-tasks.ts')
        expect(structure).toContain('defineBrowserTasks')
        const architecture = read('docs/ui-kit-architecture.md')
        const widgetRow = rowOf(architecture, '| Third-party widget')
        expect(widgetRow.toLowerCase()).toContain('browser task')
    })

    it('the kit README lists /tasks and the plugin README lists browser-task-no-server and the Effect exemption', () => {
        const readme = read('README.md')
        const tasksRow = rowOf(readme, '| `/tasks`')
        expect(tasksRow).toContain('browser only')
        expect(tasksRow).toContain('defineBrowserTask')
        expect(readme).toContain('defineBrowserTasks')
        const plugin = readFileSync(join(PLUGIN_DIR, 'README.md'), 'utf8')
        expect(plugin).toContain('| `browser-task-no-server`')
        const effectRow = rowOf(plugin, '| `no-effect-value-import`')
        expect(effectRow).toContain('browser-tasks/')
    })
})
