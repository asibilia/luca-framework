import { story } from '@alecsibilia/ui-kit/test'
import { describe, expect, it } from 'bun:test'

import {
    initialCharacterSource,
    LINKED_CHARACTER_ID,
    updateCharacterSource,
} from './character-source.model.ts'

describe('character-source.model (Break / Fix control)', () => {
    it('breaks to unknown ids, bumps the id on Break again, and fixes back to the linked character', () => {
        story(updateCharacterSource, initialCharacterSource)
            .expectModel((m) =>
                expect(m).toEqual({
                    _tag: 'Linked',
                    characterId: LINKED_CHARACTER_ID,
                })
            )
            .send({ _tag: 'BreakRequested' })
            .expectModel((m) =>
                expect(m).toEqual({
                    _tag: 'Broken',
                    attempt: 1,
                    characterId: 'voltar-ghost-1',
                })
            )
            .send({ _tag: 'BreakRequested' })
            .expectModel((m) =>
                expect(m).toEqual({
                    _tag: 'Broken',
                    attempt: 2,
                    characterId: 'voltar-ghost-2',
                })
            )
            .send({ _tag: 'FixRequested' })
            .expectModel((m) => expect(m).toBe(initialCharacterSource))
    })
})
