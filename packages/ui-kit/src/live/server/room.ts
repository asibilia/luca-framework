/**
 * The room Durable Object's logic, as plain functions over structural
 * slices of the runtime (`RoomState`, `RoomRuntime`), so `bun test` runs it
 * with fakes. `createLiveRooms` wraps it in the class workerd constructs.
 *
 * Hibernation: every socket is accepted with the hibernation API, and all
 * that must survive an eviction lives in the socket's attachment
 * (identity, access, last auth check, awareness clocks) or SQLite (docs,
 * pending persists). Memory (loaded Y.Docs, pending cursors, rate buckets)
 * is a cache rebuilt lazily after a wake. Nothing here sets a timer while
 * the room is idle: the only timer is the 50 ms cursor flush, armed by a
 * cursor frame; the only alarm is a pending doc `persist`.
 *
 * Socket tags: `r` (room socket), `d:<doc>` (doc socket), `s:<session>`
 * (every socket of a signed-in session, to close them together).
 */
import type { LoadedDoc } from './doc-store.ts'
import { createRoomPresence } from './room-presence.ts'
import {
    type Attachment,
    DEFAULT_DOC_MAX_BYTES,
    DEFAULT_PERSIST_DEBOUNCE_MS,
    DEFAULT_RECHECK_EDIT_MS,
    MAX_AWARENESS_FRAME,
    MAX_DOC_FRAME,
    PERSIST_PREFIX,
    RATE,
    ROOM_META,
    ROOM_TAG,
    attachmentOf,
    closeSafe,
    deleteMeta,
    docTag,
    ensureTables,
    metaWithPrefix,
    parseIdentity,
    presenceIdOf,
    readMeta,
    sendSafe,
    sendableCode,
    sessionTag,
    take,
    writeMeta,
} from './room-sockets.ts'
import {
    type DocHooks,
    type LiveRoomsHooks,
    type RoomSocket,
    type RoomRuntime,
    type RoomState,
    type RoomTypeHooks,
} from './types.ts'

import { matchTag } from '../../logic/result.ts'
import { roomCapabilities, type AnyLiveRoomsDecl } from '../declaration.ts'
import {
    LIVE_CLOSE,
    roomIdOf,
    roomRef,
    type CursorEntry,
    type RoomRef,
    type RoomServerFrame,
} from '../protocol.ts'

export {
    DEFAULT_PERSIST_DEBOUNCE_MS,
    DEFAULT_RECHECK_EDIT_MS,
    MAX_AWARENESS_FRAME,
    MAX_DOC_FRAME,
    RATE,
} from './room-sockets.ts'

/** The room's handlers (what the Durable Object class forwards to). */
export interface RoomCore {
    fetch(request: Request): Promise<Response>
    message(socket: RoomSocket, data: string | ArrayBuffer): Promise<void>
    close(socket: RoomSocket, code: number): Promise<void>
    alarm(): Promise<void>
}

/**
 * One room object's logic.
 *
 * @param decl - the app's declaration (capabilities per type)
 * @param hooks - the app's hooks (authorize, doc seed / persist)
 * @param state - the object's `DurableObjectState` (or a fake)
 * @param env - the object's bindings, handed to hooks
 * @param runtime - workerd's socket pair, `101`, clock and timers (or fakes)
 */
