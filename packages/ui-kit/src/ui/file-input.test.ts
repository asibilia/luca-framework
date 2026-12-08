import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { renderHtml, runViewProbe } from '../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the view with the kit's
// own preload before importing it.
await import('../test/solid-preload.ts')
const ui = await import('./index.ts')
const { FileView } = await import('../../testing/view-probe/file-view.tsx')

const KIT_DIR = join(import.meta.dir, '../..')

describe('FileInput and DropZone', () => {
    test('/ui exports FileInput and DropZone', () => {
        expect(ui.FileInput).toBeFunction()
        expect(ui.DropZone).toBeFunction()
    })

    const page = renderHtml({ view: FileView, state: {}, send: () => {} })

    test('FileInput renders a labelled input of type file that takes accept', () => {
        const input = page.html.match(/<input[^>]*id="picked"[^>]*>/)?.[0]
        expect(input).toContain('type="file"')
        expect(input).toContain('accept=".json"')
        expect(page.html).toMatch(/<label[^>]*for="picked"[^>]*>\s*Pick/)
    })

    test('DropZone wraps a file input and says the sim needs JavaScript', () => {
        const input = page.html.match(/<input[^>]*id="dropped"[^>]*>/)?.[0]
        expect(input).toContain('type="file"')
        expect(page.html).toContain('This needs JavaScript to read your file.')
    })

    test('choosing a file or dropping one on the zone sends a Message carrying a DroppedFile', () => {
        const out = runViewProbe({
            probe: join(KIT_DIR, 'testing/view-probe/file.view.probe.tsx'),
        }) as { sent: Array<{ _tag: string; file: Record<string, unknown> }> }
        expect(out.sent.map((m) => m._tag)).toEqual(['Picked', 'Dropped'])
        for (const m of out.sent) {
            expect(m.file.name).toBe('gear.json')
            expect(m.file.size).toBe(2)
            expect(m.file.ref).toBeDefined()
        }
    })
})
