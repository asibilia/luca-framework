import { describe, expect, it } from 'bun:test'
import * as decoding from 'lib0/decoding'
import * as encoding from 'lib0/encoding'
import * as awarenessProtocol from 'y-protocols/awareness'
import * as syncProtocol from 'y-protocols/sync'
import * as Y from 'yjs'

import {
    createDocProvider,
    PONG_TIMEOUT_MS,
    type DocConnection,
} from './doc-provider.ts'

import {
    fakeClientSocket,
    manualClock,
    type FakeClientSocket,
} from '../../../testing/live-client-fakes.ts'
import { LIVE_TIMING } from '../../live/protocol.ts'

/**
 * The collaborative doc provider: the y-websocket wire format, and no
 * traffic while idle or hidden. Fake sockets and a manual clock; real Yjs.
 */

const syncStep1Of = (doc: Y.Doc): Uint8Array => {
    const e = encoding.createEncoder()
    encoding.writeVarUint(e, 0)
    syncProtocol.writeSyncStep1(e, doc)
    return encoding.toUint8Array(e)
}

const syncStep2Of = (doc: Y.Doc): Uint8Array => {
    const e = encoding.createEncoder()
    encoding.writeVarUint(e, 0)
    syncProtocol.writeSyncStep2(e, doc)
    return encoding.toUint8Array(e)
}

const frameKind = (data: string | Uint8Array): string => {
    if (typeof data === 'string') return data
    const d = decoding.createDecoder(data)
    const type = decoding.readVarUint(d)
    if (type === 1) return 'awareness'
    if (type !== 0) return `type${type}`
    return ['step1', 'step2', 'update'][decoding.readVarUint(d)] ?? 'sync?'
}

function providerWithFakes(access: { write: boolean }) {
    const clock = manualClock()
    const sockets: FakeClientSocket[] = []
    let hidden = false
    const visibility = new Set<() => void>()
    const doc = new Y.Doc()
    const awareness = new awarenessProtocol.Awareness(doc)
    const connections: DocConnection[] = []
    const denied: string[] = []
    const provider = createDocProvider(
        {
            path: '/live/room/board/x/doc/body',
            doc,
            awareness,
            canWrite: () => access.write,
            onConnection: (c) => connections.push(c),
            onDenied: (r) => denied.push(r),
        },
        {
            openSocket: (path) => {
                const s = fakeClientSocket(path)
                sockets.push(s)
                return s
            },
            setTimeout: clock.setTimeout,
            clearTimeout: clock.clearTimeout,
            now: clock.now,
            random: () => 0,
            isHidden: () => hidden,
            onVisibility: (fn) => {
                visibility.add(fn)
                return () => visibility.delete(fn)
            },
            onOnline: () => () => {},
        }
    )
    const setHidden = (next: boolean) => {
        hidden = next
        for (const fn of visibility) fn()
    }
    const kinds = (i = sockets.length - 1) => sockets[i].sent.map(frameKind)
    const done = () => {
        provider.destroy()
        awareness.destroy()
    }
    return {
        clock,
        sockets,
        doc,
        awareness,
        provider,
        connections,
        denied,
        setHidden,
        kinds,
        done,
    }
}

