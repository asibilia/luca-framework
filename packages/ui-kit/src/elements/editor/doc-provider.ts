/**
 * The kit's Yjs doc provider: one doc socket
 * (`/live/room/<type>/<key>/doc/<doc>`) speaking the y-websocket wire
 * format (sync 0, awareness 1, auth 2, query-awareness 3) that the room
 * object serves. Used by the collab part (`collab-text.tsx`); no Solid and
 * no DOM beyond `WebSocket` / `document.visibilityState` (injectable), so it
 * is unit-tested with a fake socket and real Yjs.
 *
 * Why not the stock `y-websocket` client: it closes and reconnects any
 * socket that received nothing for 30 s (a lone, idle editor: one Durable
 * Object request every 30 s for nothing), re-broadcasts awareness forever,
 * and knows nothing of hidden tabs or Readers. The client contract
 * (`packages/ui-kit/docs/ui-kit-live-rooms.md`, "Client") asks for:
 *
 * - **No idle traffic.** No liveness timer. A `ping` (auto-answered by the
 *   runtime without waking the room) is sent only when the viewer edits
 *   after `PING_MS` of silence from the server; no answer within
 *   `PONG_TIMEOUT_MS` means a dead socket, which reconnects. A lone idle
 *   editor sends nothing at all.
 * - **Awareness renewals stop when idle.** Real awareness changes (caret,
 *   selection, name) are sent at once; `Awareness`'s 15 s renewals are sent
 *   only within `AWARENESS_IDLE_MS` of the last local edit or selection
 *   change. Peers then drop this caret after their 30 s timeout.
 * - **Hidden tabs go quiet.** On hide, the local awareness is cleared at
 *   once (peers stop drawing this caret) and the socket closes after
 *   `DOC_HIDDEN_CLOSE_MS`. On show, it reconnects (sync step 1 catches up)
 *   and the awareness comes back.
 * - **Readers never write.** Without edit access the provider answers the
 *   room's sync step 1 with nothing and sends no updates (the room would
 *   refuse them anyway: `permission-denied`).
 * - Reconnects with the kit's jittered backoff; close code 4403 (access
 *   changed) reconnects at once.
 */
import * as decoding from 'lib0/decoding'
import * as encoding from 'lib0/encoding'
import * as authProtocol from 'y-protocols/auth'
import * as awarenessProtocol from 'y-protocols/awareness'
import * as syncProtocol from 'y-protocols/sync'
import type * as Y from 'yjs'

import { LIVE_CLOSE, LIVE_PING, LIVE_TIMING } from '../../live/protocol.ts'
import {
    jitteredDelay,
    socketUrl,
    STABLE_OPEN_MS,
} from '../../runtime/subscription-runner.ts'

const MSG_SYNC = 0
const MSG_AWARENESS = 1
const MSG_AUTH = 2
const MSG_QUERY_AWARENESS = 3

/** How long a `ping` may go unanswered before the socket counts as dead. */
export const PONG_TIMEOUT_MS = 10_000

/** The doc socket's state as the provider sees it. */
export type DocConnection = 'Connecting' | 'Synced' | 'Offline'

/** The slice of `WebSocket` the provider uses. */
export interface DocSocketLike {
    binaryType: string
    readonly readyState: number
    onopen: ((event: unknown) => void) | null
    onmessage: ((event: { readonly data: unknown }) => void) | null
    onclose: ((event: unknown) => void) | null
    onerror: ((event: unknown) => void) | null
    send(data: string | Uint8Array): void
    close(): void
}

export interface DocProviderDeps {
    readonly openSocket: (path: string) => DocSocketLike
    readonly setTimeout: (fn: () => void, ms: number) => unknown
    readonly clearTimeout: (handle: unknown) => void
    readonly now: () => number
    readonly random: () => number
    /** Whether the tab is hidden now. */
    readonly isHidden: () => boolean
    /** Visibility changes; returns an unsubscribe. */
    readonly onVisibility: (fn: () => void) => () => void
    /** Network came back (`online`); returns an unsubscribe. */
    readonly onOnline: (fn: () => void) => () => void
}

export interface DocProviderOptions {
    /** The doc socket path (`DocRef.path`). */
    readonly path: string
    readonly doc: Y.Doc
    readonly awareness: awarenessProtocol.Awareness
    /** Whether the viewer may write (Editor access, not refused). Read on every send. */
    readonly canWrite: () => boolean
    /** Connection changes (deduped). */
    readonly onConnection: (connection: DocConnection) => void
    /** The room refused a write (`read-only`, `doc-full`). */
    readonly onDenied?: (reason: string) => void
}

