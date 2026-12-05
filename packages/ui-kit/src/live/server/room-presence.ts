import {
    attachmentOf,
    RATE,
    ROOM_TAG,
    sendSafe,
    take,
    type Attachment,
    type Bucket,
} from './room-sockets.ts'
import type { RoomRuntime, RoomSocket, RoomState } from './types.ts'

import type { RoomCapabilities } from '../declaration.ts'
import {
    CURSOR_FLUSH_MS,
    decodeCursor,
    hueOf,
    type CursorEntry,
    type Peer,
    type RoomServerFrame,
} from '../protocol.ts'

/**
 * The room's presence and cursor fan-out: who is here, the room broadcast,
 * and the 50 ms cursor flush. Memory only (rebuilt after a wake); created
 * once per room object by `createRoomCore` (`room.ts`).
 */
export function createRoomPresence({
    state,
    runtime,
}: {
    state: RoomState
    runtime: RoomRuntime
}) {
    const pendingCursors = new Map<string, CursorEntry>()
    /** Presence ids that sent a cursor since the last wake (only they need a "left" entry on close). */
    const movedPids = new Set<string>()
    let flushArmed = false
    const buckets = new WeakMap<RoomSocket, Bucket>()

    // --- presence ------------------------------------------------------------

    function peers(except?: RoomSocket): { peers: Peer[]; tabs: number } {
        const seen = new Map<string, Peer>()
        let tabs = 0
        for (const socket of state.getWebSockets(ROOM_TAG)) {
            if (socket === except) continue
            const att = attachmentOf(socket)
            if (!att) continue
            tabs += 1
            if (seen.has(att.pid)) continue
            seen.set(att.pid, {
                id: att.pid,
                name: att.user._tag === 'Member' ? att.user.name : 'Guest',
                kind: att.user._tag,
                hue: hueOf(att.pid),
            })
        }
        return { peers: [...seen.values()], tabs }
    }

    function broadcastRoom(frame: RoomServerFrame, except?: RoomSocket): void {
        const text = JSON.stringify(frame)
        for (const socket of state.getWebSockets(ROOM_TAG)) {
            if (socket !== except) sendSafe(socket, text)
        }
    }

    function broadcastPresence(
        caps: RoomCapabilities,
        except?: RoomSocket
    ): void {
        if (!caps.presence) return
        const list = peers(except)
        broadcastRoom(
            { t: 'presence', peers: list.peers, tabs: list.tabs },
            except
        )
    }

    // --- cursors -------------------------------------------------------------

    function flushCursors(): void {
        flushArmed = false
        if (pendingCursors.size === 0) return
        const entries = [...pendingCursors.values()]
        pendingCursors.clear()
        const shared = JSON.stringify({
            t: 'cursors',
            c: entries,
        } satisfies RoomServerFrame)
        for (const socket of state.getWebSockets(ROOM_TAG)) {
            const att = attachmentOf(socket)
            if (!att) continue
            // Never echo a peer its own cursor.
            if (!entries.some((entry) => entry[0] === att.pid)) {
                sendSafe(socket, shared)
                continue
            }
            const others = entries.filter((entry) => entry[0] !== att.pid)
            if (others.length > 0)
                sendSafe(socket, JSON.stringify({ t: 'cursors', c: others }))
        }
    }

    function queueCursor(entry: CursorEntry): void {
        pendingCursors.set(entry[0], entry)
        if (flushArmed) return
        flushArmed = true
        runtime.setTimeout(flushCursors, CURSOR_FLUSH_MS)
    }

    /** Whether any room socket belongs to another presence id. */
    function hasOtherPeers(pid: string): boolean {
        for (const socket of state.getWebSockets(ROOM_TAG)) {
            const att = attachmentOf(socket)
            if (att && att.pid !== pid) return true
        }
        return false
    }

    function roomMessage(
        socket: RoomSocket,
        att: Attachment,
        caps: RoomCapabilities,
        data: string | ArrayBuffer
    ): void {
        if (!caps.cursors || typeof data !== 'string') return
        const bucket = bucketOf(socket, RATE.ROOM.burst)
        if (!take(bucket, RATE.ROOM, runtime.now())) return
        const cursor = decodeCursor(data)
        if (cursor === undefined) return
        // Alone: nobody to tell, so no timer and no work.
        if (!hasOtherPeers(att.pid)) return
        if (cursor !== null) movedPids.add(att.pid)
        queueCursor(
            cursor === null ? [att.pid] : [att.pid, cursor[0], cursor[1]]
        )
    }

    function bucketOf(socket: RoomSocket, burst: number): Bucket {
        let bucket = buckets.get(socket)
        if (!bucket) {
            bucket = { tokens: burst, at: runtime.now() }
            buckets.set(socket, bucket)
        }
        return bucket
    }

    return {
        movedPids,
        peers,
        broadcastRoom,
        broadcastPresence,
        queueCursor,
        roomMessage,
        bucketOf,
    }
}
