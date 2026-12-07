import {
    jitteredDelay,
    socketUrl,
    STABLE_OPEN_MS,
    type SocketLike,
} from './subscription-runner.ts'

/**
 * A page's live room connections: one WebSocket per room per page, shared
 * and ref-counted by every part that uses the room (`presence(...)` and
 * `roomSaved(...)` subscriptions in any model, `<LiveCursors>`, the collab
 * part). No Solid and no DOM beyond `WebSocket` / `BroadcastChannel`
 * (injectable), so it is unit-tested with fake sockets.
 *
 * Lives on the page's `KitScope` (`scope.rooms()`), created on first use in
 * the browser only; never on the server. Client contract:
 * `packages/ui-kit/docs/ui-kit-live-rooms.md` ("Client").
 *
 * - `acquire(path)` returns a handle. The first handle for a path opens its
 *   socket; the last `release()` closes it.
 * - Frames are parsed once (`parseRoomFrame`) and fanned out to every
 *   listener. The latest `welcome` and `presence` frames are kept for late
 *   listeners (`handle.welcome()`, `handle.presence()`).
 * - Reconnects with the kit's jittered backoff (1 s to 30 s, reset after
 *   10 s open). Close code 4403 (access changed) reconnects at once.
 * - `viewerChanged()` (sign-in, sign-out, rename: a mutation declared with
 *   `changesAccess: true`) closes and reopens every room socket at once, so
 *   rooms see the new identity, and tells this origin's other tabs to do
 *   the same (`BroadcastChannel`).
 */
import {
    LIVE_CLOSE,
    LIVE_TIMING,
    parseRoomFrame,
    type RoomServerFrame,
} from '../live/protocol.ts'

/** Connection state of a room socket (what `onStatus` reports). */
export type RoomStatus = 'Connecting' | 'Open' | 'Closed'

export type WelcomeFrame = Extract<RoomServerFrame, { readonly t: 'welcome' }>
export type PresenceFrame = Extract<RoomServerFrame, { readonly t: 'presence' }>

/** The slice of `WebSocket` the hub uses. */
export interface RoomSocketLike extends SocketLike {
    readonly readyState: number
    send(data: string): void
}

/** The slice of `BroadcastChannel` the hub uses (cross-tab viewer changes). */
export interface ViewerChannelLike {
    onmessage: ((event: { readonly data: unknown }) => void) | null
    postMessage(message: unknown): void
    close(): void
}

export interface RoomHubDeps {
    readonly openSocket: (path: string) => RoomSocketLike
    readonly setTimeout: (fn: () => void, ms: number) => unknown
    readonly clearTimeout: (handle: unknown) => void
    /** `[0, 1)`; reconnect jitter. */
    readonly random: () => number
    /** Cross-tab viewer-change channel, or `undefined` where there is none. */
    readonly viewerChannel?: () => ViewerChannelLike | undefined
}

/** One user of one room socket. */
export interface RoomHandle {
    /** Every parsed server frame. Returns an unsubscribe. */
    readonly onFrame: (fn: (frame: RoomServerFrame) => void) => () => void
    /** Connection changes; called at once with the current status. Returns an unsubscribe. */
    readonly onStatus: (fn: (status: RoomStatus) => void) => () => void
    /** Sends if the socket is open, else drops it (room frames are ephemeral). */
    readonly send: (text: string) => boolean
    /** The latest `welcome` of the current connection. */
    readonly welcome: () => WelcomeFrame | undefined
    /** The latest `presence` of the current connection. */
    readonly presence: () => PresenceFrame | undefined
    /** Drops this handle (idempotent); the last one closes the socket. */
    readonly release: () => void
}

export interface RoomHub {
    readonly acquire: (path: string) => RoomHandle
    /**
     * Parks instead of closing: while held, a room whose last handle is
     * released keeps its socket (and its latest `welcome` / `presence`), so a
     * new `acquire` of the same path picks it up with no reconnect. The
     * returned release ends this hold (idempotent); once no hold is left,
     * parked rooms nobody re-acquired are closed. Used by the kit's client
     * navigation across a page swap.
     */
    readonly hold: () => () => void
    /** The viewer changed in this tab: reopen every room now and tell the other tabs. */
    readonly viewerChanged: () => void
    /** Open room paths (tests, debugging). */
    readonly paths: () => readonly string[]
    /** Closes everything (tests; a page never needs it). */
    readonly dispose: () => void
}

