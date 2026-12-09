import {
    IDENTITY_HEADER,
    type LiveIdentity,
    type LiveUser,
    type RoomSocket,
    type RoomState,
} from './types.ts'

import { type RoomAccess } from '../protocol.ts'

/**
 * The room's socket plumbing: per-socket attachments, token buckets, safe
 * send and close, and the identity the Worker forwards. Used by
 * `room.ts`; module-level constants and pure helpers only.
 */

/** Per-socket token buckets (burst, refill per second). */
export const RATE = {
    /** Room socket frames (cursors): 20/s sent, some slack for jitter. */
    ROOM: { burst: 40, perSecond: 25 },
    /** Doc socket frames (updates + awareness). */
    DOC: { burst: 60, perSecond: 30 },
} as const

/** Largest doc frame the room reads (bytes). */
export const MAX_DOC_FRAME = 64 * 1024
/** Largest awareness frame the room relays (bytes). */
export const MAX_AWARENESS_FRAME = 8 * 1024
/** Default `recheckEditMs`. */
export const DEFAULT_RECHECK_EDIT_MS = 30_000
/** Default persist debounce. */
export const DEFAULT_PERSIST_DEBOUNCE_MS = 2_000
/** Compact a doc's log past this many rows. */
export const COMPACT_AFTER_ROWS = 200
/** Default cap on a doc's stored bytes. */
export const DEFAULT_DOC_MAX_BYTES = 256 * 1024

export const ROOM_TAG = 'r'
export const docTag = (doc: string) => `d:${doc}`
export const sessionTag = (session: string) => `s:${session}`
export const PERSIST_PREFIX = 'persist:'
export const ROOM_META = 'room'

/** What survives hibernation for one socket (≤ 2 KB serialized). */
export interface Attachment {
    readonly peer: string
    /** Presence / cursor id: per user for members (their tabs count once), per tab for guests. */
    readonly pid: string
    readonly user: LiveUser
    access: RoomAccess
    readonly kind: 'r' | 'd'
    readonly doc?: string
    readonly type: string
    readonly key: string
    /** Epoch ms of the last `authorize(…, "edit")` that passed. */
    checkedAt: number
    /** Awareness client id → last clock this socket announced (doc sockets). */
    aw?: Record<string, number>
}

export interface Bucket {
    tokens: number
    at: number
}

export function take(
    bucket: Bucket,
    spec: { readonly burst: number; readonly perSecond: number },
    now: number
): boolean {
    bucket.tokens = Math.min(
        spec.burst,
        bucket.tokens + ((now - bucket.at) / 1000) * spec.perSecond
    )
    bucket.at = now
    if (bucket.tokens < 1) return false
    bucket.tokens -= 1
    return true
}

export function attachmentOf(socket: RoomSocket): Attachment | undefined {
    try {
        return (
            (socket.deserializeAttachment() as Attachment | null) ?? undefined
        )
    } catch {
        return undefined
    }
}

export function sendSafe(socket: RoomSocket, data: string | Uint8Array): void {
    try {
        socket.send(data)
    } catch {
        // Gone meanwhile; its close handler cleans up.
    }
}

export function closeSafe(
    socket: RoomSocket,
    code: number,
    reason: string
): void {
    try {
        socket.close(code, reason)
    } catch {
        // Already closed.
    }
}

/** Whether an endpoint may send `code` in a close frame. */
export function sendableCode(code: number): number {
    if (
        (code >= 1000 && code <= 1003) ||
        (code >= 1007 && code <= 1014) ||
        (code >= 3000 && code <= 4999)
    ) {
        return code
    }
    return 1000
}

/** A 64-bit hex digest of a string (two FNV-1a lanes): a member's presence id, not reversible to the user id in practice. */
export function presenceIdOf(user: LiveUser, peer: string): string {
    if (user._tag === 'Guest') return peer
    let a = 0x811c9dc5
    let b = 0x01000193 ^ 0x5bd1e995
    const text = `member:${user.userId}`
    for (let i = 0; i < text.length; i += 1) {
        const c = text.charCodeAt(i)
        a = Math.imul(a ^ c, 0x01000193)
        b = Math.imul(b ^ c, 0x5bd1e995)
    }
    return `m${(a >>> 0).toString(16).padStart(8, '0')}${(b >>> 0).toString(16).padStart(8, '0')}`
}

export function parseIdentity(request: Request): LiveIdentity | undefined {
    const raw = request.headers.get(IDENTITY_HEADER)
    if (raw === null) return undefined
    try {
        const value = JSON.parse(raw) as LiveIdentity
        return typeof value?.peer === 'string' &&
            typeof value.room?.type === 'string'
            ? value
            : undefined
    } catch {
        return undefined
    }
}

export function ensureTables(state: RoomState): void {
    const sql = state.storage.sql
    sql.exec(
        'CREATE TABLE IF NOT EXISTS live_doc_updates (seq INTEGER PRIMARY KEY AUTOINCREMENT, doc TEXT NOT NULL, data BLOB NOT NULL)'
    )
    sql.exec(
        'CREATE INDEX IF NOT EXISTS live_doc_updates_doc ON live_doc_updates (doc, seq)'
    )
    sql.exec(
        'CREATE TABLE IF NOT EXISTS live_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)'
    )
}

export function readMeta(state: RoomState, key: string): string | undefined {
    const rows = state.storage.sql
        .exec('SELECT value FROM live_meta WHERE key = ?', key)
        .toArray()
    const value = rows[0]?.value
    return typeof value === 'string' ? value : undefined
}

export function writeMeta(state: RoomState, key: string, value: string): void {
    state.storage.sql.exec(
        'INSERT INTO live_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
        key,
        value
    )
}

export function deleteMeta(state: RoomState, key: string): void {
    state.storage.sql.exec('DELETE FROM live_meta WHERE key = ?', key)
}

/** Meta rows whose key starts with `prefix`. */
export function metaWithPrefix(
    state: RoomState,
    prefix: string
): { key: string; value: string }[] {
    return state.storage.sql
        .exec(
            'SELECT key, value FROM live_meta WHERE key >= ? AND key < ?',
            prefix,
            `${prefix}\uFFFF`
        )
        .toArray()
        .map((row) => ({ key: String(row.key), value: String(row.value) }))
}
