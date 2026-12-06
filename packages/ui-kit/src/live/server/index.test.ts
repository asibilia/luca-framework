import { describe, expect, it } from 'bun:test'

import {
    TEST_ROOMS,
    testHooks,
    type HookCalls,
} from '../../../testing/live-rooms-fixture.ts'
import { GUEST } from '../../test/fake-room.ts'
import { declareLiveRooms } from '../protocol.ts'
import { createLiveRooms, liveRoomsEnv } from './index.ts'

/** Startup errors: a wrong wiring fails when the Worker loads, naming the fix. */

const WITH_LIMIT = declareLiveRooms({
    durableObject: {
        binding: 'LIVE_ROOM',
        className: 'LiveRoom',
        migrationTag: 'v1',
    },
    connectLimit: {
        binding: 'LIVE_CONNECT_LIMIT',
        namespaceId: '1',
        limit: 10,
        period: 60,
    },
    types: { lobby: {} },
})

describe('live rooms: startup errors', () => {
    it('hooks must cover the declaration exactly', () => {
        const calls: HookCalls = { authorize: [], persisted: [] }
        const { quiet: _quiet, ...missing } = testHooks(calls).types
        expect(() =>
            createLiveRooms({
                decl: TEST_ROOMS,
                hooks: {
                    resolveUser: async () => GUEST,
                    // @ts-expect-error: the `quiet` hooks are missing on purpose.
                    types: missing,
                },
            })
        ).toThrow(/no hooks for declared room type "quiet"/)
        expect(() =>
            createLiveRooms({
                decl: TEST_ROOMS,
                hooks: {
                    resolveUser: async () => GUEST,
                    types: {
                        ...testHooks(calls).types,
                        // @ts-expect-error: `extra` isn't a declared room type.
                        extra: { authorize: () => true },
                    },
                },
            })
        ).toThrow(/"extra", which declareLiveRooms doesn't declare/)
    })

    it('the Durable Object and the declared rate limit bindings must exist', () => {
        expect(() => liveRoomsEnv({ decl: WITH_LIMIT, env: {} })).toThrow(
            /no Durable Object binding `LIVE_ROOM`.*export `LiveRoom`/s
        )
        expect(() =>
            liveRoomsEnv({
                decl: WITH_LIMIT,
                env: {
                    LIVE_ROOM: { idFromName: () => 1, get: () => ({}) },
                },
            })
        ).toThrow(/rate limit binding `LIVE_CONNECT_LIMIT`/)
    })
})
