import type { DocSocketLike } from '../src/elements/editor/doc-provider.ts'
/**
 * Test-only fakes for the kit's live room client parts (the room hub, room
 * subscriptions, the doc provider): a manual clock, a fake socket that has
 * both the room (text) and the doc (binary + text) socket shapes, and
 * frame builders. Never ships.
 */
import type { Peer } from '../src/live/protocol.ts'
import {
    createRoomHub,
    type RoomSocketLike,
    type ViewerChannelLike,
} from '../src/runtime/room-hub.ts'
import type { SubscriptionRunnerDeps } from '../src/runtime/subscription-runner.ts'

/** A clock whose timers run only when the test advances it. */
export function manualClock() {
    let now = 1_000_000
    let seq = 0
    const timers = new Map<number, { at: number; fn: () => void }>()
    return {
        now: () => now,
        setTimeout: (fn: () => void, ms: number) => {
            seq += 1
            timers.set(seq, { at: now + ms, fn })
            return seq
        },
        clearTimeout: (handle: unknown) => {
            if (typeof handle === 'number') timers.delete(handle)
        },
        /** Advances time, running due timers in order. */
        advance(ms: number) {
            const end = now + ms
            for (;;) {
                const due = [...timers.entries()]
                    .filter(([, t]) => t.at <= end)
                    .toSorted((a, b) => a[1].at - b[1].at)[0]
                if (!due) break
                timers.delete(due[0])
                now = due[1].at
                due[1].fn()
            }
            now = end
        },
        /** Delays of the pending timers, shortest first. */
        pending: () =>
            [...timers.values()]
                .map((t) => t.at - now)
                .toSorted((a, b) => a - b),
    }
}

export interface FakeClientSocket extends RoomSocketLike, DocSocketLike {
    readonly path: string
    readyState: number
    readonly sent: (string | Uint8Array)[]
    closed: boolean
    send(data: string | Uint8Array): void
    open(): void
    receive(data: string | Uint8Array): void
    drop(code?: number): void
}

/** A browser socket the test drives: `open`, `receive`, `drop`. */
export function fakeClientSocket(path: string): FakeClientSocket {
    const socket: FakeClientSocket = {
        path,
        binaryType: 'blob',
        readyState: 0,
        sent: [],
        closed: false,
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
        send(data) {
            socket.sent.push(data)
        },
        close() {
            socket.closed = true
            socket.readyState = 3
        },
        open() {
            socket.readyState = 1
            socket.onopen?.({})
        },
        receive(data) {
            socket.onmessage?.({
                data: typeof data === 'string' ? data : data.slice().buffer,
            })
        },
        drop(code = 1006) {
            socket.readyState = 3
            socket.onclose?.({ code })
        },
    }
    return socket
}

export const peer = (id: string, name = id): Peer => ({
    id,
    name,
    kind: 'Member',
    hue: 10,
})

export const welcomeFrame = (
    self: string,
    access: 'Editor' | 'Reader' = 'Reader'
) =>
    JSON.stringify({
        t: 'welcome',
        self,
        room: 'board:x',
        cursors: true,
        access,
        docs: ['body'],
    })

export const presenceFrame = (peers: readonly Peer[]) =>
    JSON.stringify({ t: 'presence', peers, tabs: peers.length })

/** A room hub over fake sockets and a manual clock (jitter fixed at 0). */
export function hubWithFakes(channel?: () => ViewerChannelLike | undefined) {
    const clock = manualClock()
    const sockets: FakeClientSocket[] = []
    const hub = createRoomHub({
        openSocket: (path) => {
            const socket = fakeClientSocket(path)
            sockets.push(socket)
            return socket
        },
        setTimeout: clock.setTimeout,
        clearTimeout: clock.clearTimeout,
        random: () => 0,
        viewerChannel: channel,
    })
    return { hub, clock, sockets }
}

/** Subscription runner deps whose only working part is the room hub. */
export function roomOnlyRunnerDeps(
    hub: ReturnType<typeof createRoomHub>
): SubscriptionRunnerDeps {
    return {
        openSocket: () => fakeClientSocket(''),
        setInterval: () => 0,
        clearInterval: () => {},
        setTimeout: () => 0,
        clearTimeout: () => {},
        now: () => 0,
        rooms: () => hub,
    }
}
