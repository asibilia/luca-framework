/**
 * Live rooms: the wire protocol and the client contract. Shared by the
 * Worker route, the room Durable Object (`@alecsibilia/ui-kit/live/server`) and the
 * kit's browser parts. No Effect, no Solid, no DOM, no Yjs: safe in any
 * bundle. Full guide: `packages/ui-kit/docs/ui-kit-live-rooms.md`.
 *
 * ## Sockets
 *
 * A room is one Durable Object (`idFromName(roomId)`, `roomId` = `type:key`).
 * A page opens at most:
 * - one **room socket** per room: `GET /live/room/<type>/<key>` (WebSocket).
 *   Presence and cursors share it. Text frames, below.
 * - one **doc socket** per collaborative doc it shows:
 *   `GET /live/room/<type>/<key>/doc/<doc>`. Binary frames in the
 *   y-websocket message format (sync 0, awareness 1, auth 2, query
 *   awareness 3), so a stock `y-websocket` `WebsocketProvider` with
 *   `serverUrl = <origin>/live/room/<type>/<key>/doc` and `roomname = <doc>`
 *   speaks it. The text frame `ping` is answered `pong` (both sockets).
 *
 * Upgrade refusals are plain HTTP: 403 (foreign Origin, or `authorize`
 * said no to `join`), 404 (undeclared type / doc, bad key), 426 (not an
 * upgrade), 429 (connect rate limit), 503 (room full).
 *
 * ## Room socket frames
 *
 * Server → client (JSON text):
 * - `{"t":"welcome","self","room","cursors","access","docs"}` once, first;
 * - `{"t":"presence","peers":[Peer],"tabs":n}` on every join / leave (the
 *   whole list; `peers` dedupes a signed-in user's tabs, every anonymous
 *   tab is its own `Guest` peer; `tabs` counts sockets);
 * - `{"t":"cursors","c":[[peerId,x,y] | [peerId]]}` at most every
 *   {@link CURSOR_FLUSH_MS}, only cursors that moved, never your own;
 *   `[peerId]` = that cursor left the surface;
 * - `{"t":"saved","doc","at"}` after a doc's `persist` hook ran (a client
 *   may refetch the query that reads the persisted copy).
 *
 * Client → server (text): `c <x> <y>` (x in 1/10000 of the surface width,
 * y in CSS px from its top, integers; see {@link encodeCursor}), `l`
 * (cursor left the surface / tab hidden), `ping`.
 *
 * Close codes the server uses: {@link LIVE_CLOSE}.
 */
import {
    roomCapabilities,
    ROOM_TYPE_PATTERN,
    type AnyLiveRoomsDecl,
    type CursorsOf,
    type DocNameOf,
    type DocRoomTypeOf,
    type RoomTypeOf,
} from './declaration.ts'

export * from './declaration.ts'

/** Where every room socket lives. */
export const LIVE_ROOM_PATH = '/live/room/'

/** Room keys: URL-safe, short (a plan id, a route name). Checked again on the server. */
export const ROOM_KEY_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

/** Peer kinds: a signed-in user (named) or an anonymous visitor (one per tab). */
export type PeerKind = 'Member' | 'Guest'

/** One peer in a presence list. */
export interface Peer {
    /** Stable for the socket's life; the key of its cursor. Not a user id. */
    readonly id: string
    /** Display name; `"Guest"` for anonymous peers. */
    readonly name: string
    readonly kind: PeerKind
    /** A CSS hue 0..359 (stable per user, or per tab for guests). */
    readonly hue: number
}

/** What the viewer may do with the room's docs (from `authorize(user, room, "edit")`). */
export type RoomAccess = 'Editor' | 'Reader'

/** A cursor update: `[peerId, x, y]` moved, `[peerId]` left. */
export type CursorEntry = readonly [string, number, number] | readonly [string]