describe('doc provider (y-websocket wire format, no idle traffic)', () => {
    it("syncs: our step 1 on open; an Editor answers the room's step 1; step 2 means Synced", () => {
        const t = providerWithFakes({ write: true })
        const room = new Y.Doc()
        room.getText('body').insert(0, 'hello')
        t.sockets[0].open()
        expect(t.kinds()).toEqual(['step1'])
        t.sockets[0].receive(syncStep1Of(room))
        expect(t.kinds()).toEqual(['step1', 'step2'])
        t.sockets[0].receive(syncStep2Of(room))
        expect(t.doc.getText('body').toString()).toBe('hello')
        expect(t.connections).toEqual(['Connecting', 'Synced'])
        t.doc.getText('body').insert(5, '!')
        expect(t.kinds().at(-1)).toBe('update')
        t.done()
    })

    it('a Reader never writes: no step 2 answer, no updates', () => {
        const t = providerWithFakes({ write: false })
        t.sockets[0].open()
        t.sockets[0].receive(syncStep1Of(new Y.Doc()))
        t.doc.getText('body').insert(0, 'x')
        expect(t.kinds()).toEqual(['step1'])
        t.done()
    })

    it('hidden: awareness cleared at once, socket closed after 30 s, reopened on show', () => {
        const t = providerWithFakes({ write: true })
        t.sockets[0].open()
        t.provider.setLocalState({ user: { name: 'Alice' } })
        expect(t.kinds().at(-1)).toBe('awareness')
        t.setHidden(true)
        expect(t.awareness.getLocalState()).toBeNull()
        // The removal went out.
        expect(t.kinds().filter((k) => k === 'awareness').length).toBe(2)
        t.clock.advance(LIVE_TIMING.DOC_HIDDEN_CLOSE_MS - 1)
        expect(t.sockets[0].closed).toBe(false)
        t.clock.advance(1)
        expect(t.sockets[0].closed).toBe(true)
        t.clock.advance(120_000)
        expect(t.sockets.length).toBe(1) // parked: no reconnect timer while hidden
        t.setHidden(false)
        expect(t.sockets.length).toBe(2)
        t.sockets[1].open()
        expect(t.awareness.getLocalState()).toEqual({ user: { name: 'Alice' } })
        expect(t.kinds()).toEqual(['step1', 'awareness'])
        t.done()
    })

    it('awareness renewals stop after 30 s without a local change', () => {
        const t = providerWithFakes({ write: true })
        t.sockets[0].open()
        t.provider.setLocalState({ user: { name: 'Alice' } })
        const before = t.kinds().length
        // A renewal (same state) while active: sent.
        t.clock.advance(15_000)
        t.awareness.setLocalState(t.awareness.getLocalState())
        expect(t.kinds().length).toBe(before + 1)
        // Idle past AWARENESS_IDLE_MS: renewals are dropped.
        t.clock.advance(LIVE_TIMING.AWARENESS_IDLE_MS)
        t.awareness.setLocalState(t.awareness.getLocalState())
        expect(t.kinds().length).toBe(before + 1)
        // A real change (caret moved) goes out at once and makes it active again.
        t.awareness.setLocalStateField('cursor', { anchor: 1 })
        expect(t.kinds().length).toBe(before + 2)
        t.done()
    })

    it('no pings while idle; an edit after a quiet spell pings, and a dead socket reconnects', () => {
        const t = providerWithFakes({ write: true })
        t.sockets[0].open()
        t.clock.advance(5 * 60_000)
        expect(t.kinds()).toEqual(['step1']) // idle: nothing at all
        t.doc.getText('body').insert(0, 'x')
        expect(t.kinds()).toEqual(['step1', 'update', 'ping'])
        t.clock.advance(PONG_TIMEOUT_MS)
        expect(t.sockets[0].closed).toBe(true)
        t.clock.advance(LIVE_TIMING.RECONNECT_MIN_MS)
        expect(t.sockets.length).toBe(2)
        // An answered ping keeps the socket.
        t.sockets[1].open()
        t.clock.advance(LIVE_TIMING.PING_MS)
        t.doc.getText('body').insert(0, 'y')
        t.sockets[1].receive('pong')
        t.clock.advance(PONG_TIMEOUT_MS)
        expect(t.sockets[1].closed).toBe(false)
        t.done()
    })

    it('4403 reconnects at once; a refusal is reported', () => {
        const t = providerWithFakes({ write: true })
        t.sockets[0].open()
        const e = encoding.createEncoder()
        encoding.writeVarUint(e, 2)
        encoding.writeVarUint(e, 0)
        encoding.writeVarString(e, 'read-only')
        t.sockets[0].receive(encoding.toUint8Array(e))
        expect(t.denied).toEqual(['read-only'])
        t.sockets[0].drop(4403)
        expect(t.clock.pending()[0]).toBe(0)
        t.clock.advance(0)
        expect(t.sockets.length).toBe(2)
        t.done()
    })

    it('two providers converge through a relaying room', () => {
        const room = new Y.Doc()
        const a = providerWithFakes({ write: true })
        const b = providerWithFakes({ write: true })
        // A minimal relay: apply each client's updates to the room doc and forward them to the other.
        const relay = (from: typeof a, to: typeof b) => {
            for (const data of from.sockets[0].sent.splice(0)) {
                if (typeof data === 'string') continue
                const d = decoding.createDecoder(data)
                if (decoding.readVarUint(d) !== 0) continue
                const reply = encoding.createEncoder()
                encoding.writeVarUint(reply, 0)
                syncProtocol.readSyncMessage(d, reply, room, 'room')
                to.sockets[0].receive(data)
            }
        }
        for (const t of [a, b]) {
            t.sockets[0].open()
            t.sockets[0].receive(syncStep1Of(room))
            t.sockets[0].receive(syncStep2Of(room))
        }
        a.doc.getText('body').insert(0, 'Alice ')
        b.doc.getText('body').insert(0, 'Bob ')
        relay(a, b)
        relay(b, a)
        expect(a.doc.getText('body').toString()).toBe(
            b.doc.getText('body').toString()
        )
        expect(room.getText('body').toString()).toBe(
            a.doc.getText('body').toString()
        )
        a.done()
        b.done()
    })
})
