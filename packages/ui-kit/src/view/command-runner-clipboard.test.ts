import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import { renderHtml, runViewProbe } from '../test/index.ts'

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
        expect(page.html).toMatch(/<summary[^>]*data-focus-id="more-details"/)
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

    it('SegmentedControl puts its focusId on the checked radio only, or on the first radio when none is checked', () => {
        const page = renderHtml({ view: FocusPartsView, state: { note: '' } })
        const focusIdOf = (name: string) =>
            page.getByRole('radio', name).attributes['data-focus-id']
        expect(focusIdOf('Medium')).toBe('size-choice')
        expect(focusIdOf('Small')).toBeUndefined()
        expect(focusIdOf('Large')).toBeUndefined()
        expect(focusIdOf('Round')).toBe('shape-choice')
        expect(focusIdOf('Square')).toBeUndefined()
    })

    it('Link takes a focusId, and Tabs put theirs on the active tab only, or on the first tab when none is active', () => {
        const page = renderHtml({ view: FocusPartsView, state: { note: '' } })
        const focusIdOf = (name: string) =>
            page.getByRole('link', name).attributes['data-focus-id']
        expect(focusIdOf('Help')).toBe('help-link')
        expect(focusIdOf('Details')).toBe('section-tabs')
        expect(focusIdOf('Overview')).toBeUndefined()
        expect(focusIdOf('List')).toBe('layout-tabs')
        expect(focusIdOf('Grid')).toBeUndefined()
    })
})

describe('clipboard and focus Commands (Solid client build)', () => {
    const proc = Bun.spawnSync(
        [
            'bun',
            '--conditions=browser',
            join(import.meta.dir, '..', '..', 'testing', 'clipboard.probe.ts'),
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
    }

    // The focus Command, run by a real model on happy-dom: the probe prints
    // the `data-focus-id` of `document.activeElement` after each click.
    const focusOut = runViewProbe({
        probe: join(
            import.meta.dir,
            '../../testing/view-probe/focus.view.probe.tsx'
        ),
    }) as {
        afterName: string
        afterTop: string
        afterLate: string
        afterMissing: string
        afterSize: string
        sizeRadio: { type: string; value: string; checked: boolean } | null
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
        expect(focusOut.afterName).toBe('name-field')
        // A named Heading takes tabindex="-1", so it takes focus too.
        expect(focusOut.afterTop).toBe('top-heading')
    })

    it('focus({ id }) finds a part the same update reveals', () => {
        expect(focusOut.afterLate).toBe('late-field')
        expect(focusOut.warnings.some((w) => w.includes('late-field'))).toBe(
            false
        )
    })

    it('focus({ id }) with no matching part does nothing and warns with the id', () => {
        expect(focusOut.afterMissing).toBe('late-field')
        expect(focusOut.warnings).toEqual([
            '[Focus] no part has focusId "missing-part".',
        ])
    })

    it('focus({ id }) moves focus to the checked radio of the SegmentedControl with that focusId', () => {
        expect(focusOut.afterSize).toBe('size-choice')
        expect(focusOut.sizeRadio).toEqual({
            type: 'radio',
            value: 'm',
            checked: true,
        })
    })
})
