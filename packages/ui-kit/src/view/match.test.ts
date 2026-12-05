import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * `<Match>` performance contract, checked against Solid's real client
 * reactive graph: the probe runs in a child `bun --conditions=browser`
 * process (plain `bun test` resolves `solid-js` to its non-reactive server
 * build). See match-fine-grained.probe.ts (beside this file).
 */
describe('<Match> fine-grained updates (Solid client build)', () => {
    it('runs a case once per tag, keeps its output across same-tag field changes, and updates bindings in place', () => {
        const proc = Bun.spawnSync(
            [
                'bun',
                '--conditions=browser',
                join(import.meta.dir, 'match-fine-grained.probe.ts'),
            ],
            {
                cwd: join(import.meta.dir, '..', '..'),
                stdout: 'pipe',
                stderr: 'pipe',
            }
        )
        const stderr = new TextDecoder().decode(proc.stderr)
        expect(stderr).toBe('')
        expect(proc.exitCode).toBe(0)

        const results = JSON.parse(
            new TextDecoder().decode(proc.stdout)
        ) as Array<{
            readonly kind: string
            readonly sameNodeAcrossSameTagChange: boolean
            readonly textA: string
            readonly textB: string
            readonly calls: {
                readonly Available: number
                readonly Blocked: number
            }
            readonly bindingRuns: readonly string[]
            readonly staleView: unknown
        }>

        expect(results.map((r) => r.kind)).toEqual(['signal', 'store'])
        for (const r of results) {
            // Available -> Blocked -> Blocked(other fields) -> Available
            expect(r.calls).toEqual({ Available: 2, Blocked: 1 })
            expect(r.sameNodeAcrossSameTagChange).toBe(true)
            expect(r.textA).toBe('ghost-1#1')
            expect(r.textB).toBe('ghost-2#2')
            // The binding re-ran for the field change; the case did not.
            expect(r.bindingRuns).toEqual(['ghost-1#1', 'ghost-2#2'])
            // After the tag moved on, the old case's view still reads its own
            // variant (store sources reconcile the same proxy in place).
            expect(r.staleView).toEqual({
                tag: 'Blocked',
                detail: 'ghost-2',
                failures: 2,
                hasDetail: true,
                keys: ['_tag', 'detail', 'failures'],
            })
        }
    })
})
