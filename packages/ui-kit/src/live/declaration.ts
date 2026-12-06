/**
 * Live rooms: the one declaration an app writes. Plain data (no Effect, no
 * Solid, no DOM, no Cloudflare types), so the browser, the Worker, the room
 * Durable Object, the Alchemy stack and the tests all read the same object.
 *
 * It says, once:
 * - which room types exist and what each one does (presence, cursors,
 *   collaborative docs), so a client can't name a room type or a doc that
 *   isn't declared (a type error), and the server refuses one at runtime;
 * - what Cloudflare needs for them (the Durable Object class and binding,
 *   its local SQLite migration tag, the connect rate limit, the D1 tables
 *   the app's hooks touch). `@alecsibilia/ui-kit/alchemy` turns that into Alchemy
 *   bindings; `.ui-kit/wrangler.json` (local workerd) is checked against it by a
 *   test; the server reads its bindings through it (`liveRoomsEnv`).
 *
 * @example
 * ```ts
 * export const LIVE_ROOMS = declareLiveRooms({
 *   durableObject: { binding: "LIVE_ROOM", className: "LiveRoom", migrationTag: "v2" },
 *   connectLimit: { binding: "LIVE_CONNECT_LIMIT", namespaceId: "1002", limit: 30, period: 60 },
 *   types: {
 *     page: { presence: true },
 *     plan: { presence: true, cursors: true, docs: ["notes"] },
 *   },
 * });
 * ```
 */

/** What one room type does. Every capability is opt-in except presence. */
export interface RoomTypeDecl {
    /** "N people here" (join / leave / list). Default `true`; cheap (rooms sleep between joins). */
    readonly presence?: boolean
    /** Live cursors (client ≤ 20 frames/s, server fan-out batched every 50 ms). Default `false`. */
    readonly cursors?: boolean
    /** Collaborative Yjs documents by name (each one persisted in the room's SQLite). Default none. */
    readonly docs?: readonly string[]
    /** Most sockets (presence + doc) one room of this type accepts. Default {@link DEFAULT_MAX_ROOM_SOCKETS}. */
    readonly maxSockets?: number
}

/** The Durable Object every room runs in (one class; one object per room id). */
export interface RoomObjectDecl {
    /** The Worker `env` key of the namespace (and Alchemy's logical id). */
    readonly binding: string
    /** The exported class name the Worker entry must export. */
    readonly className: string
    /**
     * The `migrations[].tag` that adds the class in `.ui-kit/wrangler.json` (local
     * workerd only; Alchemy writes its own migrations on deploy).
     */
    readonly migrationTag: string
}

/** A Workers Rate Limiting binding on room upgrades, keyed by client IP. */
export interface ConnectLimitDecl {
    readonly binding: string
    /** Unique per Cloudflare account. */
    readonly namespaceId: string
    readonly limit: number
    /** Cloudflare allows 10 or 60 seconds. */
    readonly period: 10 | 60
}

export interface LiveRoomsDecl<
    Types extends Readonly<Record<string, RoomTypeDecl>>,
> {
    readonly durableObject: RoomObjectDecl
    readonly connectLimit?: ConnectLimitDecl
    readonly types: Types
    /**
     * D1 tables the app's room hooks read or write (`authorize`, doc
     * `seed` / `persist`). Documentation plus a test hook: the app's
     * migrations must create them.
     */
    readonly d1Tables?: readonly string[]
}

/** Any declaration (for generic kit code). */
export type AnyLiveRoomsDecl = LiveRoomsDecl<
    Readonly<Record<string, RoomTypeDecl>>
>

/** The declared room type names. */
export type RoomTypeOf<D extends AnyLiveRoomsDecl> = keyof D['types'] & string

/** The declared doc names of one room type (`never` when it has none). */
export type DocNameOf<
    D extends AnyLiveRoomsDecl,
    T extends RoomTypeOf<D>,
> = D['types'][T] extends { readonly docs: readonly (infer N)[] }
    ? N & string
    : never

/** Whether a declared room type takes live cursors (`true` / `false` literal). */
export type CursorsOf<
    D extends AnyLiveRoomsDecl,
    T extends RoomTypeOf<D>,
