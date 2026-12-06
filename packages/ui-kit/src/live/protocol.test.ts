import { describe, expect, it } from 'bun:test'

import {
    decodeCursor,
    docRef,
    docSocket,
    encodeCursor,
    parseLivePath,
    parseRoomFrame,
    roomRef,
    type CursorRoomRef,
} from './protocol.ts'

import { TEST_ROOMS } from '../../testing/live-rooms-fixture.ts'

/** The live room wire protocol: typed refs, paths and frames. */

describe('live rooms: refs and protocol', () => {
    it('typed refs: only declared room types and docs typecheck', () => {
        const board = roomRef({ decl: TEST_ROOMS, type: 'board', key: 'b-1' })
        expect(board).toEqual({
            type: 'board',
            key: 'b-1',
            id: 'board:b-1',
            path: '/live/room/board/b-1',
            cursors: true,
        })
        const lobby = roomRef({ decl: TEST_ROOMS, type: 'lobby', key: 'home' })
        expect(lobby.cursors).toBe(false)
        expect(docRef({ decl: TEST_ROOMS, room: board, doc: 'body' })).toEqual({
            room: board,
            doc: 'body',
            path: '/live/room/board/b-1/doc/body',
        })
        expect(
            docSocket({ decl: TEST_ROOMS, room: board, doc: 'body' })
        ).toEqual({
            serverPath: '/live/room/board/b-1/doc',
            roomname: 'body',
            path: '/live/room/board/b-1/doc/body',
        })
        // @ts-expect-error: "plan" isn't a room type of TEST_ROOMS.
        roomRef({ decl: TEST_ROOMS, type: 'plan', key: 'x' })
        // @ts-expect-error: lobby rooms have no docs.
        docSocket({ decl: TEST_ROOMS, room: lobby, doc: 'body' })
        // @ts-expect-error: board rooms have no "summary" doc.
        docSocket({ decl: TEST_ROOMS, room: board, doc: 'summary' })
        // @ts-expect-error: lobby rooms have no docs (docRef too).
        docRef({ decl: TEST_ROOMS, room: lobby, doc: 'body' })
        // Cursors are a room-type capability, carried as a literal type.
        const cursorRoom: CursorRoomRef = board
        // @ts-expect-error: lobby rooms don't declare cursors.
        const noCursors: CursorRoomRef = lobby
        expect(cursorRoom.cursors).toBe(true)
        // At run time the wrong assignment still carries the lobby's `false`.
        expect(String(noCursors.cursors)).toBe('false')
    })

    it('parses paths, cursor frames and server frames', () => {
        expect(parseLivePath('/live/feed')).toBeUndefined()
        expect(parseLivePath('/live/room/board/a-1')).toEqual({
            _tag: 'Room',
            type: 'board',
            key: 'a-1',
        })
        expect(parseLivePath('/live/room/board/a-1/doc/body')).toEqual({
            _tag: 'Doc',
            type: 'board',
            key: 'a-1',
            doc: 'body',
        })
        expect(parseLivePath('/live/room/board/a%2Fb')).toBe('Bad')
        expect(parseLivePath('/live/room/board/a/extra')).toBe('Bad')
        expect(parseLivePath('/live/room/BOARD/a')).toBe('Bad')
        expect(encodeCursor({ xFraction: 0.5, yPx: 120 })).toBe('c 5000 120')
        expect(encodeCursor({ xFraction: 1.2, yPx: 0 })).toBeUndefined()
        expect(decodeCursor('c 5000 120')).toEqual([5000, 120])
        expect(decodeCursor('l')).toBeNull()
        expect(decodeCursor('c 99999 1')).toBeUndefined()
        expect(decodeCursor(`c 1 ${'9'.repeat(30)}`)).toBeUndefined()
        expect(parseRoomFrame('{"t":"saved","doc":"body","at":1}')).toEqual({
            t: 'saved',
            doc: 'body',
            at: 1,
        })
        expect(parseRoomFrame('{"t":"cursors","c":[["p",1]]}')).toBeUndefined()
        expect(parseRoomFrame('pong')).toBeUndefined()
    })
})
