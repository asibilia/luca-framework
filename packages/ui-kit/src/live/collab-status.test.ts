import { describe, expect, it } from 'bun:test'

import { collabStatusOf } from './collab-status.ts'

describe('collab status (what the host model sees)', () => {
    it('only Synced Editors are Synced; Readers and refusals are ReadOnly; no welcome yet is Connecting', () => {
        expect(collabStatusOf('Synced', true, 'Editor', false)).toBe('Synced')
        expect(collabStatusOf('Synced', true, 'Reader', false)).toBe('ReadOnly')
        expect(collabStatusOf('Synced', true, 'Editor', true)).toBe('ReadOnly')
        expect(collabStatusOf('Synced', false, 'Editor', false)).toBe(
            'Connecting'
        )
        expect(collabStatusOf('Offline', true, 'Editor', false)).toBe('Offline')
    })
})
