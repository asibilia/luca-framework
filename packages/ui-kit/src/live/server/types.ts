/**
 * Types of the live rooms server: what an app supplies (hooks), what the
 * Worker hands a room (identity), and the structural slices of the
 * Cloudflare runtime the kit uses. Structural on purpose: the kit does not
 * load `@cloudflare/workers-types` (it clashes with Bun's globals), and
 * tests pass fakes.
 */
import type { AnyLiveRoomsDecl, DocNameOf, RoomTypeOf } from '../declaration.ts'
import type { RoomAccess, RoomRef } from '../protocol.ts'

/**
 * Who is connecting, resolved by the Worker from the request (the app's
 * session) before the upgrade. Never read from the client.
 */
export type LiveUser =
    | {
          readonly _tag: 'Member'
          readonly userId: string
          readonly name: string
          /**
           * An opaque handle for the session (e.g. its row id), so the room can
           * re-check it later and close this session's sockets. Never the cookie.
           */
          readonly session: string
      }
    | { readonly _tag: 'Guest' }

/** What `authorize` is asked. `join` gates the upgrade; `edit` gates doc writes. */
export type RoomAction = 'join' | 'edit'

/** What hooks get besides their arguments. */
export interface RoomHookContext<Env> {
    /** The Worker's (or the room object's) bindings. */
    readonly env: Env
    /** Epoch ms. */
    readonly now: number
}

/** The persisted state of a doc, handed to `persist`. */
export interface DocSnapshot {
    readonly room: RoomRef
    readonly doc: string
    /** The text of the Y.Text named after the doc (the usual "one text field" case). */
    readonly text: string
    /** The whole Yjs state (`Y.encodeStateAsUpdate`), for apps that store more than text. */
    readonly state: Uint8Array
}

/** Hooks for one collaborative doc. */
export interface DocHooks<Env> {
    /** Largest stored size in bytes; writes past it are refused. Default 256 KiB. */
    readonly maxBytes?: number
    /**
     * Text for the doc's Y.Text on its very first load (no SQLite rows yet),
     * e.g. the copy a previous `persist` wrote to D1. Runs at most once per room.
     */
    readonly seed?: (
        room: RoomRef,
        ctx: RoomHookContext<Env>
    ) => Promise<string | undefined>
    /**
     * Copies the doc somewhere else (e.g. text to D1, so `<Query>` serves it to
     * SSR, no-JS readers and agents), debounced after edits. Runs from the
     * room's alarm, outside the mutation registry: the documented exception.
     * A throw retries (alarm retry with backoff).
     */
    readonly persist?: {
        /** Default 2000 ms after the first unsaved edit. */
        readonly debounceMs?: number
        readonly run: (
            snapshot: DocSnapshot,
            ctx: RoomHookContext<Env>
        ) => Promise<void>
    }
}

/** Hooks for one room type. */
export interface RoomTypeHooks<Env, Doc extends string> {
    /**
     * The app's permission policy. `join`: may this user open the room at all
     * (presence, cursors, reading docs)? `edit`: may they write its docs?
     * Called by the Worker on every upgrade (`join`, then `edit` when the
     * type has docs) and by the room when it re-checks an editor
     * (`recheckEditMs`). Return `false` for a room that doesn't exist.
     */
    readonly authorize: (
        user: LiveUser,
        room: RoomRef,
        action: RoomAction,
        ctx: RoomHookContext<Env>
    ) => boolean | Promise<boolean>
    /** Extra key check beyond the shape (cheap, no I/O): a page room's allowlist. */
    readonly key?: (key: string) => boolean
    /** Per-doc hooks (only declared docs typecheck). */
    readonly docs?: { readonly [N in Doc]?: DocHooks<Env> }
}

/** Everything an app supplies to `createLiveRooms`. */
export interface LiveRoomsHooks<D extends AnyLiveRoomsDecl, Env> {
    /** Resolves who is connecting (one D1 read at most, only with a session cookie). */
    readonly resolveUser: (request: Request, env: Env) => Promise<LiveUser>
    /** One entry per declared room type: a missing one is a type error and a startup error. */
    readonly types: {
        readonly [T in RoomTypeOf<D>]: RoomTypeHooks<Env, DocNameOf<D, T>>
    }
    /** How often (at most) a room re-runs `authorize(…, "edit")` for a writing socket. Default 30 s. */
    readonly recheckEditMs?: number
}

/** What the Worker tells the room about a socket (header {@link IDENTITY_HEADER}). */
export interface LiveIdentity {
    readonly peer: string
    readonly user: LiveUser
    readonly access: RoomAccess
    readonly socket:
        | { readonly _tag: 'Room' }
        | { readonly _tag: 'Doc'; readonly doc: string }
    readonly room: { readonly type: string; readonly key: string }
}

/** The one header the Worker sets for the room (any client-sent copy is dropped). */
export const IDENTITY_HEADER = 'x-live-identity'

// --- Cloudflare runtime slices ---------------------------------------------

/** A server-side hibernatable socket. */
export interface RoomSocket {
    send(message: string | ArrayBuffer | Uint8Array): void
    close(code?: number, reason?: string): void
    serializeAttachment(value: unknown): void
    deserializeAttachment(): unknown
}

/** `ctx.storage.sql.exec`'s cursor slice. */
export interface SqlCursor {
    toArray(): Record<string, unknown>[]
}

/** The slice of `DurableObjectState` the room uses. */
export interface RoomState {
    acceptWebSocket(socket: RoomSocket, tags?: string[]): void
    getWebSockets(tag?: string): RoomSocket[]
    setWebSocketAutoResponse(pair: unknown): void
    readonly storage: {
        readonly sql: { exec(query: string, ...bindings: unknown[]): SqlCursor }
        transactionSync<T>(fn: () => T): T
        getAlarm(): Promise<number | null>
        setAlarm(at: number): Promise<void>
        deleteAlarm(): Promise<void>
    }
}

/** What only workerd has (fakes in tests). */
export interface RoomRuntime {
    newPair(): { readonly client: RoomSocket; readonly server: RoomSocket }
    switchingProtocols(client: RoomSocket): Response
    autoResponse(request: string, response: string): unknown
    now(): number
    setTimeout(fn: () => void, ms: number): unknown
    randomId(): string
}

/** The slice of a `DurableObjectNamespace` the route uses. */
export interface RoomNamespace {
    idFromName(name: string): unknown
    get(id: unknown): { fetch(request: Request): Promise<Response> }
}

/** The slice of a Rate Limiting binding the route uses. */
export interface ConnectLimiter {
    limit(options: {
        readonly key: string
    }): Promise<{ readonly success: boolean }>
}
