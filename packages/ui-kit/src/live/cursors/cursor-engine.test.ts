import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * The `<LiveCursors>` engine, on Solid's real client reactive graph: the
 * probe runs in a child `bun --conditions=browser` process (plain `bun
 * test` resolves `solid-js` to its server build). See
 * `cursor-engine.probe.ts`.
 */
describe('<LiveCursors> engine (Solid client build)', () => {
    it('sends only with others, <= 1 per 50 ms, `l` on hide; one style update per moved cursor', () => {
        const proc = Bun.spawnSync(
            [
                process.execPath,
                '--conditions=browser',
                join(import.meta.dir, 'cursor-engine.probe.ts'),
            ],
            { cwd: import.meta.dir, stdout: 'pipe', stderr: 'pipe' }
        )
        expect(proc.stderr.toString()).toBe('')
        expect(proc.exitCode).toBe(0)
        const r: Record<string, unknown> = JSON.parse(proc.stdout.toString())
        expect(r.sentAlone).toEqual([])
        expect(r.sentNoCursorsRoom).toEqual([])
        // 10 moves in 0..45 ms: the first goes at once, the latest goes when the 50 ms window ends.
        expect(r.burst).toEqual(['c 1000 10', 'c 1900 19'])
        expect(r.afterHide).toEqual(['l'])
        expect(r.whileHidden).toEqual([])
        // Two peers; a frame that moves one of them re-runs only that cursor's style.
        expect(r.styleRunsAfterOneMoved).toEqual({ a: 1, b: 0 })
        expect(r.styleA).toBe(
            'transform:translate3d(400px,30px,0);--cursor-hue:10;opacity:1'
        )
        expect(r.idsAfterLeave).toEqual(['a'])
        expect(r.ownCursorIgnored).toBe(true)
        expect(r.clearedOnDrop).toEqual([])
    })
})
