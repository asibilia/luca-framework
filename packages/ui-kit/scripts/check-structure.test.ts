import { describe, expect, it } from 'bun:test'

import { ALLOWED, layerOf, structureProblems } from './check-structure.ts'

describe('the kit structure check', () => {
    it('reads a file layer from its subpath folder; live, ui and elements split by subfolder', () => {
        expect(layerOf('logic/route-table.ts')).toBe('logic')
        expect(layerOf('live/protocol.ts')).toBe('live')
        expect(layerOf('live/server/room.ts')).toBe('live/server')
        expect(layerOf('ui/components/text.tsx')).toBe('ui/components')
        expect(layerOf('elements/editor/code-editor.tsx')).toBe(
            'elements/editor'
        )
    })

    it('keeps the pure layers off Solid and Effect, and the browser off the server', () => {
        expect(ALLOWED.logic).toEqual(['logic', 'live'])
        expect(ALLOWED.runtime).not.toContain('view')
        expect(ALLOWED.view).not.toContain('server')
        expect(ALLOWED.client).not.toContain('worker')
    })

    it('passes on the kit as it stands', () => {
        expect(structureProblems()).toEqual([])
    })
})
