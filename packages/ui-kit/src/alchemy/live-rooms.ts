/**
 * Alchemy for live rooms: the Worker bindings a live rooms declaration
 * needs, made from that one declaration (`declareLiveRooms`,
 * `@alecsibilia/ui-kit/live`). An app spreads them into its Worker's `env` in
 * `alchemy.run.ts`; Alchemy creates the SQLite-backed Durable Object
 * namespace (and writes its class migration) and the rate limit.
 *
 * @example
 * ```ts
 * const worker = yield* Cloudflare.Worker("App", {
 *   main: "./dist/server/server.js",
 *   env: { DB: db, ...liveRoomsBindings(LIVE_ROOMS) },
 * });
 * ```
 */
import * as Cloudflare from '@alchemy.run/cloudflare'

import type { AnyLiveRoomsDecl } from '../live/declaration.ts'

/** The `env` entries for a declaration: the room namespace, and the connect limit when declared. */
export function liveRoomsBindings(decl: AnyLiveRoomsDecl) {
    const { binding, className } = decl.durableObject
    const rooms = { [binding]: Cloudflare.DurableObject(className) }
    if (!decl.connectLimit) return rooms
    const limit = decl.connectLimit
    return {
        ...rooms,
        [limit.binding]: Cloudflare.RateLimit(limit.binding, {
            namespaceId: limit.namespaceId,
            simple: { limit: limit.limit, period: limit.period },
        }),
    }
}