export interface DocProvider {
    /** Reconnect now (the viewer changed: a new identity at the room). */
    readonly reconnect: () => void
    /** The local awareness state to announce while visible (`null`: none). */
    readonly setLocalState: (state: Record<string, unknown> | null) => void
    readonly destroy: () => void
    /** Kit-internal counters (tests). */
    readonly stats: () => {
        readonly opened: number
        readonly sentFrames: number
        readonly pings: number
    }
}

const OPEN = 1

function browserDeps(): DocProviderDeps {
    return {
        openSocket: (path) =>
            new WebSocket(socketUrl(path)) as unknown as DocSocketLike,
        setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
        clearTimeout: (h) =>
            globalThis.clearTimeout(h as ReturnType<typeof setTimeout>),
        now: () => Date.now(),
        random: () => Math.random(),
        isHidden: () => document.visibilityState === 'hidden',
        onVisibility: (fn) => {
            document.addEventListener('visibilitychange', fn)
            return () => document.removeEventListener('visibilitychange', fn)
        },
        onOnline: (fn) => {
            window.addEventListener('online', fn)
            return () => window.removeEventListener('online', fn)
        },
    }
}

function closeCodeOf(event: unknown): number | undefined {
    const code = (event as { readonly code?: unknown } | null)?.code
    return typeof code === 'number' ? code : undefined
}

/**
 * Connects `doc` (and its `awareness`) to a room doc socket. Starts at
 * once (call it after hydration settles); `destroy()` ends it.
 *
 * @example
 * ```ts
 * const doc = new Y.Doc();
 * const awareness = new Awareness(doc);
 * const provider = createDocProvider({
 *   path: notes.path, doc, awareness,
 *   canWrite: () => access === "Editor",
 *   onConnection: (c) => console.log(c),
 * });
 * provider.setLocalState({ user: { name: "Alice", color: "#f80" } });
 * ```
 */
