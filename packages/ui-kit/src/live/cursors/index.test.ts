import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import { runViewProbe } from '../../test/index.ts'

const KIT_DIR = join(import.meta.dir, '../../..')

interface ProbeOutput {
    readonly before: {
        readonly svgTag: string | null
        readonly cursorCount: string | null
        readonly transform: string | null
        readonly opacity: string | null
        readonly pointerFill: string | null
        readonly pillFill: string | null
        readonly pillWidth: string | null
        readonly labelText: string | null
        readonly styledElements: number
    }
    readonly afterMove: {
        readonly sameGroupNode: boolean
        readonly transform: string | null
        readonly opacity: string | null
        readonly styledElements: number
    }
    readonly afterLeave: {
        readonly opacity: string | null
        readonly styledElements: number
    }
}

describe('<LiveCursors> SVG view (view probe)', () => {
    const out = runViewProbe({
        probe: join(KIT_DIR, 'testing/view-probe/live-cursors.view.probe.tsx'),
    }) as ProbeOutput

    it('renders peer cursors inside an SVG overlay using presentation attributes and zero style attributes', () => {
        expect(out.before.svgTag).toBe('svg')
        expect(out.before.cursorCount).toBe('1')
        expect(out.before.transform).toBe('translate(250 140)')
        expect(out.before.opacity).toBe('1')
        expect(out.before.pointerFill).toBe('hsl(120 80% 60%)')
        expect(out.before.pillFill).toBe('hsl(120 80% 65%)')
        expect(out.before.pillWidth).toBe(String(Math.ceil(5 * 6.8) + 12))
        expect(out.before.labelText).toBe('Alice')
        expect(out.before.styledElements).toBe(0)
    })

    it('updates transform in place when a cursor moves, and opacity on leave, with zero style attributes', () => {
        expect(out.afterMove.sameGroupNode).toBe(true)
        expect(out.afterMove.transform).toBe('translate(750 280)')
        expect(out.afterMove.opacity).toBe('1')
        expect(out.afterMove.styledElements).toBe(0)
        expect(out.afterLeave.opacity).toBe('0')
        expect(out.afterLeave.styledElements).toBe(0)
    })
})
