import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * `<Query>`'s shared read must not cache the never-settling promise Solid's
 * hydration compute produces. Runs query-shared-read.probe.ts (beside this file)
 * under the browser build of Solid.
 */
describe('<Query> shared read during hydration (Solid client build)', () => {
    it('does not cache the hydration-time promise, so a later same-key reader runs its own call', () => {
        const proc = Bun.spawnSync(
            [
                'bun',
                '--conditions=browser',
                join(import.meta.dir, 'query-shared-read.probe.ts'),
            ],
            {
                cwd: join(import.meta.dir, '..', '..'),
                stdout: 'pipe',
                stderr: 'pipe',
            }
        )
        expect(new TextDecoder().decode(proc.stderr)).toBe('')
        expect(proc.exitCode).toBe(0)
        const out = JSON.parse(new TextDecoder().decode(proc.stdout)) as {
            readonly hydrating: {
                readonly cachedAfterMount: number
                readonly runs: number
            }
            readonly client: {
                readonly cachedAfterMount: number
                readonly runs: number
            }
        }

        // Hydrating: nothing cached; the later reader executes (2 runs).
        expect(out.hydrating).toEqual({ cachedAfterMount: 0, runs: 2 })
        // Normal client mount: cached and shared; the later reader reuses it.
        expect(out.client).toEqual({ cachedAfterMount: 1, runs: 1 })
    })
})
