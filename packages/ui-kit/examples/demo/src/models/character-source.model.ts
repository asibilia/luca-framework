import { matchTag } from '@alecsibilia/ui-kit/logic'

/** The character every panel on `/` reads when nothing is broken. */
export const LINKED_CHARACTER_ID = 'voltar-main'

/**
 * Which character id the page's character query reads. `Broken` points at an
 * id the server does not know, so the query fails with `CharacterNotFound`
 * (a demo of in-place errors + Way 2 listeners). Each "Break again" bumps
 * `attempt`, giving a new unknown id (a same-tag change downstream).
 */
export type CharacterSource =
    | { readonly _tag: 'Linked'; readonly characterId: string }
    | {
          readonly _tag: 'Broken'
          readonly characterId: string
          readonly attempt: number
      }

export type CharacterSourceMsg =
    | { readonly _tag: 'BreakRequested' }
    | { readonly _tag: 'FixRequested' }

export const initialCharacterSource: CharacterSource = {
    _tag: 'Linked',
    characterId: LINKED_CHARACTER_ID,
}

export function brokenCharacterId(attempt: number): string {
    return `voltar-ghost-${attempt}`
}

export function updateCharacterSource(
    model: CharacterSource,
    msg: CharacterSourceMsg
): CharacterSource {
    return matchTag(msg, {
        BreakRequested: () => {
            const attempt = model._tag === 'Broken' ? model.attempt + 1 : 1
            return {
                _tag: 'Broken',
                attempt,
                characterId: brokenCharacterId(attempt),
            }
        },
        FixRequested: () => initialCharacterSource,
    })
}
