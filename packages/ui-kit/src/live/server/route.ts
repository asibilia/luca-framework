import {
    IDENTITY_HEADER,
    type ConnectLimiter,
    type LiveIdentity,
    type LiveRoomsHooks,
    type RoomNamespace,
    type RoomTypeHooks,
} from './types.ts'

/**
 * The Worker side of live rooms: everything that happens before an
 * upgrade reaches a room's Durable Object. In order:
 *
 * 1. the path is under `/live/room/` (else `undefined`: not ours);
 * 2. it names a declared room type (and doc) with a well-formed key, and
 *    the type's `key` hook accepts it (else 404);
 * 3. it is a WebSocket upgrade (else 426);
 * 4. its `Origin` is ours (else 403: cross-site WebSocket hijacking);
 * 5. the connect rate limit, per client IP, when declared (else 429);
 * 6. the app resolves the user (`resolveUser`, its session) and
 *    `authorize(user, room, "join")` passes (else 403); for a type with
 *    docs, `authorize(user, room, "edit")` sets Editor / Reader;
 * 7. the request is rebuilt with only the WebSocket handshake headers plus
 *    the identity header (`x-live-identity`): the cookie and anything
 *    client-sent named `x-live-*` never reach the room.
 */
import { roomCapabilities, type AnyLiveRoomsDecl } from '../declaration.ts'
import {
    isDeclaredPath,
    parseLivePath,
    roomRef,
    type RoomAccess,
} from '../protocol.ts'

function text(status: number, body: string): Response {
    return new Response(body, {
        status,
        headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
        },
    })
}

/**
 * Whether an upgrade may open a socket: its `Origin` is the request's own
 * origin or one of `extraOrigins` (the dev server's, whose proxy forwards
 * to another port). Browsers always send `Origin` on a WebSocket
 * handshake, so a cross-site page can't open a socket with a visitor's
 * cookie; a request without `Origin` is a non-browser client, which gets
 * nothing its own credentials don't give it.
 */
export function isAllowedOrigin({
    request,
    extraOrigins,
}: {
    readonly request: Request
    readonly extraOrigins: readonly string[]
}): boolean {
    const origin = request.headers.get('origin')
    if (origin === null) return true
    if (origin === new URL(request.url).origin) return true
    return extraOrigins.includes(origin)
}

function isUpgrade(request: Request): boolean {
    return request.headers.get('upgrade')?.toLowerCase() === 'websocket'
}

/** The bindings live rooms read from `env`, checked. */
export interface LiveRoomsEnv {
    readonly rooms: RoomNamespace
    readonly limiter: ConnectLimiter | undefined
}

/**
 * The declaration's bindings from a Worker `env`, or a clear error naming
 * the missing one and where to enable it. This is the server's one way to
 * reach them (the app's `Bindings` service doesn't carry them: only the
 * Worker entry and the room use them, outside Effect).
 *
 * @throws Error when the Durable Object (or a declared rate limit) binding is missing.
 */
export function liveRoomsEnv({
    decl,
    env,
}: {
    readonly decl: AnyLiveRoomsDecl
    readonly env: unknown
}): LiveRoomsEnv {
    const record = (
        typeof env === 'object' && env !== null ? env : {}
    ) as Record<string, unknown>
    const { binding, className } = decl.durableObject
    const ns = record[binding] as Partial<RoomNamespace> | undefined
    if (typeof ns?.idFromName !== 'function' || typeof ns.get !== 'function') {
        throw new Error(
            `live rooms: the Worker env has no Durable Object binding \`${binding}\` (class \`${className}\`). ` +
                'Enable live rooms in alchemy.run.ts (`liveRoomsBindings` from @alecsibilia/ui-kit/alchemy) (local workerd derives it from the resource declaration), ' +
                `and export \`${className}\` from the Worker entry.`
        )
    }
    let limiter: ConnectLimiter | undefined
    if (decl.connectLimit) {
        const value = record[decl.connectLimit.binding] as
            | Partial<ConnectLimiter>
            | undefined
        if (typeof value?.limit !== 'function') {
            throw new Error(
                `live rooms: the Worker env has no rate limit binding \`${decl.connectLimit.binding}\` ` +
                    '(declared as `connectLimit`). Add it through `liveRoomsBindings` (local workerd derives it from the resource declaration).'
            )
        }
        limiter = value as ConnectLimiter
    }
    return { rooms: ns as RoomNamespace, limiter }
}

