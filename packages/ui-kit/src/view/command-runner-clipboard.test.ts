import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import { renderHtml } from '../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the view with the kit's
// own preload before importing it.
await import('../test/solid-preload.ts')
const { FocusPartsView } =
    await import('../../testing/view-probe/focus-parts-view.tsx')

describe('clipboard and focus Commands: public surface', () => {
    it('/logic exports writeClipboard and focus', async () => {
        const logic: Record<string, unknown> = await import('../logic/index.ts')
        expect(typeof logic.writeClipboard).toBe('function')
        expect(typeof logic.focus).toBe('function')
    })

    it('kit controls and Heading take a focusId rendered as data-focus-id', () => {
        const page = renderHtml({ view: FocusPartsView, state: { note: '' } })
        const focusIdOf = (role: string, name: string) =>
            page.getByRole(role, name).attributes['data-focus-id']
        expect(focusIdOf('button', 'Save')).toBe('save-button')
        expect(focusIdOf('button', 'Send')).toBe('send-button')
        expect(focusIdOf('textbox', 'Note')).toBe('note-field')
        expect(focusIdOf('textbox', 'Name')).toBe('name-field')
        const headings = [
            { name: 'Plans', tag: 'H1', id: 'top-heading' },
            { name: 'Gear', tag: 'H2', id: 'gear-heading' },
            { name: 'Stats', tag: 'H3', id: 'stats-heading' },
        ]
        for (const { name, tag, id } of headings) {
            const heading = page.getByRole('heading', name)
            expect(heading.tagName).toBe(tag)
            expect(heading.attributes['data-focus-id']).toBe(id)
            // A heading isn't focusable by default, so a named one is.
            expect(heading.attributes.tabindex).toBe('-1')
        }
    })
})

describe('clipboard and focus Commands (Solid client build)', () => {
    const proc = Bun.spawnSync(
        [
            'bun',
            '--conditions=browser',
            join(
                import.meta.dir,
                '..',
                '..',
                'testing',
                'clipboard-focus.probe.ts'
            ),
        ],
        {
            cwd: join(import.meta.dir, '..', '..'),
            stdout: 'pipe',
            stderr: 'pipe',
        }
    )
    const out = JSON.parse(new TextDecoder().decode(proc.stdout) || '{}') as {
        written: string[]
        clips: Array<{
            _tag: string
            error?: { _tag: string }
        }>
        focused: string[]
        warnings: string[]
    }

    it('writeClipboard delivers Ok on success and a tagged Err when the browser refuses', () => {
        expect(proc.exitCode).toBe(0)
        expect(out.written).toEqual(['hello'])
        expect(out.clips).toHaveLength(2)
        expect(out.clips[0]!._tag).toBe('Ok')
        expect(out.clips[1]!._tag).toBe('Err')
        expect(typeof out.clips[1]!.error?._tag).toBe('string')
    })

    it('focus({ id }) moves focus to the part with that focusId', () => {
        expect(out.focused).toContain('name-field')
    })

    it('focus({ id }) finds a part the same update reveals', () => {
        expect(out.focused).toEqual(['name-field', 'late-field'])
        expect(out.warnings.some((w) => w.includes('late-field'))).toBe(false)
    })

    it('focus({ id }) with no matching part does nothing and warns with the id', () => {
        expect(out.focused).not.toContain('missing-part')
        expect(out.warnings.some((w) => w.includes('missing-part'))).toBe(true)
    })
})
