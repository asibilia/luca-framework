import { describe, expect, it } from 'bun:test'

import { presence, roomSaved, type RoomPresence } from './subscriptions.ts'

import {
    hubWithFakes,
    peer,
    presenceFrame,
    roomOnlyRunnerDeps,
    welcomeFrame,
} from '../../testing/live-client-fakes.ts'
import { TEST_ROOMS } from '../../testing/live-rooms-fixture.ts'
import { roomRef } from '../live/protocol.ts'
import { createSubscriptionRunner } from '../runtime/subscription-runner.ts'

/**
 * `presence({ room, toMessage })` and `roomSaved(...)`: room subscriptions ride
 * the page's shared room socket (the room hub) and turn its frames into a
 * model's Messages.
 */

describe('presence({ room, toMessage }) and roomSaved(...) ride the shared socket', () => {
    it("maps the room's frames to Messages; cursor frames never become Messages", () => {
        const { hub, sockets } = hubWithFakes()
        const sent: unknown[] = []
        const runner = createSubscriptionRunner<unknown>({
            send: (m) => sent.push(m),
            deps: roomOnlyRunnerDeps(hub),
        })
        const room = roomRef({ decl: TEST_ROOMS, type: 'board', key: 'x' })
        runner.update([
            presence({
                room,
                toMessage: (p: RoomPresence) => ({ _tag: 'Presence', p }),
            }),
            roomSaved({
                room,
                toMessage: (s) => ({ _tag: 'Saved', doc: s.doc }),
            }),
        ])
        expect(sockets.length).toBe(1)
        sockets[0].open()
        sockets[0].receive(welcomeFrame('me', 'Editor'))
        sockets[0].receive(presenceFrame([peer('me'), peer('you')]))
        sockets[0].receive('{"t":"cursors","c":[["you",10,20]]}')
        sockets[0].receive('{"t":"saved","doc":"body","at":5}')
        sockets[0].drop()
        expect(sent).toEqual([
            { _tag: 'Presence', p: { _tag: 'Connecting' } },
            {
                _tag: 'Presence',
                p: {
                    _tag: 'Here',
                    self: 'me',
                    peers: [peer('me'), peer('you')],
                    tabs: 2,
                    access: 'Editor',
                },
            },
            { _tag: 'Saved', doc: 'body' },
            { _tag: 'Presence', p: { _tag: 'Offline' } },
        ])
        runner.update([])
        expect(hub.paths()).toEqual([])
    })

    it('a late subscriber hears the current list at once', () => {
        const { hub, sockets } = hubWithFakes()
        const room = roomRef({ decl: TEST_ROOMS, type: 'lobby', key: 'home' })
        const held = hub.acquire(room.path)
        sockets[0].open()
        sockets[0].receive(welcomeFrame('me'))
        sockets[0].receive(presenceFrame([peer('me')]))
        const sent: RoomPresence[] = []
        const runner = createSubscriptionRunner<RoomPresence>({
            send: (m) => sent.push(m),
            deps: roomOnlyRunnerDeps(hub),
        })
        runner.update([presence({ room, toMessage: (p) => p })])
        expect(sent.map((p) => p._tag)).toEqual(['Here'])
        expect(sockets.length).toBe(1)
        runner.stop()
        held.release()
    })
})
