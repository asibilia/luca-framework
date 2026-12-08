import { createRoomCore, type RoomCore } from './room.ts'
import { createLiveRoomsRoute, type RouteOptions } from './route.ts'
import type {
    LiveRoomsHooks,
    RoomRuntime,
    RoomSocket,
    RoomState,
} from './types.ts'

/**
 * `@alecsibilia/ui-kit/live/server`: live rooms on Cloudflare (Durable Objects with
 * hibernating WebSockets). An app declares its room types once
 * (`declareLiveRooms`, `@alecsibilia/ui-kit/live`), supplies hooks here, mounts the
 * route in its Worker and exports the room class:
 *
 * ```ts
 * // worker/live.ts
 * export const liveRooms = createLiveRooms({ decl: LIVE_ROOMS, hooks: {
 *   resolveUser: (request, env) => ...,              // the app's session
 *   types: {
 *     page: { authorize: (_user, _room, action) => action === "join" },
 *     plan: {
 *       authorize: (user, room, action, { env }) => ...,  // owner + members
 *       docs: { notes: { seed: ..., persist: { run: ... } } },
 *     },
 *   },
 * } });
 * // worker/index.ts
 * export const LiveRoom = liveRooms.RoomObject;          // the declared className
 * const live = liveRooms.route(request, env); if (live) return live;
 * ```
 *
 * Guide, client contract and costs: `packages/ui-kit/docs/ui-kit-live-rooms.md`.
 */
import { withLocalD1 } from '../../logic/local-d1.ts'
import type { AnyLiveRoomsDecl } from '../declaration.ts'
import { LIVE_PING } from '../protocol.ts'

export * from './types.ts'
export {
    createRoomCore,
    DEFAULT_RECHECK_EDIT_MS,
    MAX_DOC_FRAME,
    RATE,
    type RoomCore,
} from './room.ts'
export {
    createLiveRoomsRoute,
    isAllowedOrigin,
    liveRoomsEnv,
    randomPeerId,
    type LiveRoomsEnv,
    type RouteOptions,
} from './route.ts'
export { COMPACT_AFTER_ROWS, DEFAULT_DOC_MAX_BYTES } from './doc-store.ts'

declare const WebSocketPair: new () => { 0: RoomSocket; 1: RoomSocket }
declare const WebSocketRequestResponsePair: new (
    request: string,
    response: string
) => unknown

/** The runtime in workerd (only constructed inside the room object). */
export function workerdRoomRuntime(): RoomRuntime {
    return {
        newPair: () => {
            const pair = new WebSocketPair()
            return { client: pair[0], server: pair[1] }
        },
        switchingProtocols: (client) =>
            new Response(null, {
                status: 101,
                webSocket: client,
            } as ResponseInit),
        autoResponse: (request, response) =>
            new WebSocketRequestResponsePair(request, response),
        now: () => Date.now(),
        setTimeout: (fn, ms) => setTimeout(fn, ms),
        randomId: () => crypto.randomUUID(),
    }
}

/** The Durable Object class shape workerd constructs (`new RoomObject(ctx, env)`). */
export interface RoomObjectClass {
    new (
        ctx: RoomState,
        env: unknown
    ): {
        fetch(request: Request): Promise<Response>
        webSocketMessage(
            socket: RoomSocket,
            message: string | ArrayBuffer
        ): Promise<void>
        webSocketClose(socket: RoomSocket, code: number): Promise<void>
        webSocketError(socket: RoomSocket): Promise<void>
        alarm(): Promise<void>
    }
}

export interface LiveRooms<D extends AnyLiveRoomsDecl, Env> {
    readonly decl: D
    /** The Worker route: a `Response` for `/live/room/*`, `undefined` for anything else. */
    readonly route: (
        request: Request,
        env: Env,
        options?: RouteOptions
    ) => Promise<Response> | undefined
    /** The room Durable Object class. Export it from the Worker entry as `decl.durableObject.className`. */
    readonly RoomObject: RoomObjectClass
}

/**
 * Builds live rooms from the declaration and the app's hooks. Throws at
 * startup when the hooks don't cover the declaration (a room type without
 * hooks, hooks for an undeclared type or doc).
 *
 * @param decl - `declareLiveRooms(...)` (shared with the client and Alchemy)
 * @param hooks - `resolveUser`, and per type `authorize` (+ `key`, doc `seed` / `persist`)
 */
export function createLiveRooms<D extends AnyLiveRoomsDecl, Env>({
    decl,
    hooks,
}: {
    readonly decl: D
    readonly hooks: LiveRoomsHooks<D, Env>
}): LiveRooms<D, Env> {
    const declared = Object.keys(decl.types)
    const given = Object.keys(hooks.types)
    for (const type of declared) {
        if (!given.includes(type))
            throw new Error(
                `createLiveRooms: no hooks for declared room type "${type}"`
            )
    }
    for (const type of given) {
        if (!declared.includes(type)) {
            throw new Error(
                `createLiveRooms: hooks for room type "${type}", which declareLiveRooms doesn't declare`
            )
        }
        const docs =
            (hooks.types as Record<string, { docs?: Record<string, unknown> }>)[
                type
            ]?.docs ?? {}
        for (const doc of Object.keys(docs)) {
            if (!(decl.types[type]?.docs ?? []).includes(doc)) {
                throw new Error(
                    `createLiveRooms: hooks for doc "${doc}" of "${type}", which isn't declared`
                )
            }
        }
    }

    // Why a class: Cloudflare constructs a Durable Object with `new`. A thin
    // shell over `createRoomCore` (same approved exception as `FeedChannel`).
    class RoomObject {
        readonly core: RoomCore
        constructor(ctx: RoomState, env: unknown) {
            const runtime = workerdRoomRuntime()
            ctx.setWebSocketAutoResponse(
                runtime.autoResponse(LIVE_PING.request, LIVE_PING.response)
            )
            this.core = createRoomCore({
                decl,
                hooks,
                state: ctx,
                // workerd gives a Durable Object its raw env: swap in a
                // given local sqlite file, as the Worker does (local only).
                env: withLocalD1(env) as Env,
                runtime,
            })
        }
        fetch(request: Request): Promise<Response> {
            return this.core.fetch(request)
        }
        webSocketMessage(
            socket: RoomSocket,
            message: string | ArrayBuffer
        ): Promise<void> {
            return this.core.message(socket, message)
        }
        webSocketClose(socket: RoomSocket, code: number): Promise<void> {
            return this.core.close(socket, code)
        }
        webSocketError(socket: RoomSocket): Promise<void> {
            return this.core.close(socket, 1011)
        }
        alarm(): Promise<void> {
            return this.core.alarm()
        }
    }

    return { decl, route: createLiveRoomsRoute({ decl, hooks }), RoomObject }
}
