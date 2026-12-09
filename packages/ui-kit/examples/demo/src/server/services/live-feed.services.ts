import { Clock, Context, Effect, Layer } from 'effect'

import { DEMO_LATENCY_MS } from './planner.services.ts'

import { feedSnapshotAt } from '../../lib/live-feed.ts'
import {
    FeedUnavailable,
    type LiveFeedSnapshot,
} from '../../schemas/live-feed.schema.ts'

// ---------------------------------------------------------------------------
// MarketFeed: the first paint of the live feed (later frames come from the
// `FeedChannel` Durable Object). Derived from the clock (no counter write).
// ---------------------------------------------------------------------------

interface MarketFeedShape {
    readonly fetchLatest: () => Effect.Effect<LiveFeedSnapshot, FeedUnavailable>
}

const FEED_DELAY_MS = DEMO_LATENCY_MS.feed

const fetchLatestFeed = Effect.fn('MarketFeed.fetchLatest')(function* () {
    yield* Effect.sleep(FEED_DELAY_MS)
    return feedSnapshotAt(yield* Clock.currentTimeMillis, FEED_DELAY_MS)
})

export class MarketFeed extends Context.Service<MarketFeed, MarketFeedShape>()(
    '@luca/ui-kit-demo/server/MarketFeed'
) {
    static readonly layer = Layer.succeed(MarketFeed, {
        fetchLatest: fetchLatestFeed,
    })
}