/** The `BroadcastChannel` name the kit uses for viewer changes. */
export const VIEWER_CHANNEL = 'our-kit:viewer'
const VIEWER_MESSAGE = 'changed'
const OPEN = 1

interface Room {
    refs: number
    socket: RoomSocketLike | undefined
    status: RoomStatus
    welcome: WelcomeFrame | undefined
    presence: PresenceFrame | undefined
    readonly frames: Set<(frame: RoomServerFrame) => void>
    readonly statuses: Set<(status: RoomStatus) => void>
    /** Reconnect now (viewer change, 4403). */
    reopen: () => void
    stop: () => void
}

function openViewerChannel(): ViewerChannelLike | undefined {
    if (typeof BroadcastChannel === 'undefined') return undefined
    try {
        return new BroadcastChannel(
            VIEWER_CHANNEL
        ) as unknown as ViewerChannelLike
    } catch {
        return undefined
    }
}

function browserDeps(): RoomHubDeps {
    return {
        openSocket: (path) =>
            new WebSocket(socketUrl(path)) as unknown as RoomSocketLike,
        setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
        clearTimeout: (h) =>
            globalThis.clearTimeout(h as ReturnType<typeof setTimeout>),
        random: () => Math.random(),
        viewerChannel: openViewerChannel,
    }
}

function closeCodeOf(event: unknown): number | undefined {
    const code = (event as { readonly code?: unknown } | null)?.code
    return typeof code === 'number' ? code : undefined
}

/**
 * Tells this origin's other tabs that the viewer changed, without a hub
 * (a page with no room open still announces a sign-out). Kit-internal.
 */
export function announceViewerChange(
    channel: () => ViewerChannelLike | undefined = openViewerChannel
): void {
    const ch = channel()
    if (!ch) return
    try {
        ch.postMessage(VIEWER_MESSAGE)
    } finally {
        ch.close()
    }
}

/**
 * Creates a page's room hub (see the module comment).
 *
 * @example
 * ```ts
 * const hub = createRoomHub();
 * const room = hub.acquire("/live/room/plan/voltar-main");
 * room.onFrame((frame) => frame.t === "presence" && console.log(frame.tabs));
 * room.release(); // the last release closes the socket
 * ```
 */