export function createDocProvider(
    options: DocProviderOptions,
    deps: DocProviderDeps = browserDeps()
): DocProvider {
    const { doc, awareness } = options
    let socket: DocSocketLike | undefined
    let destroyed = false
    /** Closed on purpose (hidden for long): reconnect on show, not on a timer. */
    let parked = false
    let synced = false
    let everSynced = false
    let connection: DocConnection | undefined
    let step: number = LIVE_TIMING.RECONNECT_MIN_MS
    let retry: unknown
    let stable: unknown
    let hiddenClose: unknown
    let pongWait: unknown
    let lastReceived = deps.now()
    let lastActivity = Number.NEGATIVE_INFINITY
    let awarenessChanged = false
    /** What to announce while visible; cleared from `awareness` when hidden. */
    let wanted: Record<string, unknown> | null = null
    let opened = 0
    let sentFrames = 0
    let pings = 0

    const report = (next: DocConnection) => {
        if (next === connection) return
        connection = next
        options.onConnection(next)
    }

    const isOpen = () => socket !== undefined && socket.readyState === OPEN

    const sendBinary = (bytes: Uint8Array) => {
        if (!socket || !isOpen()) return
        socket.send(bytes)
        sentFrames += 1
    }

    const frame = (write: (encoder: encoding.Encoder) => void): Uint8Array => {
        const encoder = encoding.createEncoder()
        write(encoder)
        return encoding.toUint8Array(encoder)
    }

    const sendOwnAwareness = () => {
        if (awareness.getLocalState() === null) return
        sendBinary(
            frame((e) => {
                encoding.writeVarUint(e, MSG_AWARENESS)
                encoding.writeVarUint8Array(
                    e,
                    awarenessProtocol.encodeAwarenessUpdate(awareness, [
                        doc.clientID,
                    ])
                )
            })
        )
    }

    const clearTimer = (handle: unknown) => {
        if (handle !== undefined) deps.clearTimeout(handle)
    }

    const removeRemoteAwareness = () => {
        const others = [...awareness.getStates().keys()].filter(
            (id) => id !== doc.clientID
        )
        if (others.length > 0)
            awarenessProtocol.removeAwarenessStates(awareness, others, provider)
    }

    /** Ping only when the viewer acts after a quiet spell: dead-socket detection without idle traffic. */
    const checkAlive = () => {
        if (!socket || !isOpen() || pongWait !== undefined) return
        if (deps.now() - lastReceived < LIVE_TIMING.PING_MS) return
        socket.send(LIVE_PING.request)
        pings += 1
        const ws = socket
        pongWait = deps.setTimeout(() => {
            pongWait = undefined
            if (socket === ws) {
                // Dead: drop it and reconnect like any other close.
                handleClose(ws, undefined)
            }
        }, PONG_TIMEOUT_MS)
    }

    const onMessage = (ws: DocSocketLike, data: unknown) => {
        if (socket !== ws || destroyed) return
        lastReceived = deps.now()
        clearTimer(pongWait)
        pongWait = undefined
        if (typeof data === 'string') return // `pong`
        const bytes =
            data instanceof Uint8Array
                ? data
                : new Uint8Array(data as ArrayBuffer)
        const decoder = decoding.createDecoder(bytes)
        const type = decoding.readVarUint(decoder)
        switch (type) {
            case MSG_SYNC: {
                const encoder = encoding.createEncoder()
                encoding.writeVarUint(encoder, MSG_SYNC)
                const syncType = syncProtocol.readSyncMessage(
                    decoder,
                    encoder,
                    doc,
                    provider
                )
                // A Reader answers the room's step 1 with nothing: it never writes.
                if (
                    syncType === syncProtocol.messageYjsSyncStep1 &&
                    options.canWrite() &&
                    encoding.length(encoder) > 1
                ) {
                    sendBinary(encoding.toUint8Array(encoder))
                }
                if (syncType === syncProtocol.messageYjsSyncStep2 && !synced) {
                    synced = true
                    everSynced = true
                    report('Synced')
                }
                return
            }
            case MSG_AWARENESS:
                awarenessProtocol.applyAwarenessUpdate(
                    awareness,
                    decoding.readVarUint8Array(decoder),
                    provider
                )
                return
            case MSG_AUTH:
                authProtocol.readAuthMessage(decoder, doc, (_doc, reason) =>
                    options.onDenied?.(reason)
                )
                return
            case MSG_QUERY_AWARENESS:
                // The room is stateless: each client answers for itself only.
                sendOwnAwareness()
                return
            default:
                return
        }
    }

    function handleClose(ws: DocSocketLike, event: unknown): void {
        if (socket !== ws) return
        socket = undefined
        ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null
        try {
            ws.close()
        } catch {
            // Already closed.
        }
        synced = false
        clearTimer(stable)
        clearTimer(pongWait)
        stable = pongWait = undefined
        removeRemoteAwareness()
        if (destroyed) return
        report(everSynced ? 'Offline' : 'Connecting')
        if (parked) return
        if (closeCodeOf(event) === LIVE_CLOSE.ACCESS_CHANGED) {
            step = LIVE_TIMING.RECONNECT_MIN_MS
            retry = deps.setTimeout(connect, 0)
            return
        }
        retry = deps.setTimeout(
            connect,
            jitteredDelay({ step, random: deps.random() })
        )
        step = Math.min(step * 2, LIVE_TIMING.RECONNECT_MAX_MS)
    }

    function connect(): void {
        retry = undefined
        if (destroyed || parked || socket) return
        if (!everSynced) report('Connecting')
        let ws: DocSocketLike
        try {
            ws = deps.openSocket(options.path)
        } catch (error) {
            console.error(`[collab] doc ${options.path} failed to open:`, error)
            retry = deps.setTimeout(
                connect,
                jitteredDelay({ step, random: deps.random() })
            )
            step = Math.min(step * 2, LIVE_TIMING.RECONNECT_MAX_MS)
            return
        }
        opened += 1
        ws.binaryType = 'arraybuffer'
        socket = ws
        lastReceived = deps.now()
        ws.onopen = () => {
            if (socket !== ws || destroyed) return
            stable = deps.setTimeout(() => {
                stable = undefined
                if (socket === ws) step = LIVE_TIMING.RECONNECT_MIN_MS
            }, STABLE_OPEN_MS)
            // Ask for what we miss (the room sends its own step 1; an Editor answers it with ours).
            sendBinary(
                frame((e) => {
                    encoding.writeVarUint(e, MSG_SYNC)
                    syncProtocol.writeSyncStep1(e, doc)
                })
            )
            sendOwnAwareness()
        }
        ws.onmessage = (event) => onMessage(ws, event.data)
        ws.onerror = () => {}
        ws.onclose = (event) => handleClose(ws, event)
    }

    const onDocUpdate = (update: Uint8Array, origin: unknown) => {
        if (origin === provider || destroyed) return
        lastActivity = deps.now()
        if (!options.canWrite()) return
        sendBinary(
            frame((e) => {
                encoding.writeVarUint(e, MSG_SYNC)
                syncProtocol.writeUpdate(e, update)
            })
        )
        checkAlive()
    }

    const onAwarenessChange = (_changes: unknown, origin: unknown) => {
        if (origin !== 'local') return
        awarenessChanged = true
        lastActivity = deps.now()
    }

    const onAwarenessUpdate = (
        changes: {
            readonly added: number[]
            readonly updated: number[]
            readonly removed: number[]
        },
        origin: unknown
    ) => {
        if (origin !== 'local') return
        const changed = awarenessChanged
        awarenessChanged = false
        // A renewal (same state, re-sent by `Awareness` every 15 s): only while active.
        if (
            !changed &&
            deps.now() - lastActivity >= LIVE_TIMING.AWARENESS_IDLE_MS
        )
            return
        const clients = [
            ...changes.added,
            ...changes.updated,
            ...changes.removed,
        ]
        sendBinary(
            frame((e) => {
                encoding.writeVarUint(e, MSG_AWARENESS)
                encoding.writeVarUint8Array(
                    e,
                    awarenessProtocol.encodeAwarenessUpdate(awareness, clients)
                )
            })
        )
    }

    const onVisibility = () => {
        if (destroyed) return
        if (deps.isHidden()) {
            if (awareness.getLocalState() !== null)
                awareness.setLocalState(null)
            clearTimer(hiddenClose)
            hiddenClose = deps.setTimeout(() => {
                hiddenClose = undefined
                if (!deps.isHidden() || !socket) return
                parked = true
                const ws = socket
                handleClose(ws, undefined)
            }, LIVE_TIMING.DOC_HIDDEN_CLOSE_MS)
            return
        }
        clearTimer(hiddenClose)
        hiddenClose = undefined
        if (wanted !== null) awareness.setLocalState(wanted)
        if (parked) {
            parked = false
            clearTimer(retry)
            step = LIVE_TIMING.RECONNECT_MIN_MS
            connect()
            return
        }
        checkAlive()
    }

    const onOnline = () => {
        if (destroyed || parked) return
        if (!socket) {
            clearTimer(retry)
            step = LIVE_TIMING.RECONNECT_MIN_MS
            connect()
            return
        }
        checkAlive()
    }

    const provider: DocProvider = {
        reconnect: () => {
            if (destroyed) return
            for (const handle of [retry, stable, pongWait]) clearTimer(handle)
            retry = stable = pongWait = undefined
            step = LIVE_TIMING.RECONNECT_MIN_MS
            const ws = socket
            if (ws) {
                socket = undefined
                ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null
                ws.close()
                synced = false
                removeRemoteAwareness()
            }
            if (!parked) connect()
        },
        setLocalState: (state) => {
            wanted = state
            if (!deps.isHidden()) awareness.setLocalState(state)
        },
        destroy: () => {
            if (destroyed) return
            // Tell peers this caret is gone while the socket is still open.
            if (awareness.getLocalState() !== null)
                awareness.setLocalState(null)
            destroyed = true
            for (const handle of [retry, stable, hiddenClose, pongWait])
                clearTimer(handle)
            doc.off('update', onDocUpdate)
            awareness.off('change', onAwarenessChange)
            awareness.off('update', onAwarenessUpdate)
            stopVisibility()
            stopOnline()
            const ws = socket
            socket = undefined
            if (ws) {
                ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null
                ws.close()
            }
        },
        stats: () => ({ opened, sentFrames, pings }),
    }

    // Start quiet: nothing to announce until the host says who we are.
    awareness.setLocalState(null)
    doc.on('update', onDocUpdate)
    awareness.on('change', onAwarenessChange)
    awareness.on('update', onAwarenessUpdate)
    const stopVisibility = deps.onVisibility(onVisibility)
    const stopOnline = deps.onOnline(onOnline)
    connect()
    // Opened in a background tab: the same 30 s grace as hiding it.
    if (deps.isHidden()) onVisibility()
    return provider
}
