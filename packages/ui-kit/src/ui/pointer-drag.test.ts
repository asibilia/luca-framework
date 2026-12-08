import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { renderHtml, runViewProbe } from '../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the view with the kit's
// own preload before importing it.
await import('../test/solid-preload.ts')
const ui = await import('./index.ts')
const { DragView } =
    await import('../../testing/view-probe/pointer-drag-view.tsx')

const KIT_DIR = join(import.meta.dir, '../..')

const tags = (sent: ReadonlyArray<{ _tag: string }>) => sent.map((m) => m._tag)

describe('PointerDrag', () => {
    test('/ui exports PointerDrag', () => {
        expect(typeof ui.PointerDrag).toBe('function')
    })

    test('renders an exact-value input with an accessible name and no style attribute', () => {
        const page = renderHtml({
            view: DragView,
            state: { value: 50 },
            send: () => {},
        })
        expect(() => page.getByRole('spinbutton', 'Weight value')).not.toThrow()
        expect(() => page.getByRole('slider', 'Weight')).not.toThrow()
        expect(page.html).not.toMatch(/\sstyle=/)
    })

    describe('in a view probe', () => {
        const out = runViewProbe({
            probe: join(
                KIT_DIR,
                'testing/view-probe/pointer-drag.view.probe.tsx'
            ),
        }) as {
            drag: Array<{ _tag: string }>
            cancelled: Array<{ _tag: string }>
            stepped: Array<{ _tag: string; by?: number }>
            typed: Array<{ _tag: string; value?: number }>
        }

        test('one drag with many pointer moves sends exactly one start and one drop Message', () => {
            expect(tags(out.drag)).toEqual(['DragStarted', 'DragDropped'])
        })

        test('Escape during a drag sends one cancel Message', () => {
            expect(tags(out.cancelled)).toEqual([
                'DragStarted',
                'DragCancelled',
            ])
        })

        test('arrow keys on the focused part send step Messages', () => {
            expect(out.stepped).toEqual([
                { _tag: 'DragStepped', by: 5 },
                { _tag: 'DragStepped', by: -5 },
                { _tag: 'DragStepped', by: 5 },
                { _tag: 'DragStepped', by: -5 },
            ])
        })

        test('typing in the exact-value input sends the typed value', () => {
            expect(out.typed.length).toBeGreaterThan(0)
            for (const msg of out.typed) {
                expect(msg).toEqual({ _tag: 'ValueTyped', value: 42 })
            }
        })
    })
})