/** Handshake headers the room needs; nothing else is forwarded. */
const FORWARDED_HEADERS = [
    'upgrade',
    'connection',
    'sec-websocket-key',
    'sec-websocket-version',
    'sec-websocket-protocol',
    'sec-websocket-extensions',
] as const

/** Options of one route call. */
export interface RouteOptions {
    /** Origins besides the request's own that may connect (the dev server's). */
    readonly extraOrigins?: readonly string[]
    /** Epoch ms (tests). */
    readonly now?: number
}

/** A 128-bit random peer id (base64url). */
export function randomPeerId(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(12))
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_')
}

/**
 * Builds the Worker route for a declaration and the app's hooks.
 * `undefined` means "not a live room path"; the Worker goes on routing.
 */
export function createLiveRoomsRoute<D extends AnyLiveRoomsDecl, Env>({
    decl,
    hooks,
}: {
    readonly decl: D
    readonly hooks: LiveRoomsHooks<D, Env>
}): (
    request: Request,
    env: Env,
    options?: RouteOptions
) => Promise<Response> | undefined {
    const typeHooks = hooks.types as Readonly<
        Record<string, RoomTypeHooks<Env, string>>
    >
    return (request, env, options = {}) => {
        const path = parseLivePath(new URL(request.url).pathname)
        if (path === undefined) return undefined
        return connect(request, env, options, path)
    }

    async function connect(
        request: Request,
        env: Env,
        options: RouteOptions,
        path: ReturnType<typeof parseLivePath>
    ): Promise<Response> {
        if (
            path === undefined ||
            path === 'Bad' ||
            !isDeclaredPath({ decl, path })
        ) {
            return text(404, 'No such room')
        }
        const type = typeHooks[path.type]
        if (!type || (type.key && !type.key(path.key)))
            return text(404, 'No such room')
        if (!isUpgrade(request))
            return text(426, 'Expected a WebSocket upgrade')
        if (
            !isAllowedOrigin({
                request,
                extraOrigins: options.extraOrigins ?? [],
            })
        ) {
            return text(403, 'Cross-origin WebSocket upgrade refused')
        }
        const bindings = liveRoomsEnv({ decl, env })
        if (bindings.limiter) {
            const ip = request.headers.get('cf-connecting-ip') ?? 'local'
            const { success } = await bindings.limiter.limit({ key: ip })
            if (!success) return text(429, 'Too many connections')
        }

        const room = roomRef({ decl, type: path.type, key: path.key })
        const ctx = { env, now: options.now ?? Date.now() }
        const user = await hooks.resolveUser(request, env)
        if (!(await type.authorize(user, room, 'join', ctx)))
            return text(403, 'Not allowed in this room')
        const caps = roomCapabilities({ decl, type: path.type })
        const access: RoomAccess =
            caps &&
            caps.docs.length > 0 &&
            (await type.authorize(user, room, 'edit', ctx))
                ? 'Editor'
                : 'Reader'

        const identity: LiveIdentity = {
            peer: randomPeerId(),
            user,
            access,
            socket:
                path._tag === 'Room'
                    ? { _tag: 'Room' }
                    : { _tag: 'Doc', doc: path.doc },
            room: { type: path.type, key: path.key },
        }
        const headers = new Headers()
        for (const name of FORWARDED_HEADERS) {
            const value = request.headers.get(name)
            if (value !== null) headers.set(name, value)
        }
        headers.set(IDENTITY_HEADER, JSON.stringify(identity))
        const ns = bindings.rooms
        return ns
            .get(ns.idFromName(room.id))
            .fetch(new Request(request.url, { method: 'GET', headers }))
    }
}
