import { declareLiveRooms, docRef, roomRef } from '../../live/index.ts'

/**
 * A small live rooms declaration for the kit's own tests: `page` rooms have
 * presence only; `board` rooms add live cursors and a `notes` doc.
 */
export const FIXTURE_ROOMS = declareLiveRooms({
    durableObject: {
        binding: 'LIVE_ROOM',
        className: 'LiveRoom',
        migrationTag: 'v1',
    },
    connectLimit: {
        binding: 'LIVE_CONNECT_LIMIT',
        namespaceId: '1001',
        limit: 60,
        period: 60,
    },
    types: {
        page: { presence: true },
        board: { presence: true, cursors: true, docs: ['notes'] },
    },
    d1Tables: ['sessions'],
})

/** Presence for a page, by route name. */
export function pageRoom(route: string) {
    return roomRef({ decl: FIXTURE_ROOMS, type: 'page', key: route })
}

/** A board's room (presence, cursors, notes). */
export function boardRoom(boardId: string) {
    return roomRef({ decl: FIXTURE_ROOMS, type: 'board', key: boardId })
}

/** A board's notes doc. */
export function boardNotesDoc(boardId: string) {
    return docRef({
        decl: FIXTURE_ROOMS,
        room: boardRoom(boardId),
        doc: 'notes',
    })
}
