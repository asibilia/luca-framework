import type { ResultValue } from '@alecsibilia/ui-kit/logic'
import { GET, sharedRead } from '@alecsibilia/ui-kit/server'

import type {
    LiveFeedError,
    LiveFeedSnapshot,
} from '../../schemas/live-feed.schema.ts'
import { runRead } from '../layer.ts'
import { getLiveFeedProgram } from '../programs/live-feed.programs.ts'

/**
 * The live feed's first paint. Later snapshots arrive over the `/live/feed`
 * WebSocket (`FeedChannel` Durable Object; wire format in
 * `schemas/live-feed.schema.ts`). The optional tick is decoded and ignored.
 * Shared, 2 s at the edge (8 s stale): first paint only, the Durable
 * Object pushes fresh frames right after.
 */
export const loadLiveFeed = GET(
    async (
        clientTick?: number
    ): Promise<ResultValue<LiveFeedSnapshot, LiveFeedError>> => {
        'use server'
        return runRead({
            policy: sharedRead<LiveFeedSnapshot>({
                maxAgeSec: 2,
                staleWhileRevalidateSec: 8,
                tags: () => ['live-feed'],
            }),
            program: getLiveFeedProgram(clientTick),
        })
    }
)
