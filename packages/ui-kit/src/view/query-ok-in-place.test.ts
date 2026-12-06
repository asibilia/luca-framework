import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * `<Query ok>` contract on Solid's client graph: a refetch updates the
 * success view in place instead of rebuilding it. Runs
 * query-ok-in-place.probe.ts (beside this file) under the browser build.
 */
describe('<Query ok> updates in place (Solid client build)', () => {
    it('keeps the ok subtree across refetches and updates only its bindings', () => {
        const proc = Bun.spawnSync(
            [
                'bun',
                '--conditions=browser',
                join(import.meta.dir, 'query-ok-in-place.probe.ts'),
            ],
            {
                cwd: join(import.meta.dir, '..', '..'),
                stdout: 'pipe',
                stderr: 'pipe',
            }
        )
        expect(new TextDecoder().decode(proc.stderr)).toBe('')
        expect(proc.exitCode).toBe(0)
        const r = JSON.parse(new TextDecoder().decode(proc.stdout)) as Record<
            string,
            unknown
        >

        // Same-shape refetch: same DOM stand-in, ok not re-run, binding updated
        // (including a nested array row).
        expect(r.sameNodeAfterRefetch).toBe(true)
        expect(r.okRunsAfterRefetch).toBe(1)
        expect(r.firstText).toBe('7@10:00:00/1')
        expect(r.refetchedText).toBe('9@10:00:05/2')
        // A record with another `id` still updates the same view.
        expect(r.sameNodeAfterIdSwap).toBe(true)
        expect(r.swappedText).toBe('3@10:00:09/4')
        // Err unmounts the success view; Ok mounts it again.
        expect(r.duringErr).toBe(0)
        expect(r.newNodeAfterErrOk).toBe(true)
        // Non-record values re-run ok per value.
        expect(r.primitive).toEqual(['41', '42'])
        expect(r.newNodePerPrimitive).toBe(true)
        // ok ran for: first mount, Err->Ok remount, two primitive values.
        expect(r.okRuns).toBe(4)
        expect(r.bindingRuns).toEqual([
            '7@10:00:00/1',
            '9@10:00:05/2',
            '3@10:00:09/4',
            '1@10:01:00/5',
        ])
    })
})