export type RoomServerFrame =
    | {
          readonly t: 'welcome'
          /** Your own peer id (skip it in presence lists if you like). */
          readonly self: string
          readonly room: string
          /** Whether this room type takes cursors (send none otherwise). */
          readonly cursors: boolean
          readonly access: RoomAccess
          /** The room type's doc names. */
          readonly docs: readonly string[]
      }
    | {
          readonly t: 'presence'
          readonly peers: readonly Peer[]
          readonly tabs: number
      }
    | { readonly t: 'cursors'; readonly c: readonly CursorEntry[] }
    | { readonly t: 'saved'; readonly doc: string; readonly at: number }

/** Liveness: answered by the runtime without waking the room. */
export const LIVE_PING = { request: 'ping', response: 'pong' } as const

/** Client frame: the cursor left the surface (or the tab was hidden). */
export const CURSOR_LEAVE_FRAME = 'l'

/** Close codes the room sends. */
export const LIVE_CLOSE = {
    /**
     * The room re-checked `authorize(user, room, "edit")` (or the session)
     * and it no longer holds: the session's sockets in that room close.
     * Reconnecting re-identifies (as a guest after sign-out).
     */
    ACCESS_CHANGED: 4403,
} as const

/**
 * Timings both sides agree on. Server values are enforced; client values
 * are the contract the kit's browser parts follow (`packages/ui-kit/docs/ui-kit-live-rooms.md`).
 */
export const LIVE_TIMING = {
    /** Client: at most one cursor frame per this many ms (≤ 20/s). */
    CURSOR_SEND_MS: 50,
    /** Server: cursor fan-out batch window. */
    CURSOR_FLUSH_MS: 50,
    /** Client: close a doc socket this long after the tab is hidden (awareness cleared at once). */
    DOC_HIDDEN_CLOSE_MS: 30_000,
    /** Client: stop awareness renewals after this long without a local edit or selection change. */
    AWARENESS_IDLE_MS: 30_000,
    /** Client: optional `ping` interval for dead-socket detection (auto-answered, no wake). */
    PING_MS: 30_000,
    /** Client: reconnect backoff bounds (jittered). */
    RECONNECT_MIN_MS: 1_000,
    RECONNECT_MAX_MS: 30_000,
} as const

/** Server fan-out batch window for cursors (alias of `LIVE_TIMING.CURSOR_FLUSH_MS`). */
export const CURSOR_FLUSH_MS = LIVE_TIMING.CURSOR_FLUSH_MS

/** A room id: `type:key`. */
export function roomIdOf({
    type,
    key,
}: {
    readonly type: string
    readonly key: string
}): string {
    return `${type}:${key}`
}

/**
 * A typed reference to one room: what client parts and server hooks pass
 * around. Plain JSON (it goes through island props).
 *
 * `cursors` is the room type's declared capability, as a literal type:
 * `<LiveCursors room>` takes only a {@link CursorRoomRef}, so pointing it at
 * a room type without `cursors: true` is a type error, and the room's
 * `welcome` frame says the same at runtime.
 */
export interface RoomRef<
    T extends string = string,
    C extends boolean = boolean,
> {
    readonly type: T
    readonly key: string
    /** `type:key` (the Durable Object name). */
    readonly id: string
    /** The room socket path. */
    readonly path: string
    /** Whether this room type takes live cursors (from the declaration). */
    readonly cursors: C
}

/** A room whose type declares `cursors: true` (what `<LiveCursors room>` takes). */
export type CursorRoomRef = RoomRef<string, true>

/**
 * A reference to a declared room. The type is checked against the
 * declaration at compile time; the key's shape is checked by the server
 * (a bad key gets a 404 upgrade, never a thrown render).
 *
 * @example
 * ```ts
 * const room = roomRef({ decl: LIVE_ROOMS, type: "plan", key: planId }); // roomRef({ decl: LIVE_ROOMS, type: "nope", key: x }) is a type error
 * room.path; // "/live/room/plan/voltar-main"
 * room.cursors; // true (type: true), from `plan: { cursors: true }`
 * ```
 */
