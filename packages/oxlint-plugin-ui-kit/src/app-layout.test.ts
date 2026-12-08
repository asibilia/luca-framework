import { describe, expect, it } from 'bun:test'

import { TABLES, locate } from './app-layout.js'

describe('app layout: root tables', () => {
    it('src/security.ts is a root table, so layer-placement accepts it', () => {
        expect(TABLES.has('security')).toBe(true)
        expect(locate('/app/src/security.ts')).toMatchObject({
            area: 'src',
            layer: 'table',
            name: 'security',
        })
    })
})
