import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { renderHtml, runViewProbe } from '../../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the view with the kit's
// own preload before importing it.
await import('../../test/solid-preload.ts')

const KIT_DIR = join(import.meta.dir, '../../..')

type ProbeOutput = {
    drag: { _tag: string; x?: number; y?: number }[]
    stepped: { _tag: string; by?: number }[]
}

describe('ChartHandle', () => {
    test('/ui/chart exports ChartHandle', async () => {
        const parts: Record<string, unknown> = await import('./index.ts')
        expect(typeof parts.ChartHandle).toBe('function')
    })

    test('renders an ARIA slider with a name, a value and value text, and no style attribute', async () => {
        const { HandleView } =
            await import('../../../testing/chart/chart-handle-view.tsx')
        const page = renderHtml({
            view: HandleView,
            state: { x: 20, y: 20 },
            send: () => {},
        })
        expect(() => page.getByRole('slider', 'Strength')).not.toThrow()
        expect(page.html).toMatch(/role="slider"/)
        expect(page.html).toMatch(/aria-valuenow="40"/)
        expect(page.html).toContain('aria-valuetext="40 percent"')
        expect(page.html).not.toMatch(/\sstyle=/)
    })

    test('a frame holding a handle is not role img, so the slider stays in the accessibility tree', async () => {
        const { HandleView } =
            await import('../../../testing/chart/chart-handle-view.tsx')
        const page = renderHtml({
            view: HandleView,
            state: { x: 20, y: 20 },
            send: () => {},
        })
        expect(page.html).not.toMatch(/role="img"/)
        expect(page.html).toMatch(/<svg[^>]*role="group"/)
    })

    describe('in a view probe', () => {
        // Run inside each test, so every test registers by name even when
        // the probe fails.
        const PROBE = join(KIT_DIR, 'testing/chart/chart-handle.view.probe.tsx')
        const probe = (): ProbeOutput =>
            runViewProbe({ probe: PROBE }) as ProbeOutput

        test('arrow keys on the focused handle send step Messages', () => {
            const out = probe()
            expect(out.stepped).toEqual([
                { _tag: 'HandleStepped', by: 5 },
                { _tag: 'HandleStepped', by: -5 },
                { _tag: 'HandleStepped', by: 5 },
                { _tag: 'HandleStepped', by: -5 },
            ])
        })

        test('one drag with many pointer moves sends one start and one drop in viewBox coordinates', () => {
            const out = probe()
            expect(out.drag.map((m) => m._tag)).toEqual([
                'HandleStarted',
                'HandleDropped',
            ])
            expect(out.drag[1]).toEqual({
                _tag: 'HandleDropped',
                x: 50,
                y: 30,
            })
        })
    })
})