export function createRoomHub(deps: RoomHubDeps = browserDeps()): RoomHub {
    const rooms = new Map<string, Room>()
    let channel: ViewerChannelLike | undefined
    let holds = 0

    /** Closes a room nobody uses (unless a hold parks it). */
    const closeIfUnused = (path: string, room: Room) => {
        if (room.refs > 0 || holds > 0 || rooms.get(path) !== room) return
        rooms.delete(path)
        room.stop()
    }

    const reopenAll = () => {
        for (const room of rooms.values()) room.reopen()
    }

    const listenForViewer = () => {
        if (channel || !deps.viewerChannel) return
        channel = deps.viewerChannel()
        if (channel) {
            channel.onmessage = (event) => {
                if (event.data === VIEWER_MESSAGE) reopenAll()
            }
        }
    }

    const open = (path: string, room: Room): void => {
        let stopped = false
        let retry: unknown
        let stable: unknown
        let step: number = LIVE_TIMING.RECONNECT_MIN_MS

        const setStatus = (status: RoomStatus) => {
            room.status = status
            for (const fn of [...room.statuses]) fn(status)
        }
        const clearTimers = () => {
            if (retry !== undefined) deps.clearTimeout(retry)
            if (stable !== undefined) deps.clearTimeout(stable)
            retry = undefined
            stable = undefined
        }
        const dropSocket = () => {
            const ws = room.socket
            room.socket = undefined
            room.welcome = undefined
            room.presence = undefined
            if (ws) {
                ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null
                try {
                    ws.close()
                } catch {
                    // Already closing.
                }
            }
        }
        const schedule = (delay: number) => {
            if (stopped) return
            retry = deps.setTimeout(connect, delay)
        }
        const backoff = () => {
            schedule(jitteredDelay({ step, random: deps.random() }))
            step = Math.min(step * 2, LIVE_TIMING.RECONNECT_MAX_MS)
        }
        function connect(): void {
            retry = undefined
            if (stopped) return
            setStatus('Connecting')
            let ws: RoomSocketLike
            try {
                ws = deps.openSocket(path)
            } catch (error) {
                console.error(`[live] room ${path} failed to open:`, error)
                backoff()
                return
            }
            room.socket = ws
            ws.onopen = () => {
                if (room.socket !== ws || stopped) return
                stable = deps.setTimeout(() => {
                    stable = undefined
                    if (room.socket === ws) step = LIVE_TIMING.RECONNECT_MIN_MS
                }, STABLE_OPEN_MS)
                setStatus('Open')
            }
            ws.onmessage = (event) => {
                if (room.socket !== ws || stopped) return
                const frame = parseRoomFrame(event.data)
                if (!frame) return
                if (frame.t === 'welcome') room.welcome = frame
                else if (frame.t === 'presence') room.presence = frame
                for (const fn of [...room.frames]) fn(frame)
            }
            ws.onerror = () => {}
            ws.onclose = (event) => {
                if (room.socket !== ws || stopped) return
                room.socket = undefined
                room.welcome = undefined
                room.presence = undefined
                clearTimers()
                setStatus('Closed')
                if (closeCodeOf(event) === LIVE_CLOSE.ACCESS_CHANGED) {
                    // Access changed: reconnect now, as whoever the viewer is now.
                    step = LIVE_TIMING.RECONNECT_MIN_MS
                    schedule(0)
                    return
                }
                backoff()
            }
        }

        room.reopen = () => {
            if (stopped) return
            clearTimers()
            dropSocket()
            step = LIVE_TIMING.RECONNECT_MIN_MS
            connect()
        }
        room.stop = () => {
            stopped = true
            clearTimers()
            dropSocket()
        }
        connect()
    }

    return {
        acquire: (path) => {
            let room = rooms.get(path)
            if (!room) {
                room = {
                    refs: 0,
                    socket: undefined,
                    status: 'Connecting',
                    welcome: undefined,
                    presence: undefined,
                    frames: new Set(),
                    statuses: new Set(),
                    reopen: () => {},
                    stop: () => {},
                }
                rooms.set(path, room)
                listenForViewer()
                open(path, room)
            }
            const current = room
            current.refs += 1
            let released = false
            const mine: Array<() => void> = []
            return {
                onFrame: (fn) => {
                    current.frames.add(fn)
                    const off = () => {
                        current.frames.delete(fn)
                    }
                    mine.push(off)
                    return off
                },
                onStatus: (fn) => {
                    current.statuses.add(fn)
                    const off = () => {
                        current.statuses.delete(fn)
                    }
                    mine.push(off)
                    fn(current.status)
                    return off
                },
                send: (text) => {
                    const ws = current.socket
                    if (released || !ws || ws.readyState !== OPEN) return false
                    ws.send(text)
                    return true
                },
                welcome: () => current.welcome,
                presence: () => current.presence,
                release: () => {
                    if (released) return
                    released = true
                    for (const off of mine) off()
                    current.refs -= 1
                    closeIfUnused(path, current)
                },
            }
        },
        hold: () => {
            holds += 1
            let released = false
            return () => {
                if (released) return
                released = true
                holds -= 1
                for (const [path, room] of [...rooms]) closeIfUnused(path, room)
            }
        },
        viewerChanged: () => {
            reopenAll()
            if (channel) channel.postMessage(VIEWER_MESSAGE)
            else if (deps.viewerChannel)
                announceViewerChange(deps.viewerChannel)
        },
        paths: () => [...rooms.keys()],
        dispose: () => {
            for (const room of rooms.values()) room.stop()
            rooms.clear()
            channel?.close()
            channel = undefined
        },
    }
}
