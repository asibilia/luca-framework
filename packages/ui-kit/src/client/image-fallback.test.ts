import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { runViewProbe } from '../test/index.ts'

describe('watchImageFallbacks', () => {
    const out = runViewProbe({
        probe: join(
            import.meta.dir,
            '../../testing/view-probe/image-fallback.view.probe.ts'
        ),
    })

    test('marks a picture that failed before it started, never a loaded one', () => {
        expect(out).toMatchObject({
            afterStart: { early: 'failed', loaded: null, late: null },
        })
    })

    test('marks a picture that fails later, and clears the mark when it loads', () => {
        expect(out).toMatchObject({
            afterError: { early: 'failed', loaded: null, late: 'failed' },
            afterLoad: { late: null },
            bareMarked: false,
        })
    })

    test('stops when asked', () => {
        expect(out).toMatchObject({ afterStop: { late: null } })
    })
})

describe('startIslands', () => {
    test('starts the watcher before it waits for the page to be shown', async () => {
        const source = await Bun.file(join(import.meta.dir, 'index.ts')).text()
        const body = source.slice(
            source.indexOf('export async function startIslands')
        )
        const watch = body.indexOf('watchImageFallbacks(document)')
        expect(watch).toBeGreaterThan(-1)
        expect(watch).toBeLessThan(body.indexOf('await whenShown()'))
    })
})
