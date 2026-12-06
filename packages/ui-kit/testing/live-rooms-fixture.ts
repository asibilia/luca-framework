/**
 * A small live rooms declaration and hooks for the kit's own tests (no app
 * tables): `lobby` (presence only), `board` (presence, cursors, a `body`
 * doc, at most 6 sockets) and `quiet` (cursors, no presence lists). Never
 * ships.
 */
import type { Database } from 'bun:sqlite'

import { declareLiveRooms } from '../src/live/protocol.ts'
import {
    createRoomCore,
    type DocSnapshot,
    type LiveRoomsHooks,
    type LiveUser,
    type RoomAction,
} from '../src/live/server/index.ts'
import { fakeRoom, GUEST } from '../src/test/fake-room.ts'

export const TEST_ROOMS = declareLiveRooms({
    durableObject: { binding: 'ROOMS', className: 'Room', migrationTag: 'v9' },
    types: {
        lobby: { presence: true },
        board: {
            presence: true,
            cursors: true,
            docs: ['body'],
            maxSockets: 6,
        },
        quiet: { presence: false, cursors: true },
    },
})

/** What the hooks were asked and did. */
export interface HookCalls {
    readonly authorize: [string, string, string][]
    readonly persisted: DocSnapshot[]
}

export interface HookOptions {
    /** Members who may edit (everyone may join). */
    readonly editors?: Set<string>
    /** The `body` doc's seed text. */
    readonly seed?: string
    /** `persist` throws. */
    readonly persistFails?: boolean
}

/** Hooks for `TEST_ROOMS`: anyone joins, `editors` edit, `body` persists after 1 s. */
export function testHooks(
    calls: HookCalls,
    options: HookOptions = {}
): LiveRoomsHooks<typeof TEST_ROOMS, unknown> {
    const authorize = (
        user: LiveUser,
        room: { readonly id: string },
        action: RoomAction
    ) => {
        calls.authorize.push([
            user._tag === 'Member' ? user.userId : 'guest',
            room.id,
            action,
        ])
        if (action === 'join') return true
        return (
            user._tag === 'Member' &&
            (options.editors?.has(user.userId) ?? false)
        )
    }
    return {
        resolveUser: async () => GUEST,
        types: {
            lobby: { authorize },
            quiet: { authorize },
            board: {
                authorize,
                docs: {
                    body: {
                        maxBytes: 4096,
                        seed: async () => options.seed,
                        persist: {
                            debounceMs: 1000,
                            run: async (snapshot) => {
                                if (options.persistFails)
                                    throw new Error('D1 down')
                                calls.persisted.push(snapshot)
                            },
                        },
                    },
                },
            },
        },
    }
}

/** A room core for `TEST_ROOMS` over a fake Durable Object state. */
export function roomSetup(options: HookOptions = {}, db?: Database) {
    const calls: HookCalls = { authorize: [], persisted: [] }
    const fake = fakeRoom(db)
    const core = createRoomCore({
        decl: TEST_ROOMS,
        hooks: testHooks(calls, options),
        state: fake.state,
        env: {},
        runtime: fake.runtime,
    })
    return { calls, fake, core }
}

export const BOARD = { type: 'board', key: 'b1' } as const
