import { Database } from 'bun:sqlite'
import { describe, expect, it } from 'bun:test'

import { BOARD, roomSetup } from '../../../testing/live-rooms-fixture.ts'
import {
    connect,
    GUEST,
    member,
    roomRequest,
    yClient,
} from '../../test/fake-room.ts'
import { LIVE_CLOSE } from '../protocol.ts'
import type { LiveUser } from './index.ts'

/**
 * The room object's collaborative docs (Yjs over SQLite): convergence,
 * read-only refusals, debounced persist, hibernation reloads, compaction,
 * size cap, edit re-checks and awareness. Over `fakeRoom` and `yClient`.
 */

type Setup = ReturnType<typeof roomSetup>

async function editor(
    { core, fake }: Pick<Setup, 'core' | 'fake'>,
    user: LiveUser,
    access: 'Editor' | 'Reader'
) {
    const socket = await connect({
        core,
        fake,
        request: roomRequest({ room: BOARD, user, doc: 'body', access }),
    })
    const client = yClient({ core, socket, field: 'body' })
    client.start()
    await client.pump()
    return { socket, client }
}

describe('live rooms: collaborative docs (Yjs)', () => {
    it("two clients converge; a reader's writes are refused; persist runs debounced and says `saved`", async () => {
        const t = roomSetup({ editors: new Set(['a', 'b']) })
        const watcher = await connect({
            core: t.core,
            fake: t.fake,
            request: roomRequest({ room: BOARD, user: GUEST }),
        })
        const a = await editor(
            t,
            member({ userId: 'a', name: 'Alice' }),
            'Editor'
        )
        const b = await editor(
            t,
            member({ userId: 'b', name: 'Bob' }),
            'Editor'
        )
        const r = await editor(t, GUEST, 'Reader')

        a.client.type(0, 'Alice-AAAA ')
        b.client.type(0, 'Bob-BBBB ')
        for (let i = 0; i < 3; i += 1) {
            await a.client.pump()
            await b.client.pump()
            await r.client.pump()
        }
        expect(a.client.text()).toBe(b.client.text())
        expect(r.client.text()).toBe(a.client.text())
        expect(a.client.text()).toContain('Alice-AAAA')
        expect(a.client.text()).toContain('Bob-BBBB')

        r.client.type(0, 'guest was here')
        await r.client.pump()
        await a.client.pump()
        expect(a.client.text()).not.toContain('guest')
        expect(r.client.denied).toEqual(['read-only'])

        // The first unsaved edit armed the alarm 1 s out (debounceMs).
        expect(t.fake.alarm).not.toBeNull()
        t.fake.advance(1000)
        await t.core.alarm()
        expect(t.calls.persisted).toHaveLength(1)
        expect(t.calls.persisted[0].text).toBe(a.client.text())
        expect(t.calls.persisted[0].room.id).toBe('board:b1')
        expect(watcher.json().at(-1)).toMatchObject({ t: 'saved', doc: 'body' })
    })

    it('reloads from SQLite after hibernation (a new core over the same storage); seed runs once', async () => {
        const db = new Database(':memory:')
        const first = roomSetup(
            { editors: new Set(['a']), seed: 'seeded ' },
            db
        )
        const a = await editor(
            first,
            member({ userId: 'a', name: 'Alice' }),
            'Editor'
        )
        expect(a.client.text()).toBe('seeded ')
        a.client.type(7, 'and edited')
        await a.client.pump()

        const second = roomSetup(
            { editors: new Set(['a']), seed: 'IGNORED' },
            db
        )
        const later = await editor(second, GUEST, 'Reader')
        expect(later.client.text()).toBe('seeded and edited')
    })

    it('compacts the update log and refuses writes past maxBytes', async () => {
        const t = roomSetup({ editors: new Set(['a']) })
        const a = await editor(
            t,
            member({ userId: 'a', name: 'Alice' }),
            'Editor'
        )
        for (let i = 0; i < 250; i += 1) {
            a.client.type(0, 'x')
            t.fake.advance(1000) // stay inside the token bucket
            await a.client.pump()
        }
        const rows = t.fake.db
            .query<{ n: number }, []>(
                'SELECT COUNT(*) AS n FROM live_doc_updates'
            )
            .get()
        expect(rows?.n).toBeLessThanOrEqual(201)
        a.client.type(0, 'y'.repeat(5000))
        await a.client.pump()
        expect(a.client.denied).toEqual(['doc-full'])
    })

    it("re-checks edit access on writes; a failed check closes the session's sockets (4403)", async () => {
        const editors = new Set(['a'])
        const t = roomSetup({ editors })
        const presence = await connect({
            core: t.core,
            fake: t.fake,
            request: roomRequest({
                room: BOARD,
                user: member({ userId: 'a', name: 'Alice' }),
            }),
        })
        const a = await editor(
            t,
            member({ userId: 'a', name: 'Alice' }),
            'Editor'
        )
        a.client.type(0, 'one')
        await a.client.pump()
        // Within 30 s of the Worker's check: no re-check.
        expect(t.calls.authorize).toHaveLength(0)

        editors.delete('a') // signed out / un-invited
        t.fake.advance(31_000)
        a.client.type(0, 'two')
        await a.client.pump()
        expect(t.calls.authorize).toEqual([['a', 'board:b1', 'edit']])
        expect(a.socket.closed?.code).toBe(LIVE_CLOSE.ACCESS_CHANGED)
        expect(presence.closed?.code).toBe(LIVE_CLOSE.ACCESS_CHANGED)
        expect(a.client.text()).toBe('twoone') // local only; the room kept "one"
        const reader = await editor(t, GUEST, 'Reader')
        expect(reader.client.text()).toBe('one')
    })

    it("relays awareness, and removes a closed socket's awareness for the others", async () => {
        const t = roomSetup({ editors: new Set(['a', 'b']) })
        const a = await editor(
            t,
            member({ userId: 'a', name: 'Alice' }),
            'Editor'
        )
        const b = await editor(
            t,
            member({ userId: 'b', name: 'Bob' }),
            'Editor'
        )
        a.client.announce({ name: 'Alice' })
        await a.client.pump()
        await b.client.pump()
        expect(
            b.client.awareness.getStates().get(a.client.doc.clientID)
        ).toEqual({ name: 'Alice' })
        a.socket.close()
        await t.core.close(a.socket, 1000)
        await b.client.pump()
        expect(b.client.awareness.getStates().has(a.client.doc.clientID)).toBe(
            false
        )
    })

    it('a failing persist keeps the doc due (the alarm retries)', async () => {
        const t = roomSetup({ editors: new Set(['a']), persistFails: true })
        const a = await editor(
            t,
            member({ userId: 'a', name: 'Alice' }),
            'Editor'
        )
        a.client.type(0, 'x')
        await a.client.pump()
        t.fake.advance(1000)
        await expect(t.core.alarm()).rejects.toThrow('D1 down')
        expect(t.calls.persisted).toHaveLength(0)
        const due = t.fake.db
            .query("SELECT key FROM live_meta WHERE key LIKE 'persist:%'")
            .all()
        expect(due).toHaveLength(1)
    })
})