export function createRoomCore<D extends AnyLiveRoomsDecl, Env>({
    decl,
    hooks,
    state,
    env,
    runtime,
}: {
    readonly decl: D
    readonly hooks: LiveRoomsHooks<D, Env>
    readonly state: RoomState
    readonly env: Env
    readonly runtime: RoomRuntime
}): RoomCore {
    const typeHooks = hooks.types as Readonly<
        Record<string, RoomTypeHooks<Env, string>>
    >
    const recheckMs = hooks.recheckEditMs ?? DEFAULT_RECHECK_EDIT_MS

    // Memory: a cache, rebuilt after each wake.
    const docs = new Map<string, Promise<LoadedDoc>>()
    const {
        movedPids,
        broadcastRoom,
        broadcastPresence,
        queueCursor,
        roomMessage,
        bucketOf,
    } = createRoomPresence({ state, runtime })
    const chains = new WeakMap<RoomSocket, Promise<void>>()
    const deniedOnce = new WeakSet<RoomSocket>()
    let tablesReady = false
    type DocStoreModule = typeof import('./doc-store.ts')
    let docStorePromise: Promise<DocStoreModule> | undefined

    const loadDocStore = (): Promise<DocStoreModule> => {
        docStorePromise ??= import('./doc-store.ts')
        return docStorePromise
    }

    const docHooksOf = (type: string, doc: string): DocHooks<Env> | undefined =>
        (
            typeHooks[type]?.docs as
                | Readonly<Record<string, DocHooks<Env>>>
                | undefined
        )?.[doc]

    const tables = () => {
        if (tablesReady) return
        ensureTables(state)
        tablesReady = true
    }

    // --- docs ----------------------------------------------------------------

    function refOf(type: string, key: string): RoomRef {
        return roomRef({ decl, type: type as never, key })
    }

    function loadDoc(
        type: string,
        key: string,
        doc: string
    ): Promise<LoadedDoc> {
        const existing = docs.get(doc)
        if (existing) return existing
        const loading = (async () => {
            const store = await loadDocStore()
            tables()
            const loaded = store.readDoc(state, doc)
            if (loaded.rows === 0) {
                const seed = docHooksOf(type, doc)?.seed
                const text = seed
                    ? await seed(refOf(type, key), { env, now: runtime.now() })
                    : undefined
                if (text) {
                    loaded.ydoc.getText(doc).insert(0, text)
                    store.appendUpdate(
                        state,
                        loaded,
                        doc,
                        store.Y.encodeStateAsUpdate(loaded.ydoc)
                    )
                }
            }
            loaded.ydoc.on('update', (update: Uint8Array, origin: unknown) => {
                onDocUpdate(store, type, key, doc, loaded, update, origin)
            })
            return loaded
        })()
        docs.set(doc, loading)
        loading.catch(() => docs.delete(doc))
        return loading
    }

    function onDocUpdate(
        store: DocStoreModule,
        type: string,
        key: string,
        doc: string,
        loaded: LoadedDoc,
        update: Uint8Array,
        origin: unknown
    ): void {
        store.appendUpdate(state, loaded, doc, update)
        const frame = store.updateFrame(update)
        for (const socket of state.getWebSockets(docTag(doc))) {
            if (socket !== origin) sendSafe(socket, frame)
        }
        store.maybeCompact(state, loaded, doc)
        const persist = docHooksOf(type, doc)?.persist
        if (persist)
            schedulePersist(
                doc,
                persist.debounceMs ?? DEFAULT_PERSIST_DEBOUNCE_MS
            )
    }

    /** Records a due time for the doc's persist (first unsaved edit wins) and arms the alarm. */
    function schedulePersist(doc: string, debounceMs: number): void {
        const metaKey = `${PERSIST_PREFIX}${doc}`
        if (readMeta(state, metaKey) !== undefined) return
        const due = runtime.now() + debounceMs
        writeMeta(state, metaKey, String(due))
        void state.storage.getAlarm().then((at) => {
            if (at === null || at > due) return state.storage.setAlarm(due)
        })
    }

    /** Re-runs `authorize(…, "edit")` when the last check is older than `recheckMs`. False closes the session's sockets. */
    async function stillEditor(
        socket: RoomSocket,
        att: Attachment
    ): Promise<boolean> {
        if (att.access !== 'Editor') return false
        const now = runtime.now()
        if (now - att.checkedAt < recheckMs) return true
        const type = typeHooks[att.type]
        const ok = type
            ? await type.authorize(att.user, refOf(att.type, att.key), 'edit', {
                  env,
                  now,
              })
            : false
        if (ok) {
            att.checkedAt = now
            socket.serializeAttachment(att)
            return true
        }
        revoke(socket, att)
        return false
    }

    /** Closes every socket of the session in this room (or just this one for a guest). */
    function revoke(socket: RoomSocket, att: Attachment): void {
        const targets =
            att.user._tag === 'Member'
                ? state.getWebSockets(sessionTag(att.user.session))
                : [socket]
        for (const target of targets)
            closeSafe(target, LIVE_CLOSE.ACCESS_CHANGED, 'access changed')
    }

    function deny(
        store: DocStoreModule,
        socket: RoomSocket,
        reason: string
    ): void {
        if (deniedOnce.has(socket)) return
        deniedOnce.add(socket)
        sendSafe(socket, store.permissionDeniedFrame(reason))
    }

    async function docMessage(
        socket: RoomSocket,
        att: Attachment,
        data: Uint8Array
    ): Promise<void> {
        const doc = att.doc
        if (doc === undefined) return
        const store = await loadDocStore()
        const frame = store.classifyDocFrame(data)
        return matchTag(frame, {
            SyncStep1: async () => {
                const loaded = await loadDoc(att.type, att.key, doc)
                const reply = store.applySync(loaded.ydoc, data, socket)
                if (reply) sendSafe(socket, reply)
            },
            SyncWrite: async () => {
                if (!(await stillEditor(socket, att))) {
                    deny(store, socket, 'read-only')
                    return
                }
                const loaded = await loadDoc(att.type, att.key, doc)
                const max =
                    docHooksOf(att.type, doc)?.maxBytes ?? DEFAULT_DOC_MAX_BYTES
                if (loaded.bytes + data.byteLength > max) {
                    deny(store, socket, 'doc-full')
                    return
                }
                const reply = store.applySync(loaded.ydoc, data, socket)
                if (reply) sendSafe(socket, reply)
            },
            Awareness: async (awareness) => {
                if (data.byteLength > MAX_AWARENESS_FRAME) return
                att.aw = store.trackAwareness(att.aw, awareness.update)
                socket.serializeAttachment(att)
                relay(socket, doc, data)
            },
            // Stateless server: ask the other clients to re-announce themselves.
            QueryAwareness: async () => relay(socket, doc, data),
            Unknown: async () => {},
        })
    }

    function relay(socket: RoomSocket, doc: string, data: Uint8Array): void {
        for (const other of state.getWebSockets(docTag(doc))) {
            if (other !== socket) sendSafe(other, data)
        }
    }

    // --- handlers ------------------------------------------------------------

    async function fetch(request: Request): Promise<Response> {
        const identity = parseIdentity(request)
        const caps = identity
            ? roomCapabilities({ decl, type: identity.room.type })
            : undefined
        if (!identity || !caps)
            return new Response('Bad room request', { status: 400 })
        const socketDoc =
            identity.socket._tag === 'Doc' ? identity.socket.doc : undefined
        if (socketDoc !== undefined && !caps.docs.includes(socketDoc)) {
            return new Response('No such doc', { status: 404 })
        }
        if (state.getWebSockets().length >= caps.maxSockets) {
            return new Response('Room is full', { status: 503 })
        }
        const { client, server } = runtime.newPair()
        const tags = [socketDoc === undefined ? ROOM_TAG : docTag(socketDoc)]
        if (identity.user._tag === 'Member')
            tags.push(sessionTag(identity.user.session))
        state.acceptWebSocket(server, tags)
        const att: Attachment = {
            peer: identity.peer,
            pid: presenceIdOf(identity.user, identity.peer),
            user: identity.user,
            access: identity.access,
            kind: socketDoc === undefined ? 'r' : 'd',
            ...(socketDoc === undefined ? {} : { doc: socketDoc }),
            type: identity.room.type,
            key: identity.room.key,
            checkedAt: runtime.now(),
        }
        server.serializeAttachment(att)

        if (socketDoc === undefined) {
            sendSafe(
                server,
                JSON.stringify({
                    t: 'welcome',
                    self: att.pid,
                    room: roomIdOf({ type: att.type, key: att.key }),
                    cursors: caps.cursors,
                    access: att.access,
                    docs: caps.docs,
                } satisfies RoomServerFrame)
            )
            broadcastPresence(caps)
        } else {
            tables()
            if (readMeta(state, ROOM_META) === undefined) {
                writeMeta(
                    state,
                    ROOM_META,
                    JSON.stringify({ type: att.type, key: att.key })
                )
            }
            const [store, loaded] = await Promise.all([
                loadDocStore(),
                loadDoc(att.type, att.key, socketDoc),
            ])
            sendSafe(server, store.syncStep1Frame(loaded.ydoc))
            // Ask the others to announce their awareness, so the newcomer sees carets now, not at the next renewal.
            const others = state
                .getWebSockets(docTag(socketDoc))
                .filter((s) => s !== server)
            if (others.length > 0) {
                const query = new Uint8Array([3])
                for (const other of others) sendSafe(other, query)
            }
        }
        return runtime.switchingProtocols(client)
    }

    async function message(
        socket: RoomSocket,
        data: string | ArrayBuffer
    ): Promise<void> {
        const att = attachmentOf(socket)
        if (!att) return
        const caps = roomCapabilities({ decl, type: att.type })
        if (!caps) return
        if (att.kind === 'r') {
            roomMessage(socket, att, caps, data)
            return
        }
        if (typeof data === 'string' || data.byteLength > MAX_DOC_FRAME) return
        if (!take(bucketOf(socket, RATE.DOC.burst), RATE.DOC, runtime.now()))
            return
        // One frame at a time per socket: an awaited auth re-check must not reorder its updates.
        const previous = chains.get(socket) ?? Promise.resolve()
        const next = previous.then(() =>
            docMessage(socket, att, new Uint8Array(data))
        )
        chains.set(
            socket,
            next.catch(() => {})
        )
        return next
    }

    async function close(socket: RoomSocket, code: number): Promise<void> {
        closeSafe(socket, sendableCode(code), '')
        const att = attachmentOf(socket)
        if (!att) return
        const caps = roomCapabilities({ decl, type: att.type })
        if (att.kind === 'r') {
            if (
                caps?.cursors &&
                movedPids.has(att.pid) &&
                !hasSameUserElsewhere(socket, att.pid)
            ) {
                movedPids.delete(att.pid)
                queueCursorIfAnyone([att.pid])
            }
            if (caps) broadcastPresence(caps, socket)
            return
        }
        if (att.aw && att.doc !== undefined) {
            const store = await loadDocStore()
            const removal = store.awarenessRemovalFrame(att.aw)
            if (removal) {
                for (const other of state.getWebSockets(docTag(att.doc))) {
                    if (other !== socket) sendSafe(other, removal)
                }
            }
        }
    }

    function hasSameUserElsewhere(socket: RoomSocket, pid: string): boolean {
        return state
            .getWebSockets(ROOM_TAG)
            .some((s) => s !== socket && attachmentOf(s)?.pid === pid)
    }

    function queueCursorIfAnyone(entry: CursorEntry): void {
        if (state.getWebSockets(ROOM_TAG).length > 1) queueCursor(entry)
    }

    /** Runs every due `persist`, then re-arms for the next one. A throw makes workerd retry the alarm. */
    async function alarm(): Promise<void> {
        tables()
        const roomJson = readMeta(state, ROOM_META)
        if (roomJson === undefined) return
        const room = JSON.parse(roomJson) as { type: string; key: string }
        const now = runtime.now()
        let nextDue: number | undefined
        for (const { key, value } of metaWithPrefix(state, PERSIST_PREFIX)) {
            const due = Number(value)
            const doc = key.slice(PERSIST_PREFIX.length)
            if (due > now) {
                nextDue = nextDue === undefined ? due : Math.min(nextDue, due)
                continue
            }
            const persist = docHooksOf(room.type, doc)?.persist
            if (persist) {
                const [store, loaded] = await Promise.all([
                    loadDocStore(),
                    loadDoc(room.type, room.key, doc),
                ])
                // Cleared before the hook runs: edits during the await schedule the next run.
                deleteMeta(state, key)
                try {
                    await persist.run(
                        {
                            room: refOf(room.type, room.key),
                            doc,
                            text: loaded.ydoc.getText(doc).toString(),
                            state: store.Y.encodeStateAsUpdate(loaded.ydoc),
                        },
                        { env, now }
                    )
                } catch (error) {
                    if (readMeta(state, key) === undefined)
                        writeMeta(state, key, String(now))
                    throw error
                }
                broadcastRoom({ t: 'saved', doc, at: runtime.now() })
            } else {
                deleteMeta(state, key)
            }
        }
        const remaining = metaWithPrefix(state, PERSIST_PREFIX).map((row) =>
            Number(row.value)
        )
        const soonest = Math.min(
            ...remaining,
            nextDue ?? Number.POSITIVE_INFINITY
        )
        if (Number.isFinite(soonest))
            await state.storage.setAlarm(Math.max(soonest, runtime.now() + 1))
    }

    return { fetch, message, close, alarm }
}
