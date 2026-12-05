import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * `<Query>`'s client-side effects must allocate the same owner ids on the
 * server and the client, or the DOM rendered after them misses hydration.
 * Runs query-hydration-ids.probe.ts (beside this file) under both Solid builds
 * (plain `bun` resolves the server build; `--conditions=browser` the client).
 */
function runProbe(conditions: readonly string[]): Record<string, string> {
    const proc = Bun.spawnSync(
        [
            'bun',
            ...conditions,
            join(import.meta.dir, 'query-hydration-ids.probe.ts'),
        ],
        {
            cwd: join(import.meta.dir, '..', '..'),
            stdout: 'pipe',
            stderr: 'pipe',
        }
    )
    expect(new TextDecoder().decode(proc.stderr)).toBe('')
    expect(proc.exitCode).toBe(0)
    return JSON.parse(new TextDecoder().decode(proc.stdout)) as Record<
        string,
        string
    >
}

describe('<Query> hydration ids (server vs client build)', () => {
    const server = runProbe([])
    const client = runProbe(['--conditions=browser'])

    it('runs each probe under the intended build', () => {
        expect(server.build).toBe('server')
        expect(client.build).toBe('client')
    })

    it('allocates the same sibling id after the outcome publisher and the Unexpected watchers', () => {
        expect(client.publisher).toBe(server.publisher)
        expect(client.unexpectedWatchers).toBe(server.unexpectedWatchers)
    })

    it("detects drift: an isServer-gated effect shifts the client's ids (the old bug)", () => {
        expect(client.gatedControl).not.toBe(server.gatedControl)
    })
})
