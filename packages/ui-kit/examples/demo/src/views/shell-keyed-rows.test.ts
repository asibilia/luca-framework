import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * Rule 1: kit lists never remount rows on data change. Runs
 * shell-keyed-rows.probe.ts (beside this file) under Solid's browser build: `<NavBar>` /
 * `<StepStrip>`-style `For keyed={byId}` over the real selectors keeps every
 * row across a route change and a snippet edit (bindings update in place),
 * while identity keying (the old code) remounts them all.
 */
describe('keyed kit lists keep row identity (Solid client build)', () => {
    const proc = Bun.spawnSync(
        [
            'bun',
            '--conditions=browser',
            join(import.meta.dir, 'shell-keyed-rows.probe.ts'),
        ],
        { cwd: join(import.meta.dir, '..'), stdout: 'pipe', stderr: 'pipe' }
    )
    const stderr = new TextDecoder().decode(proc.stderr)
    const r = JSON.parse(new TextDecoder().decode(proc.stdout) || '{}') as {
        nav: Array<{
            keyed: string
            mounts: number
            sameNodes: boolean
            textsBefore: string[]
            textsAfter: string[]
        }>
        steps: Array<{
            keyed: string
            rowCount: number
            mounts: number
            sameNodes: boolean
            textsAfter: string[]
        }>
    }

    it('runs cleanly', () => {
        expect(stderr).toBe('')
        expect(proc.exitCode).toBe(0)
    })

    it('nav links: a route change updates every link in place (4 mounts total)', () => {
        const [byId, identity] = r.nav
        expect(byId!.mounts).toBe(4)
        expect(byId!.sameNodes).toBe(true)
        expect(byId!.textsBefore).toEqual([
            'LiveDemo:Active',
            'PlanDetail:Inactive',
            'Architecture:Inactive',
            'Account:Inactive',
        ])
        expect(byId!.textsAfter).toEqual([
            'LiveDemo:Inactive',
            'PlanDetail:Inactive',
            'Architecture:Active',
            'Account:Inactive',
        ])
        // The old identity-keyed list remounted every link.
        expect(identity!.mounts).toBe(8)
        expect(identity!.sameNodes).toBe(false)
    })

    it('step pills: a step change and a snippet edit keep every pill (5 mounts total)', () => {
        const [byId, identity] = r.steps
        expect(byId!.rowCount).toBe(5)
        expect(byId!.mounts).toBe(5)
        expect(byId!.sameNodes).toBe(true)
        expect(byId!.textsAfter).toEqual([
            'overview:Inactive:0',
            'snip-1:Inactive:0',
            'snip-2:Active:1',
            'snip-3:Inactive:0',
            'review:Inactive:0',
        ])
        expect(identity!.mounts).toBe(15)
    })
})
