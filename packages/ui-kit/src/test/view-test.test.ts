import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { publicSubpaths } from '../../scripts/check-install.ts'
import { renderHtml, runViewProbe } from './index.ts'

// Plain `bun test` has no Solid preload, so compile the view with the kit's
// own preload before importing it.
await import('./solid-preload.ts')
const { CounterView } =
    await import('../../testing/view-probe/counter-view.tsx')

const KIT_DIR = join(import.meta.dir, '../..')
const state = { count: 3, note: '', size: 'small' }

describe('renderHtml', () => {
    test('returns the server markup and finds elements by role and accessible name', () => {
        const page = renderHtml({
            view: CounterView,
            state,
            send: () => {},
        })
        expect(page.html).toContain('Count: ')
        expect(page.html).toContain('Add one')
        expect(() => page.getByRole('button', 'Add one')).not.toThrow()
        expect(() => page.getByRole('textbox', 'Note')).not.toThrow()
    })

    test('a query with no match or more than one match fails naming the role and name', () => {
        const page = renderHtml({
            view: CounterView,
            state,
            send: () => {},
        })
        expect(() => page.getByRole('button', 'Nope')).toThrow(/button.*Nope/s)
        expect(() => page.getByRole('button', 'Remove')).toThrow(
            /button.*Remove/s
        )
    })
})

describe('runViewProbe and renderView', () => {
    const out = runViewProbe({
        probe: join(KIT_DIR, 'testing/view-probe/counter.view.probe.tsx'),
    }) as {
        found: string
        sent: Array<Record<string, unknown>>
        noMatch: string
        many: string
    }

    test('runViewProbe returns the probe output as parsed JSON', () => {
        expect(out.found).toBe('Add one')
    })

    test('renderView clicks, types and chooses, and records the Messages sent in order', () => {
        expect(out.sent).toEqual([
            { _tag: 'Incremented' },
            { _tag: 'Incremented' },
            { _tag: 'NoteTyped', value: 'hello' },
            { _tag: 'SizeChosen', value: 'large' },
        ])
    })

    test('renderView queries fail naming the role and name for no match and for many matches', () => {
        expect(out.noMatch).toMatch(/button.*Nope/s)
        expect(out.many).toMatch(/button.*Remove/s)
    })
})

describe('the DOM preload', () => {
    test('installs a DOM (happy-dom) under the browser conditions', () => {
        const proc = Bun.spawnSync(
            [
                process.execPath,
                '--conditions=browser',
                '--preload',
                join(import.meta.dir, 'dom-preload.ts'),
                '-e',
                'console.log(JSON.stringify({ doc: typeof document, el: document.createElement("button").tagName }))',
            ],
            { cwd: KIT_DIR, stdout: 'pipe', stderr: 'pipe' }
        )
        expect(proc.stderr.toString()).toBe('')
        expect(JSON.parse(proc.stdout.toString())).toEqual({
            doc: 'object',
            el: 'BUTTON',
        })
    })
})

describe('package and docs', () => {
    const manifest = JSON.parse(
        readFileSync(join(KIT_DIR, 'package.json'), 'utf8')
    ) as {
        exports: Record<string, unknown>
        peerDependencies: Record<string, string>
        peerDependenciesMeta: Record<string, { optional?: boolean }>
    }

    test('happy-dom is an optional peer dependency', () => {
        expect(manifest.peerDependencies['happy-dom']).toBeString()
        expect(manifest.peerDependenciesMeta['happy-dom']?.optional).toBe(true)
    })

    test('exports the /test/view subpath and the /test/dom-preload preload', () => {
        expect(Object.keys(manifest.exports)).toContain('./test/view')
        expect(Object.keys(manifest.exports)).toContain('./test/dom-preload')
    })

    test('the README Testing section documents renderHtml, renderView, the view probe and the preload', () => {
        const readme = readFileSync(join(KIT_DIR, 'README.md'), 'utf8')
        for (const word of [
            'renderHtml',
            'renderView',
            'runViewProbe',
            '@alecsibilia/ui-kit/test/view',
            '@alecsibilia/ui-kit/test/dom-preload',
        ]) {
            expect(readme).toContain(word)
        }
    })

    test('the install check imports the new subpath and uses the preload', () => {
        const imported = publicSubpaths(manifest.exports)
        expect(imported).toContain('./test/view')
        expect(imported).toContain('./test/dom-preload')
    })
})
