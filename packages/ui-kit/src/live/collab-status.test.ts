import { describe, expect, it } from 'bun:test'

import { collabStatusOf } from './collab-status.ts'

describe('collab status (what the host model sees)', () => {
    it('only Synced Editors are Synced; Readers and refusals are ReadOnly; no welcome yet is Connecting', () => {
        expect(
            collabStatusOf({
                connection: 'Synced',
                welcomed: true,
                access: 'Editor',
                refused: false,
            })
        ).toBe('Synced')
        expect(
            collabStatusOf({
                connection: 'Synced',
                welcomed: true,
                access: 'Reader',
                refused: false,
            })
        ).toBe('ReadOnly')
        expect(
            collabStatusOf({
                connection: 'Synced',
                welcomed: true,
                access: 'Editor',
                refused: true,
            })
        ).toBe('ReadOnly')
        expect(
            collabStatusOf({
                connection: 'Synced',
                welcomed: false,
                access: 'Editor',
                refused: false,
            })
        ).toBe('Connecting')
        expect(
            collabStatusOf({
                connection: 'Offline',
                welcomed: true,
                access: 'Editor',
                refused: false,
            })
        ).toBe('Offline')
    })
})
