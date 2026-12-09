/**
 * The demo's Durable Object classes, and nothing else: the Worker entry
 * re-exports them for workerd, and the kit's dev side Worker does the same
 * under `vite dev` (a Worker module's named exports must all be classes or
 * handlers).
 */
import { liveRooms } from './live.ts'

export { FeedChannel } from './feed-channel.ts'

/** The live room Durable Object (`LIVE_ROOMS.durableObject.className`). */
export const LiveRoom = liveRooms.RoomObject