export function roomRef<D extends AnyLiveRoomsDecl, T extends RoomTypeOf<D>>({
    decl,
    type,
    key,
}: {
    readonly decl: D
    readonly type: T
    readonly key: string
}): RoomRef<T, CursorsOf<D, T>> {
    return {
        type,
        key,
        id: roomIdOf({ type, key }),
        path: `${LIVE_ROOM_PATH}${type}/${encodeURIComponent(key)}`,
        cursors: (roomCapabilities({ decl, type })?.cursors ??
            false) as CursorsOf<D, T>,
    }
}

/**
 * A reference to one collaborative doc of a room: what the kit's collab
 * part (`<CollabText doc>`) takes. Plain JSON (island props).
 */
export interface DocRef {
    readonly room: RoomRef
    readonly doc: string
    /** The doc socket path (`<room path>/doc/<doc>`). */
    readonly path: string
}

/**
 * A declared doc of a declared room type. `docRef({ decl: LIVE_ROOMS, room: pageRoom, doc: "notes" })`
 * (a type with no docs) and an undeclared doc name are type errors.
 *
 * @example
 * ```ts
 * const notes = docRef({ decl: LIVE_ROOMS, room: planRoom("voltar-main"), doc: "notes" });
 * notes.path; // "/live/room/plan/voltar-main/doc/notes"
 * ```
 */
export function docRef<D extends AnyLiveRoomsDecl, T extends DocRoomTypeOf<D>>({
    decl: _decl,
    room,
    doc,
}: {
    readonly decl: D
    readonly room: RoomRef<T>
    readonly doc: DocNameOf<D, T>
}): DocRef {
    return { room, doc, path: `${room.path}/doc/${doc}` }
}

/**
 * Where a doc's socket lives, split the way `y-websocket` wants it
 * (`new WebsocketProvider(origin + serverPath, roomname, doc)`), plus the
 * whole path. Only declared docs of declared types typecheck.
 */
export function docSocket<
    D extends AnyLiveRoomsDecl,
    T extends DocRoomTypeOf<D>,
>({
    decl: _decl,
    room,
    doc,
}: {
    readonly decl: D
    readonly room: RoomRef<T>
    readonly doc: DocNameOf<D, T>
}): {
    readonly serverPath: string
    readonly roomname: string
    readonly path: string
} {
    const serverPath = `${room.path}/doc`
    return { serverPath, roomname: doc, path: `${serverPath}/${doc}` }
}

/** A parsed `/live/room/...` path. */
export type LivePath =
    | { readonly _tag: 'Room'; readonly type: string; readonly key: string }
    | {
          readonly _tag: 'Doc'
          readonly type: string
          readonly key: string
          readonly doc: string
      }

/**
 * Parses a live room path: `undefined` when it isn't under
 * {@link LIVE_ROOM_PATH} at all, `"Bad"` when it is but doesn't name a
 * well-formed room / doc. Doesn't check the declaration.
 */
export function parseLivePath(pathname: string): LivePath | 'Bad' | undefined {
    if (!pathname.startsWith(LIVE_ROOM_PATH)) return undefined
    const parts = pathname.slice(LIVE_ROOM_PATH.length).split('/')
    const [type, rawKey, docWord, doc] = parts
    if (
        type === undefined ||
        rawKey === undefined ||
        !ROOM_TYPE_PATTERN.test(type)
    )
        return 'Bad'
    let key: string
    try {
        key = decodeURIComponent(rawKey)
    } catch {
        return 'Bad'
    }
    if (!ROOM_KEY_PATTERN.test(key)) return 'Bad'
    if (parts.length === 2) return { _tag: 'Room', type, key }
    if (
        parts.length === 4 &&
        docWord === 'doc' &&
        doc !== undefined &&
        doc.length > 0
    ) {
        return { _tag: 'Doc', type, key, doc }
    }
    return 'Bad'
}

/** Whether a parsed path names a declared type (and, for a doc socket, a declared doc). */
export function isDeclaredPath({
    decl,
    path,
}: {
    readonly decl: AnyLiveRoomsDecl
    readonly path: LivePath
}): boolean {
    const caps = roomCapabilities({ decl, type: path.type })
    if (!caps) return false
    return path._tag === 'Room' || caps.docs.includes(path.doc)
}

