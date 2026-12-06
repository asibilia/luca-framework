import { describe, expect, it } from 'bun:test'

import { BOARD, roomSetup } from '../../../testing/live-rooms-fixture.ts'
import { connect, GUEST, member, roomRequest } from '../../test/fake-room.ts'

/** The room object's presence lists and cursor fan-out, over `fakeRoom`. */

const LOBBY = { type: 'lobby', key: 'l' } as const

/** The `c` points of a socket's last `cursors` frame. */
const lastCursors = (frames: Record<string, unknown>[]) => {
    const last = frames.at(-1)
    return last?.t === 'cursors' ? last.c : undefined
}

describe('live rooms: presence', () => {
    it('join / leave broadcasts the whole list; members dedupe across tabs, guests count per tab', async () => {
        const { fake, core } = roomSetup()
        const alice1 = await connect({
            core,
            fake,
            request: roomRequest({
                room: LOBBY,
                user: member({ userId: 'a', name: 'Alice' }),
            }),
        })
        expect(alice1.json()[0]).toMatchObject({
            t: 'welcome',
            room: 'lobby:l',
            cursors: false,
            access: 'Reader',
        })
        const alice2 = await connect({
            core,
            fake,
            request: roomRequest({
                room: LOBBY,
                user: member({ userId: 'a', name: 'Alice' }),
            }),
        })
        const guest1 = await connect({
            core,
            fake,
            request: roomRequest({ room: LOBBY, user: GUEST }),
        })
        await connect({
            core,
            fake,
            request: roomRequest({ room: LOBBY, user: GUEST }),
        })
        expect(alice1.json().at(-1)).toMatchObject({ t: 'presence', tabs: 4 })
        const names = (frame: Record<string, unknown> | undefined) =>
            Array.isArray(frame?.peers)
                ? frame.peers.map((p: { name: string }) => p.name).toSorted()
                : []
        expect(names(alice1.json().at(-1))).toEqual(['Alice', 'Guest', 'Guest'])
        // Both of Alice's tabs share one presence id.
        expect(alice1.json()[0].self).toBe(alice2.json()[0].self)

        guest1.close()
        await core.close(guest1, 1001)
        const after = alice2.json().at(-1)
        expect(after).toMatchObject({ t: 'presence', tabs: 3 })
        expect(names(after)).toHaveLength(2)
    })

    it('presence-only rooms write nothing to storage; presence: false sends no lists', async () => {
        const { fake, core } = roomSetup()
        await connect({
            core,
            fake,
            request: roomRequest({ room: LOBBY, user: GUEST }),
        })
        expect(fake.tables()).toEqual([])
        const q = roomSetup()
        const quiet = { type: 'quiet', key: 'q' }
        const s = await connect({
            core: q.core,
            fake: q.fake,
            request: roomRequest({ room: quiet, user: GUEST }),
        })
        await connect({
            core: q.core,
            fake: q.fake,
            request: roomRequest({ room: quiet, user: GUEST }),
        })
        expect(s.json().map((f) => f.t)).toEqual(['welcome'])
    })

    it("refuses past the type's socket cap (503)", async () => {
        const { fake, core } = roomSetup()
        for (let i = 0; i < 6; i += 1)
            await connect({
                core,
                fake,
                request: roomRequest({ room: BOARD, user: GUEST }),
            })
        const full = await core.fetch(roomRequest({ room: BOARD, user: GUEST }))
        expect(full.status).toBe(503)
    })
})

describe('live rooms: cursors', () => {
    it('batches fan-out every 50 ms, never echoes, sends nothing when alone', async () => {
        const { fake, core } = roomSetup()
        const a = await connect({
            core,
            fake,
            request: roomRequest({
                room: BOARD,
                user: member({ userId: 'a', name: 'Alice' }),
            }),
        })
        // Alone: dropped, no timer.
        await core.message(a, 'c 100 10')
        fake.tick(100)
        expect(a.json().filter((f) => f.t === 'cursors')).toHaveLength(0)

        const b = await connect({
            core,
            fake,
            request: roomRequest({
                room: BOARD,
                user: member({ userId: 'b', name: 'Bob' }),
            }),
        })
        const aId = a.json()[0].self
        for (let i = 0; i < 8; i += 1) {
            await core.message(a, `c ${100 + i} 10`)
            fake.tick(15)
        }
        fake.tick(100)
        const frames = b.json().filter((f) => f.t === 'cursors')
        // 8 moves over ~120 ms: 2 or 3 batched frames, each with only the latest point.
        expect(frames.length).toBeGreaterThanOrEqual(2)
        expect(frames.length).toBeLessThanOrEqual(3)
        expect(lastCursors(frames)).toEqual([[aId, 107, 10]])
        expect(a.json().filter((f) => f.t === 'cursors')).toHaveLength(0)

        // Leave (tab hidden) and junk.
        await core.message(a, 'l')
        await core.message(a, 'c nope')
        fake.tick(60)
        expect(lastCursors(b.json())).toEqual([[aId]])
    })

    it('drops cursors past the per-socket token bucket, and in rooms without cursors', async () => {
        const { fake, core } = roomSetup()
        const a = await connect({
            core,
            fake,
            request: roomRequest({
                room: BOARD,
                user: member({ userId: 'a', name: 'Alice' }),
            }),
        })
        const b = await connect({
            core,
            fake,
            request: roomRequest({
                room: BOARD,
                user: member({ userId: 'b', name: 'Bob' }),
            }),
        })
        for (let i = 0; i < 200; i += 1) await core.message(a, `c ${i} 1`)
        fake.tick(60)
        expect(b.json().filter((f) => f.t === 'cursors')).toHaveLength(1)
        // 40 accepted (the burst), the rest dropped: the last point is #39.
        expect(lastCursors(b.json())).toEqual([[a.json()[0].self, 39, 1]])

        const lobby = roomSetup()
        const x = await connect({
            core: lobby.core,
            fake: lobby.fake,
            request: roomRequest({ room: LOBBY, user: GUEST }),
        })
        const y = await connect({
            core: lobby.core,
            fake: lobby.fake,
            request: roomRequest({ room: LOBBY, user: GUEST }),
        })
        await lobby.core.message(x, 'c 1 1')
        lobby.fake.tick(60)
        expect(y.json().filter((f) => f.t === 'cursors')).toHaveLength(0)
    })
})
