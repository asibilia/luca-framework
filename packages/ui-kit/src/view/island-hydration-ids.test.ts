import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * Island roots and page models must allocate the same owner ids on the
 * server (`<Hydration id>` + `IslandBody`) and in the browser
 * (`hydrate(..., { renderId })` + `IslandBody`), or the island misses its
 * server DOM. Runs island-hydration-ids.probe.ts (beside this file) under both
 * Solid builds.
 */
function runProbe(conditions: readonly string[]): Record<string, string> {
    const proc = Bun.spawnSync(
        [
            'bun',
            ...conditions,
            join(import.meta.dir, 'island-hydration-ids.probe.ts'),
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

describe('island roots + page models: hydration ids (server vs client build)', () => {
    const server = runProbe([])
    const client = runProbe(['--conditions=browser'])

    it('runs each probe under the intended build', () => {
        expect(server.build).toBe('server')
        expect(client.build).toBe('client')
    })

    for (const key of [
        'createdInner',
        'createdAfter',
        'foundInner',
        'foundAfter',
        'twoInner',
        'twoAfter',
    ]) {
        it(`allocates the same ids on both sides (${key})`, () => {
            expect(client[key]).toBeDefined()
            expect(client[key]).toBe(server[key])
        })
    }

    it("ids live in the island's namespace (its root id)", () => {
        expect(server.createdInner?.startsWith('i3_')).toBe(true)
    })

    it('a page model costs the island no ids, whichever island creates it', () => {
        // Created by this island vs already created (by another island, or by
        // the static page on the server): same ids.
        expect(server.createdInner).toBe(server.foundInner)
        expect(server.createdAfter).toBe(server.foundAfter)
        expect(client.createdInner).toBe(client.foundInner)
        expect(server.twoInner).toBe(server.createdInner)
    })

    it('detects drift: a shared model created under the asking island shifts its ids (the bug class)', () => {
        expect(server.attachedCreatedInner).not.toBe(server.attachedFoundInner)
    })
})