/** A stable hue for a string (FNV-1a). */
export function hueOf(id: string): number {
    let hash = 0x811c9dc5
    for (let i = 0; i < id.length; i += 1) {
        hash ^= id.charCodeAt(i)
        hash = Math.imul(hash, 0x01000193)
    }
    return (hash >>> 0) % 360
}

/** Largest cursor coordinate values (x is 1/10000 of the width). */
const CURSOR_X_MAX = 10_000
const CURSOR_Y_MAX = 100_000
/** Longest client cursor frame the server reads. */
export const MAX_CURSOR_FRAME = 24

/**
 * A client cursor frame, or `undefined` when the point is out of range.
 *
 * @param xFraction - 0..1 across the surface's width
 * @param yPx - CSS px down from the surface's top
 */
export function encodeCursor({
    xFraction,
    yPx,
}: {
    readonly xFraction: number
    readonly yPx: number
}): string | undefined {
    if (
        !(xFraction >= 0 && xFraction <= 1) ||
        !(yPx >= 0 && yPx < CURSOR_Y_MAX)
    )
        return undefined
    return `c ${Math.round(xFraction * CURSOR_X_MAX)} ${Math.round(yPx)}`
}

/** Server side: a client cursor frame → `[x, y]`, `null` (left), or `undefined` (junk). */
export function decodeCursor(
    text: string
): readonly [number, number] | null | undefined {
    if (text === CURSOR_LEAVE_FRAME) return null
    if (text.length > MAX_CURSOR_FRAME || !text.startsWith('c '))
        return undefined
    const parts = text.split(' ')
    if (parts.length !== 3) return undefined
    const x = Number(parts[1])
    const y = Number(parts[2])
    if (!Number.isInteger(x) || !Number.isInteger(y)) return undefined
    if (x < 0 || x > CURSOR_X_MAX || y < 0 || y >= CURSOR_Y_MAX)
        return undefined
    return [x, y]
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
}

function isPeer(value: unknown): value is Peer {
    return (
        isRecord(value) &&
        typeof value.id === 'string' &&
        typeof value.name === 'string' &&
        (value.kind === 'Member' || value.kind === 'Guest') &&
        typeof value.hue === 'number'
    )
}

function isCursorEntry(value: unknown): value is CursorEntry {
    if (!Array.isArray(value) || typeof value[0] !== 'string') return false
    if (value.length === 1) return true
    return (
        value.length === 3 &&
        typeof value[1] === 'number' &&
        typeof value[2] === 'number'
    )
}

/** Parses a room-socket text frame; anything else (a `pong`, junk) is `undefined`. */
export function parseRoomFrame(text: unknown): RoomServerFrame | undefined {
    if (typeof text !== 'string' || text.charCodeAt(0) !== 123 /* { */)
        return undefined
    let value: unknown
    try {
        value = JSON.parse(text)
    } catch {
        return undefined
    }
    if (!isRecord(value)) return undefined
    switch (value.t) {
        case 'welcome':
            return typeof value.self === 'string' &&
                typeof value.room === 'string' &&
                typeof value.cursors === 'boolean' &&
                (value.access === 'Editor' || value.access === 'Reader') &&
                Array.isArray(value.docs) &&
                value.docs.every((doc) => typeof doc === 'string')
                ? (value as RoomServerFrame)
                : undefined
        case 'presence':
            return Array.isArray(value.peers) &&
                value.peers.every(isPeer) &&
                typeof value.tabs === 'number'
                ? (value as RoomServerFrame)
                : undefined
        case 'cursors':
            return Array.isArray(value.c) && value.c.every(isCursorEntry)
                ? (value as RoomServerFrame)
                : undefined
        case 'saved':
            return typeof value.doc === 'string' && typeof value.at === 'number'
                ? (value as RoomServerFrame)
                : undefined
        default:
            return undefined
    }
}
