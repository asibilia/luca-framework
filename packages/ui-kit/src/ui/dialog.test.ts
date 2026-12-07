import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { runViewProbe } from '../test/index.ts'

describe('Dialog', () => {
    const out = runViewProbe({
        probe: join(
            import.meta.dir,
            '../../testing/view-probe/dialog.view.probe.tsx'
        ),
    }) as {
        tag: string
        showModalCalls: string[]
        first: string
        last: string
        afterTabFromLast: string
        afterShiftTabFromFirst: string
        sentByEscape: number
        sent: Array<Record<string, unknown>>
        openAfterEscape: boolean
        defaultBlocked: boolean
        focusAfterClose: string
    }

    test('renders a native dialog element opened with showModal()', () => {
        expect(out.tag).toBe('DIALOG')
        expect(out.showModalCalls).toEqual(['Settings'])
    })

    test('Tab from the last and Shift+Tab from the first focusable element stay inside the open dialog', () => {
        expect(out.afterTabFromLast).toBe(out.first)
        expect(out.afterShiftTabFromFirst).toBe(out.last)
    })

    test('closing the dialog moves focus back to the element that had focus before it opened', () => {
        expect(out.focusAfterClose).toBe('Open settings')
    })

    test('Escape sends the close Message and the dialog stays open until the model closes it', () => {
        expect(out.sentByEscape).toBe(1)
        expect(out.sent).toEqual([{ _tag: 'CloseRequested' }])
        expect(out.defaultBlocked).toBe(true)
        expect(out.openAfterEscape).toBe(true)
    })
})
