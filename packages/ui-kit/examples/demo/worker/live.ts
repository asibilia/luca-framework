import { createLiveRooms } from '@alecsibilia/ui-kit/live/server'

import { routeLiveFeed } from './feed-channel.ts'

import { LIVE_ROOMS } from '../src/live-rooms.ts'
import { liveRoomHooks } from '../src/server/room-hooks.ts'

/**
 * The demo's Durable Object routes: the live feed's socket (`/live/feed`)
 * and the live rooms (`/live/room/*`; the declaration plus the app's
 * hooks). `createWorker` asks it first; the kit's dev side Worker asks it
 * under `vite dev`, with the dev server's origins.
 */
export const liveRooms = createLiveRooms({
    decl: LIVE_ROOMS,
    hooks: liveRoomHooks,
})

export function routeLive(
    request: Request,
    env: unknown,
    extraOrigins?: readonly string[]
): Promise<Response> | undefined {
    return (
        routeLiveFeed(request, env, extraOrigins) ??
        liveRooms.route(
            request,
            env,
            extraOrigins ? { extraOrigins } : undefined
        )
    )
}
