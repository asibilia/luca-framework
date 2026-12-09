import { createRequire } from 'node:module'

import { Database } from 'bun:sqlite'
import type * as decodingMod from 'lib0/decoding'
import type * as encodingMod from 'lib0/encoding'
import type * as awarenessProtocolMod from 'y-protocols/awareness'
import type * as syncProtocolMod from 'y-protocols/sync'
import type * as yjsMod from 'yjs'

import {
    IDENTITY_HEADER,
    type LiveIdentity,
    type LiveUser,
    type RoomCore,
    type RoomRuntime,
    type RoomSocket,
    type RoomState,
} from '../live/server/index.ts'

/**
 * Fakes for the live room Durable Object: a `RoomState` whose SQLite is
 * real (bun:sqlite, so "reload after hibernation" is a new core over the
 * same database), hibernation-style sockets with attachments and tags, a
 * runtime with a manual clock and timers, and a tiny Yjs client speaking
 * the y-websocket message format.
 */

export interface FakeSocket extends RoomSocket {
    readonly sent: (string | Uint8Array)[]
    readonly tags: string[]
    closed: { code?: number; reason?: string } | undefined
    /** Text frames received, parsed as JSON. */
    readonly json: () => Record<string, unknown>[]
}

export function fakeSocket(): FakeSocket {
    let attachment: unknown = null
    const sent: (string | Uint8Array)[] = []
    const socket: FakeSocket = {
        sent,
        tags: [],
        closed: undefined,
        send: (message) => {
            if (socket.closed) throw new Error('closed')
            sent.push(
                typeof message === 'string'
                    ? message
                    : new Uint8Array(message as ArrayBuffer)
            )
        },
        close: (code, reason) => {
            socket.closed = { code, reason }
        },
        serializeAttachment: (value) => {
            const text = JSON.stringify(value)
            if (text.length > 2048)
                throw new Error(`attachment over 2 KB: ${text.length}`)
            attachment = JSON.parse(text)
        },
        deserializeAttachment: () => attachment,
        json: () =>
            sent
                .filter(
                    (m): m is string =>
                        typeof m === 'string' && m.startsWith('{')
                )
                .map((m) => JSON.parse(m)),
    }
    return socket
}

export interface FakeRoom {
    readonly state: RoomState
    readonly runtime: RoomRuntime
    readonly db: Database
    readonly sockets: FakeSocket[]
    alarm: number | null
    advance(ms: number): void
    /** Runs timers that are due. */
    tick(ms?: number): void
    /** Open sockets (closed ones are dropped, as workerd does). */
    live(): FakeSocket[]
    /** Rows written to storage tables so far (by name). */
    tables(): string[]
}

export function fakeRoom(db: Database = new Database(':memory:')): FakeRoom {
    const sockets: FakeSocket[] = []
    let now = Date.UTC(2026, 11, 5, 12, 0, 0)
    const timers: { at: number; fn: () => void }[] = []
    const room: FakeRoom = {
        db,
        sockets,
        alarm: null,
        state: {
            acceptWebSocket: (socket, tags) => {
                ;(socket as FakeSocket).tags.push(...(tags ?? []))
                sockets.push(socket as FakeSocket)
            },
            getWebSockets: (tag) =>
                sockets.filter(
                    (s) =>
                        !s.closed && (tag === undefined || s.tags.includes(tag))
                ),
            setWebSocketAutoResponse: () => {},
            storage: {
                sql: {
                    exec: (query, ...bindings) => {
                        const statement = db.query(query)
                        const rows =
                            /^\s*(SELECT|INSERT[\s\S]*RETURNING)/i.test(query)
                                ? (statement.all(
                                      ...(bindings as never[])
                                  ) as Record<string, unknown>[])
                                : (statement.run(...(bindings as never[])), [])
                        return { toArray: () => rows }
                    },
                },
                transactionSync: (fn) => db.transaction(fn)(),
                getAlarm: async () => room.alarm,
                setAlarm: async (at) => {
                    room.alarm = at
                },
                deleteAlarm: async () => {
                    room.alarm = null
                },
            },
        },
        runtime: {
            newPair: () => {
                const client = fakeSocket()
                const server = fakeSocket()
                return { client, server }
            },
            switchingProtocols: (client) =>
                Object.assign(new Response(null, { status: 200 }), {
                    socket: client,
                }) as Response,
            autoResponse: () => ({}),
            now: () => now,
            setTimeout: (fn, ms) => {
                timers.push({ at: now + ms, fn })
                return timers.length
            },
            randomId: () => crypto.randomUUID(),
        },
        advance: (ms) => {
            now += ms
        },
        tick: (ms = 0) => {
            now += ms
            const due = timers.filter((t) => t.at <= now)
            for (const t of due) timers.splice(timers.indexOf(t), 1)
            for (const t of due) t.fn()
        },
        live: () => sockets.filter((s) => !s.closed),
        tables: () =>
            (
                db
                    .query(
                        "SELECT name FROM sqlite_master WHERE type = 'table'"
                    )
                    .all() as { name: string }[]
            ).map((r) => r.name),
    }
    return room
}

let peerCounter = 0