> = D['types'][T] extends { readonly cursors: true } ? true : false

/** Room types that declare `cursors: true`. */
export type CursorRoomTypeOf<D extends AnyLiveRoomsDecl> = {
    [T in RoomTypeOf<D>]: CursorsOf<D, T> extends true ? T : never
}[RoomTypeOf<D>]

/** Room types that declare at least one doc. */
export type DocRoomTypeOf<D extends AnyLiveRoomsDecl> = {
    [T in RoomTypeOf<D>]: [DocNameOf<D, T>] extends [never] ? never : T
}[RoomTypeOf<D>]

export const DEFAULT_MAX_ROOM_SOCKETS = 64

/** Room type names: lowercase, short (they are part of room ids and paths). */
export const ROOM_TYPE_PATTERN = /^[a-z][a-z0-9-]{0,31}$/
/** Doc names: same shape as room types. */
export const DOC_NAME_PATTERN = /^[a-z][a-z0-9-]{0,31}$/
/** Binding / class names Cloudflare accepts. */
const BINDING_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/

/**
 * Checks and freezes a live rooms declaration. Throws at module load (the
 * Worker's startup, the build, the test run) with a message naming the bad
 * part, so a typo never reaches a deploy.
 *
 * @throws Error when a type, doc, binding or class name is malformed, or a
 *   room type declares a doc twice.
 */
export function declareLiveRooms<
    const Types extends Readonly<Record<string, RoomTypeDecl>>,
>(decl: LiveRoomsDecl<Types>): LiveRoomsDecl<Types> {
    const fail = (what: string): never => {
        throw new Error(`declareLiveRooms: ${what}`)
    }
    const { binding, className, migrationTag } = decl.durableObject
    if (!BINDING_PATTERN.test(binding))
        fail(`bad Durable Object binding name "${binding}"`)
    if (!BINDING_PATTERN.test(className))
        fail(`bad Durable Object class name "${className}"`)
    if (migrationTag.length === 0) fail('empty migration tag')
    if (decl.connectLimit) {
        const limit = decl.connectLimit
        if (!BINDING_PATTERN.test(limit.binding))
            fail(`bad rate limit binding name "${limit.binding}"`)
        if (!(limit.limit > 0)) fail('connect limit must be positive')
        if (limit.period !== 10 && limit.period !== 60)
            fail('connect limit period must be 10 or 60')
    }
    const names = Object.keys(decl.types)
    if (names.length === 0) fail('declare at least one room type')
    for (const name of names) {
        if (!ROOM_TYPE_PATTERN.test(name))
            fail(`bad room type name "${name}" (use ${ROOM_TYPE_PATTERN})`)
        const docs = decl.types[name]?.docs ?? []
        if (new Set(docs).size !== docs.length)
            fail(`room type "${name}" declares a doc twice`)
        for (const doc of docs) {
            if (!DOC_NAME_PATTERN.test(doc))
                fail(`bad doc name "${doc}" in room type "${name}"`)
        }
        const max = decl.types[name]?.maxSockets
        if (max !== undefined && !(Number.isInteger(max) && max > 0)) {
            fail(`room type "${name}": maxSockets must be a positive integer`)
        }
    }
    return Object.freeze(decl)
}

/** A room type's capabilities with the defaults applied. */
export interface RoomCapabilities {
    readonly presence: boolean
    readonly cursors: boolean
    readonly docs: readonly string[]
    readonly maxSockets: number
}

/** {@link RoomCapabilities} of a declared type, or `undefined` for an undeclared one. */
export function roomCapabilities({
    decl,
    type,
}: {
    readonly decl: AnyLiveRoomsDecl
    readonly type: string
}): RoomCapabilities | undefined {
    if (!Object.hasOwn(decl.types, type)) return undefined
    const spec = decl.types[type] ?? {}
    return {
        presence: spec.presence ?? true,
        cursors: spec.cursors ?? false,
        docs: spec.docs ?? [],
        maxSockets: spec.maxSockets ?? DEFAULT_MAX_ROOM_SOCKETS,
    }
}
