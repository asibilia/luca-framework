/**
 * The data side of `<LiveCursors>`: what to send over the room socket and
 * which signal to write for each received cursor. No DOM (the component
 * feeds it pointer positions, visibility and the surface width), so it is
 * probed on Solid's browser build (`tests/probes/live-cursors.probe.ts`).
 *
 * Cursors are high-frequency, ephemeral, and nothing decides anything from
 * them: they never become Messages (no `update`, no trace entry). Each peer
 * cursor has a position signal and a label signal read by SVG presentation
 * attributes (`transform`, `opacity`, `fill`), with no `style` attribute, so
 * a received frame costs one `transform` attribute write per moved cursor and
 * nothing else re-runs.
 *
 * Client contract (`packages/ui-kit/docs/ui-kit-live-rooms.md`, "Client"):
 * - send only when the room's `welcome` says `cursors: true`;
 * - at most one frame per `sendEveryMs` (default 50 ms), trailing, latest
 *   position wins;
 * - nothing while alone (no peer other than you in the latest presence);
 * - on hide: `l` (if a position was sent) and nothing until visible;
 * - drop any peer missing from the latest presence list;
 * - clear everything when the socket drops (a reconnect re-announces).
 */
import { createSignal, type Accessor } from 'solid-js'

import type { RoomStatus } from '../../runtime/room-hub.ts'
import {
    CURSOR_LEAVE_FRAME,
    encodeCursor,
    LIVE_TIMING,
    type Peer,
    type RoomServerFrame,
} from '../protocol.ts'

/** Largest x in a cursor frame (x is 1/10000 of the surface width). */
const X_SCALE = 10_000

interface Position {
    readonly x: number
    readonly y: number
    readonly shown: boolean
}

interface Slot {
    readonly id: string
    readonly position: Accessor<Position>
    readonly setPosition: (next: Position) => void
    readonly label: Accessor<Pick<Peer, 'name' | 'hue'>>
    readonly setLabel: (next: Pick<Peer, 'name' | 'hue'>) => void
    /** Plain mirror of the label (signal reads lag until flush). */
    name: string
    hue: number
}

export interface CursorEngineDeps {
    readonly now: () => number
    readonly setTimeout: (fn: () => void, ms: number) => unknown
    readonly clearTimeout: (handle: unknown) => void
}

export interface CursorEngine {
    /** Peer ids with a cursor, in arrival order (the view's keyed list). */
    readonly ids: Accessor<readonly string[]>
    /** The SVG `transform` attribute of a peer's cursor (`translate(x y)`). */
    readonly transformOf: (id: string) => string
    /** The SVG `opacity` attribute of a peer's cursor (`1` when shown, `0` when hidden). */
    readonly opacityOf: (id: string) => number
    /** The SVG `fill` color of a peer's cursor pointer. */
    readonly pointerFillOf: (id: string) => string
    /** The SVG `fill` color of a peer's cursor label pill. */
    readonly labelFillOf: (id: string) => string
    /** The SVG `width` of a peer's cursor label pill in px (`0` when unnamed). */
    readonly labelWidthOf: (id: string) => number
    /** A peer's display name. */
    readonly nameOf: (id: string) => string
    /** The surface's width in CSS px (cursor x is a fraction of it). */
    readonly setWidth: (px: number) => void
    /** Where frames go (the room handle's `send`); until set, nothing is sent. */
    readonly attach: (send: (text: string) => boolean) => void
    readonly onFrame: (frame: RoomServerFrame) => void
    readonly onStatus: (status: RoomStatus) => void
    /** This viewer's pointer over the surface (x: 0..1 of its width, y: px from its top). */
    readonly move: (xFraction: number, yPx: number) => void
    /** The pointer left the surface. */
    readonly leave: () => void
    readonly setHidden: (hidden: boolean) => void
    readonly dispose: () => void
    /** Frames handed to `send` (tests). */
    readonly sent: () => number
}

const browserDeps: CursorEngineDeps = {
    now: () => performance.now(),
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimeout: (h) =>
        globalThis.clearTimeout(h as ReturnType<typeof setTimeout>),
}

/**
 * Creates the engine. Call inside a Solid owner (it creates signals).
 *
 * @param sendEveryMs - Client send cap (default `LIVE_TIMING.CURSOR_SEND_MS`).
 */
