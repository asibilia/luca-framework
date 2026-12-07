import { describe, expect, it } from 'bun:test'

import { serverStubs } from './worker-build.ts'

/** A plugin hook as a plain function (Vite hooks may be `{ handler }`). */
const hookOf = (hook: unknown): ((...args: unknown[]) => unknown) => {
    const fn =
        typeof hook === 'object' && hook !== null
            ? Reflect.get(hook, 'handler')
            : hook
    if (typeof fn !== 'function') throw new Error('no hook')
    return (...args: unknown[]) => Reflect.apply(fn, {}, args)
}

describe('server stubs in the Worker build', () => {
    it('replaces a browser task file with a stub that throws browser task loaded on the server', async () => {
        const plugin = serverStubs(undefined)
        const resolveId = hookOf(plugin.resolveId)
        const resolve = (source: string) => resolveId(source, undefined, {})
        const load = hookOf(plugin.load)
        const id = await resolve('./browser-tasks/armory-sim.task.lazy.ts')
        expect(typeof id).toBe('string')
        expect(String(await load(id))).toContain(
            'browser task loaded on the server'
        )
        expect(await resolve('./lib/architecture.lazy.ts')).toBeNull()
    })
})
