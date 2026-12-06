/**
 * Collaborative docs inside a room: Yjs documents kept in the room's own
 * SQLite (an append-only update log per doc, compacted into one snapshot
 * row), plus the y-websocket message helpers the room speaks.
 *
 * Tables are created on the first doc use, so a presence-only room writes
 * nothing to storage at all.
 */
import * as decoding from 'lib0/decoding'
import * as encoding from 'lib0/encoding'
import * as authProtocol from 'y-protocols/auth'
import * as syncProtocol from 'y-protocols/sync'
import * as Y from 'yjs'

import type { RoomState } from './types.ts'

/** y-websocket message types. */
export const MESSAGE = {
    SYNC: 0,
    AWARENESS: 1,
    AUTH: 2,
    QUERY_AWARENESS: 3,
} as const

/** Compact a doc's log past this many rows. */
export const COMPACT_AFTER_ROWS = 200
/** Default cap on a doc's stored bytes. */
export const DEFAULT_DOC_MAX_BYTES = 256 * 1024

/** A doc loaded into the room's memory (rebuilt from SQLite after each wake). */
export interface LoadedDoc {
    readonly ydoc: Y.Doc
    /** Stored bytes (sum of the log rows; exact after compaction). */
    bytes: number
    rows: number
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

function bytesOf(value: unknown): Uint8Array {
    if (value instanceof Uint8Array) return value
    return new Uint8Array(value as ArrayBuffer)
}

/** Reads a doc's log into a fresh Y.Doc (no seed). */
export function readDoc(state: RoomState, doc: string): LoadedDoc {
    const rows = state.storage.sql
        .exec(
            'SELECT data FROM live_doc_updates WHERE doc = ? ORDER BY seq',
            doc
        )
        .toArray()
    const ydoc = new Y.Doc()
    let bytes = 0
    if (rows.length > 0) {
        Y.transact(ydoc, () => {
            for (const row of rows) {
                const data = bytesOf(row.data)
                bytes += data.byteLength
                Y.applyUpdate(ydoc, data)
            }
        })
    }
    return { ydoc, bytes, rows: rows.length }
}

/** Appends one update row. */
export function appendUpdate(
    state: RoomState,
    loaded: LoadedDoc,
    doc: string,
    update: Uint8Array
): void {
    state.storage.sql.exec(
        'INSERT INTO live_doc_updates (doc, data) VALUES (?, ?)',
        doc,
        update
    )
    loaded.bytes += update.byteLength
    loaded.rows += 1
}

/** Replaces a doc's log with one snapshot row when it has grown past {@link COMPACT_AFTER_ROWS}. */
export function maybeCompact(
    state: RoomState,
    loaded: LoadedDoc,
    doc: string
): void {
    if (loaded.rows <= COMPACT_AFTER_ROWS) return
    const snapshot = Y.encodeStateAsUpdate(loaded.ydoc)
    state.storage.transactionSync(() => {
        state.storage.sql.exec(
            'DELETE FROM live_doc_updates WHERE doc = ?',
            doc
        )
        state.storage.sql.exec(
            'INSERT INTO live_doc_updates (doc, data) VALUES (?, ?)',
            doc,
            snapshot
        )
    })
    loaded.bytes = snapshot.byteLength
    loaded.rows = 1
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
            `${prefix}￿`
        )
        .toArray()
        .map((row) => ({ key: String(row.key), value: String(row.value) }))
}

/** The server's sync step 1 (the client answers with what the server lacks). */
export function syncStep1Frame(ydoc: Y.Doc): Uint8Array {
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MESSAGE.SYNC)
    syncProtocol.writeSyncStep1(encoder, ydoc)
    return encoding.toUint8Array(encoder)
}

/** An update broadcast to the doc's other sockets. */
export function updateFrame(update: Uint8Array): Uint8Array {
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MESSAGE.SYNC)
    syncProtocol.writeUpdate(encoder, update)
    return encoding.toUint8Array(encoder)
}

/** y-protocols' "permission denied" auth message (y-websocket logs it). */
export function permissionDeniedFrame(reason: string): Uint8Array {
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MESSAGE.AUTH)
    authProtocol.writePermissionDenied(encoder, reason)
    return encoding.toUint8Array(encoder)
}

/** What a binary doc frame is. */
export type DocFrame =
    | { readonly _tag: 'SyncStep1' }
    | { readonly _tag: 'SyncWrite' }
    | { readonly _tag: 'Awareness'; readonly update: Uint8Array }
    | { readonly _tag: 'QueryAwareness' }
    | { readonly _tag: 'Unknown' }

/** Classifies a frame without applying it. */
export function classifyDocFrame(data: Uint8Array): DocFrame {
    try {
        const decoder = decoding.createDecoder(data)
        const type = decoding.readVarUint(decoder)
        if (type === MESSAGE.SYNC) {
            return decoding.peekVarUint(decoder) ===
                syncProtocol.messageYjsSyncStep1
                ? { _tag: 'SyncStep1' }
                : { _tag: 'SyncWrite' }
        }
        if (type === MESSAGE.AWARENESS)
            return {
                _tag: 'Awareness',
                update: decoding.readVarUint8Array(decoder),
            }
        if (type === MESSAGE.QUERY_AWARENESS) return { _tag: 'QueryAwareness' }
    } catch {
        // Truncated: unknown.
    }
    return { _tag: 'Unknown' }
}

/**
 * Applies a sync frame (step 1 answers with step 2; step 2 / update
 * writes) with `origin` as the transaction origin. Returns the reply, if any.
 */
export function applySync(
    ydoc: Y.Doc,
    data: Uint8Array,
    origin: unknown
): Uint8Array | undefined {
    const decoder = decoding.createDecoder(data)
    decoding.readVarUint(decoder)
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MESSAGE.SYNC)
    syncProtocol.readSyncMessage(decoder, encoder, ydoc, origin)
    return encoding.length(encoder) > 1
        ? encoding.toUint8Array(encoder)
        : undefined
}

/** Most awareness client ids one socket may announce (the attachment is ≤ 2 KB). */
export const MAX_AWARENESS_IDS = 8

/** The awareness clocks a socket announced, updated with one awareness update. */
export function trackAwareness(
    previous: Readonly<Record<string, number>> | undefined,
    update: Uint8Array
): Record<string, number> {
    const next: Record<string, number> = { ...previous }
    const decoder = decoding.createDecoder(update)
    const count = decoding.readVarUint(decoder)
    for (let i = 0; i < count; i += 1) {
        const clientId = decoding.readVarUint(decoder)
        const clock = decoding.readVarUint(decoder)
        const state = decoding.readVarString(decoder)
        if (state === 'null') delete next[clientId]
        else if (
            clientId in next ||
            Object.keys(next).length < MAX_AWARENESS_IDS
        )
            next[clientId] = clock
    }
    return next
}

/** An awareness update removing a closed socket's states (clock + 1, state null). */
export function awarenessRemovalFrame(
    clocks: Readonly<Record<string, number>>
): Uint8Array | undefined {
    const entries = Object.entries(clocks)
    if (entries.length === 0) return undefined
    const inner = encoding.createEncoder()
    encoding.writeVarUint(inner, entries.length)
    for (const [clientId, clock] of entries) {
        encoding.writeVarUint(inner, Number(clientId))
        encoding.writeVarUint(inner, clock + 1)
        encoding.writeVarString(inner, 'null')
    }
    const outer = encoding.createEncoder()
    encoding.writeVarUint(outer, MESSAGE.AWARENESS)
    encoding.writeVarUint8Array(outer, encoding.toUint8Array(inner))
    return encoding.toUint8Array(outer)
}

export { Y }