export function createCursorEngine(
    sendEveryMs: number = LIVE_TIMING.CURSOR_SEND_MS,
    deps: CursorEngineDeps = browserDeps
): CursorEngine {
    const slots = new Map<string, Slot>()
    let order: string[] = []
    const [ids, setIds] = createSignal<readonly string[]>([])
    const [width, setWidthSignal] = createSignal(1)

    let send: ((text: string) => boolean) | undefined
    let self = ''
    let cursorsOn = false
    let peers = new Map<string, Peer>()
    let hidden = false
    let sentPosition = false
    let lastSentAt = Number.NEGATIVE_INFINITY
    let pending: string | undefined
    let timer: unknown
    let sentCount = 0

    const publishIds = () => setIds(order.slice())

    const slotFor = (id: string, peer: Peer): Slot => {
        const existing = slots.get(id)
        if (existing) return existing
        const [position, setPosition] = createSignal<Position>({
            x: 0,
            y: 0,
            shown: false,
        })
        const [label, setLabel] = createSignal<Pick<Peer, 'name' | 'hue'>>({
            name: peer.name,
            hue: peer.hue,
        })
        const slot: Slot = {
            id,
            position,
            setPosition,
            label,
            setLabel,
            name: peer.name,
            hue: peer.hue,
        }
        slots.set(id, slot)
        order.push(id)
        publishIds()
        return slot
    }

    const dropAll = () => {
        if (slots.size === 0) return
        slots.clear()
        order = []
        publishIds()
    }

    const hasOthers = () => {
        for (const id of peers.keys()) if (id !== self) return true
        return false
    }
    const mayMove = () =>
        send !== undefined && cursorsOn && !hidden && hasOthers()

    const transmit = (text: string) => {
        if (!send) return
        if (send(text)) {
            sentCount += 1
            lastSentAt = deps.now()
            sentPosition = text !== CURSOR_LEAVE_FRAME
        }
    }

    const cancelPending = () => {
        pending = undefined
        if (timer !== undefined) deps.clearTimeout(timer)
        timer = undefined
    }

    const flushPending = () => {
        timer = undefined
        const frame = pending
        pending = undefined
        if (frame === undefined) return
        if (frame === CURSOR_LEAVE_FRAME ? sentPosition : mayMove())
            transmit(frame)
    }

    const queue = (frame: string) => {
        pending = frame
        const wait = sendEveryMs - (deps.now() - lastSentAt)
        if (wait <= 0) {
            if (timer !== undefined) deps.clearTimeout(timer)
            flushPending()
        } else {
            timer ??= deps.setTimeout(flushPending, wait)
        }
    }

    const applyPresence = (list: readonly Peer[]) => {
        peers = new Map(list.map((peer) => [peer.id, peer]))
        let dropped = false
        for (const [id, slot] of slots) {
            const peer = peers.get(id)
            if (!peer) {
                slots.delete(id)
                dropped = true
                continue
            }
            if (peer.name !== slot.name || peer.hue !== slot.hue) {
                slot.name = peer.name
                slot.hue = peer.hue
                slot.setLabel({ name: peer.name, hue: peer.hue })
            }
        }
        if (dropped) {
            order = order.filter((id) => slots.has(id))
            publishIds()
        }
    }

    const applyCursors = (
        entries: Extract<RoomServerFrame, { readonly t: 'cursors' }>['c']
    ) => {
        for (const entry of entries) {
            const id = entry[0]
            if (id === self) continue
            if (entry.length === 1) {
                const slot = slots.get(id)
                if (slot) slot.setPosition({ x: 0, y: 0, shown: false })
                continue
            }
            const peer = peers.get(id)
            // Not in the latest presence (left already, or not announced yet).
            if (!peer) continue
            slotFor(id, peer).setPosition({
                x: entry[1] / X_SCALE,
                y: entry[2],
                shown: true,
            })
        }
    }

    return {
        ids,
        transformOf: (id) => {
            const slot = slots.get(id)
            if (!slot) return ''
            const p = slot.position()
            return `translate(${Math.round(p.x * width())} ${Math.round(p.y)})`
        },
        opacityOf: (id) => {
            const slot = slots.get(id)
            if (!slot) return 0
            return slot.position().shown ? 1 : 0
        },
        pointerFillOf: (id) => {
            const slot = slots.get(id)
            if (!slot) return ''
            return `hsl(${slot.label().hue} 80% 60%)`
        },
        labelFillOf: (id) => {
            const slot = slots.get(id)
            if (!slot) return ''
            return `hsl(${slot.label().hue} 80% 65%)`
        },
        labelWidthOf: (id) => {
            const slot = slots.get(id)
            if (!slot) return 0
            const { name } = slot.label()
            return name.length > 0 ? Math.ceil(name.length * 6.8) + 12 : 0
        },
        nameOf: (id) => slots.get(id)?.label().name ?? '',
        setWidth: (px) => setWidthSignal(px > 0 ? px : 1),
        attach: (fn) => {
            send = fn
        },
        onFrame: (frame) => {
            switch (frame.t) {
                case 'welcome':
                    self = frame.self
                    cursorsOn = frame.cursors
                    return
                case 'presence':
                    applyPresence(frame.peers)
                    return
                case 'cursors':
                    applyCursors(frame.c)
                    return
                default:
                    return
            }
        },
        onStatus: (status) => {
            if (status === 'Open') return
            // The socket dropped: everything re-announces on the next welcome.
            cancelPending()
            self = ''
            cursorsOn = false
            peers = new Map()
            sentPosition = false
            dropAll()
        },
        move: (xFraction, yPx) => {
            if (!mayMove()) return
            const frame = encodeCursor({ xFraction, yPx })
            if (frame !== undefined) queue(frame)
        },
        leave: () => {
            if (sentPosition) queue(CURSOR_LEAVE_FRAME)
            else cancelPending()
        },
        setHidden: (next) => {
            if (next === hidden) return
            hidden = next
            if (!next) return
            cancelPending()
            if (sentPosition) transmit(CURSOR_LEAVE_FRAME)
        },
        dispose: () => {
            cancelPending()
            send = undefined
        },
        sent: () => sentCount,
    }
}