/** A request as the Worker route forwards it to the room. */
export function roomRequest({
    room,
    user,
    doc,
    access,
}: {
    readonly room: { readonly type: string; readonly key: string }
    readonly user: LiveUser
    readonly doc?: string
    readonly access?: 'Editor' | 'Reader'
}): Request {
    peerCounter += 1
    const identity: LiveIdentity = {
        peer: `peer-${peerCounter}`,
        user,
        access: access ?? 'Reader',
        socket: doc === undefined ? { _tag: 'Room' } : { _tag: 'Doc', doc },
        room,
    }
    return new Request(`https://x/live/room/${room.type}/${room.key}`, {
        headers: { [IDENTITY_HEADER]: JSON.stringify(identity) },
    })
}

/** Connects through the core; returns the server-side socket (what the room holds). */
export async function connect({
    core,
    fake,
    request,
}: {
    readonly core: RoomCore
    readonly fake: FakeRoom
    readonly request: Request
}): Promise<FakeSocket> {
    const before = fake.sockets.length
    const response = await core.fetch(request)
    if (fake.sockets.length === before)
        throw new Error(`refused: ${response.status}`)
    return fake.sockets[fake.sockets.length - 1]!
}

export const member = ({
    userId,
    name,
    session = `sess-${userId}`,
}: {
    readonly userId: string
    readonly name: string
    readonly session?: string
}): LiveUser => ({
    _tag: 'Member',
    userId,
    name,
    session,
})
export const GUEST: LiveUser = { _tag: 'Guest' }

const loadModuleSync = createRequire(import.meta.url)

interface YjsPeers {
    readonly decoding: typeof decodingMod
    readonly encoding: typeof encodingMod
    readonly awarenessProtocol: typeof awarenessProtocolMod
    readonly syncProtocol: typeof syncProtocolMod
    readonly Y: typeof yjsMod
}

function loadYjsPeers(): YjsPeers {
    try {
        return {
            decoding: loadModuleSync('lib0/decoding'),
            encoding: loadModuleSync('lib0/encoding'),
            awarenessProtocol: loadModuleSync('y-protocols/awareness'),
            syncProtocol: loadModuleSync('y-protocols/sync'),
            Y: loadModuleSync('yjs'),
        }
    } catch (error) {
        throw new Error(
            'yClient requires the optional Yjs peer dependencies (`yjs`, `y-protocols`, `lib0`) to be installed.',
            { cause: error }
        )
    }
}

/**
 * A Yjs client over a fake doc socket, speaking y-websocket's format: it
 * answers the server's sync step 1, sends its own, forwards local updates,
 * and applies what the server sends. `pump()` delivers the server's frames.
 */
export function yClient({
    core,
    socket,
    field,
}: {
    readonly core: RoomCore
    readonly socket: FakeSocket
    readonly field: string
}) {
    const { decoding, encoding, awarenessProtocol, syncProtocol, Y } =
        loadYjsPeers()
    const doc = new Y.Doc()
    const awareness = new awarenessProtocol.Awareness(doc)
    let read = 0
    const pending: Promise<void>[] = []
    const send = (frame: Uint8Array) => {
        pending.push(
            core.message(
                socket,
                frame.buffer.slice(
                    frame.byteOffset,
                    frame.byteOffset + frame.byteLength
                ) as ArrayBuffer
            )
        )
    }
    doc.on('update', (update: Uint8Array, origin: unknown) => {
        if (origin === 'server') return
        const encoder = encoding.createEncoder()
        encoding.writeVarUint(encoder, 0)
        syncProtocol.writeUpdate(encoder, update)
        send(encoding.toUint8Array(encoder))
    })
    const client = {
        doc,
        awareness,
        text: () => doc.getText(field).toString(),
        type: (at: number, value: string) =>
            doc.getText(field).insert(at, value),
        denied: [] as string[],
        /** Sends sync step 1 (what a provider does on open). */
        start: () => {
            const encoder = encoding.createEncoder()
            encoding.writeVarUint(encoder, 0)
            syncProtocol.writeSyncStep1(encoder, doc)
            send(encoding.toUint8Array(encoder))
        },
        announce: (state: Record<string, unknown>) => {
            awareness.setLocalState(state)
            const encoder = encoding.createEncoder()
            encoding.writeVarUint(encoder, 1)
            encoding.writeVarUint8Array(
                encoder,
                awarenessProtocol.encodeAwarenessUpdate(awareness, [
                    doc.clientID,
                ])
            )
            send(encoding.toUint8Array(encoder))
        },
        /** Waits for in-flight sends, then applies every new server frame (repeat until quiet). */
        pump: async () => {
            for (let round = 0; round < 5; round += 1) {
                await Promise.all(pending.splice(0))
                const frames = socket.sent
                    .slice(read)
                    .filter((m): m is Uint8Array => typeof m !== 'string')
                read = socket.sent.length
                if (frames.length === 0 && pending.length === 0) return
                for (const frame of frames) {
                    const decoder = decoding.createDecoder(frame)
                    const type = decoding.readVarUint(decoder)
                    if (type === 0) {
                        const encoder = encoding.createEncoder()
                        encoding.writeVarUint(encoder, 0)
                        syncProtocol.readSyncMessage(
                            decoder,
                            encoder,
                            doc,
                            'server'
                        )
                        if (encoding.length(encoder) > 1)
                            send(encoding.toUint8Array(encoder))
                    } else if (type === 1) {
                        awarenessProtocol.applyAwarenessUpdate(
                            awareness,
                            decoding.readVarUint8Array(decoder),
                            'server'
                        )
                    } else if (type === 2) {
                        decoding.readVarUint(decoder)
                        client.denied.push(decoding.readVarString(decoder))
                    }
                }
            }
        },
    }
    return client
}
