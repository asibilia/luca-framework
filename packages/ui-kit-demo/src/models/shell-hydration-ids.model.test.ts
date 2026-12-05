import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * A model with init Commands must allocate the same owner ids on the
 * server and the client, or the DOM rendered after it misses hydration
 * (round 3 found a mismatch: init work registered only in the browser).
 * Runs shell-hydration-ids.model.probe.ts (beside this file) under both Solid
 * builds and compares the id of the owner created right after each model.
 */
function runProbe(conditions: readonly string[]): Record<string, string> {
    const proc = Bun.spawnSync(
        [
            'bun',
            ...conditions,
            join(import.meta.dir, 'shell-hydration-ids.model.probe.ts'),
        ],
        { cwd: join(import.meta.dir, '..'), stdout: 'pipe', stderr: 'pipe' }
    )
    expect(new TextDecoder().decode(proc.stderr)).toBe('')
    expect(proc.exitCode).toBe(0)
    return JSON.parse(new TextDecoder().decode(proc.stdout)) as Record<
        string,
        string
    >
}

describe('createModel hydration ids (server vs client build)', () => {
    const server = runProbe([])
    const client = runProbe(['--conditions=browser'])

    it('runs each probe under the intended build', () => {
        expect(server.build).toBe('server')
        expect(client.build).toBe('client')
    })

    for (const scenario of [
        'plain',
        'initCommands',
        'initCommandsWithEverything',
        'shellOnPrerenderedPage',
        'architecture',
        'listens',
    ]) {
        it(`allocates the same sibling id after a model (${scenario})`, () => {
            expect(client[scenario]).toBeDefined()
            expect(client[scenario]).toBe(server[scenario])
        })
    }

    it('init Commands cost an owner id on both sides (the onSettled is not gated)', () => {
        expect(server.initCommands).not.toBe(server.plain)
    })

    it("detects drift: a browser-only onSettled shifts the client's ids (the bug class)", () => {
        expect(client.gatedInit).not.toBe(server.gatedInit)
    })
})
