import { describe, expect, it } from 'bun:test'

import { createHydrationPass } from './hydration-pass.ts'

import { defineIslands } from '../logic/index.ts'
import { createKitScope } from '../runtime/query-scope.ts'
import { FIXTURE_ISLANDS } from '../view/fixtures/islands.ts'

/** Kit islands: the one hydration pass and page-model start. */
describe('island hydration pass (late hydration is impossible)', () => {
    it('hydrates once; a second pass throws (no late hydrate through the kit)', async () => {
        const scope = createKitScope()
        const pass = createHydrationPass({ scope, site: null })
        pass.hydrateAll([])
        expect(() => pass.hydrateAll([])).toThrow(/late hydration/)
        // No roots: the page counts as hydrated at once (page models may start).
        await new Promise((r) => setTimeout(r, 0))
        expect(scope.page.isHydrated()).toBe(true)
    })

    it('the island table fixes each island wake and name', () => {
        expect(
            Object.values(FIXTURE_ISLANDS).map((def) => [def.name, def.wake])
        ).toEqual([
            ['counter', 'load'],
            ['chart', 'interaction'],
            ['presence', 'load'],
            ['cursors', 'load'],
            ['notes', 'load'],
        ])
        const table = defineIslands({
            a: { wake: 'load', load: async () => ({ default: () => null }) },
            b: { wake: 'visible', load: async () => ({ default: () => null }) },
        })
        expect(table.a.name).toBe('a')
        expect(table.b.wake).toBe('visible')
    })
})

describe('page lifecycle (page models start after the pass)', () => {
    it('queues starts until markHydrated, then runs later ones on a microtask', async () => {
        const scope = createKitScope()
        const ran: string[] = []
        scope.page.afterHydration(() => ran.push('early'))
        expect(ran).toEqual([])
        scope.page.markHydrated()
        expect(ran).toEqual(['early'])
        scope.page.afterHydration(() => ran.push('late'))
        await Promise.resolve()
        expect(ran).toEqual(['early', 'late'])
    })
})
