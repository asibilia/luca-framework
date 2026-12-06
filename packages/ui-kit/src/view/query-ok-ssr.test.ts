import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * `<Query ok>` during streaming SSR: `ok` is built once, after the value
 * landed, and reads a settled value (no not-ready throw per field read).
 * Runs query-ok-ssr.probe.ts (beside this file) under the server build.
 */
describe('<Query ok> during streaming SSR (Solid server build)', () => {
    it('builds ok once with the settled value: no not-ready throws', () => {
        const proc = Bun.spawnSync(
            ['bun', join(import.meta.dir, 'query-ok-ssr.probe.ts')],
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
        expect(r.build).toBe('server')
        expect(r.okRuns).toEqual([true])
        expect(r.reads).toEqual(['Main:Helm'])
        expect(r.html).toBe(true)
    })
})
