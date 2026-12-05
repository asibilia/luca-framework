import type {
    PlainTaggedError,
    ValidationFailed,
} from '@alecsibilia/ui-kit/server'
import { Schema } from 'effect'

/**
 * The live feed's wire format: what `loadLiveFeed` (GET server function,
 * the first paint) returns and what the `FeedChannel` Durable Object
 * pushes over the `/live/feed` WebSocket afterwards.
 *
 * Times are epoch milliseconds (UTC); views format them with selectors
 * from `format.model.ts`. The browser imports this file type-only (Effect
 * stays on the server); it parses socket frames with `parseLiveFeedMessage`
 * from `live-feed.ts`, which has no Effect.
 *
 * Protocol (`/live/feed`, same origin, `ws:` / `wss:`):
 * - client opens the socket; the Durable Object answers with one
 *   `FeedSnapshot` straight away, then one every `FEED_INTERVAL_MS` while
 *   at least one socket is open;
 * - client may send the text `ping` at any time; the runtime answers
 *   `pong` without waking the Durable Object (hibernation auto-response);
 * - any other client frame is ignored. The server never closes a socket
 *   except when the client does; a client reconnects with backoff and
 *   needs no catch-up (each snapshot is the whole current state).
 */

export const FeedChannelSchema = Schema.Literals(['Auction', 'Raid', 'Sim'])

export const FeedEventSchema = Schema.Struct({
    id: Schema.String,
    channel: FeedChannelSchema,
    summary: Schema.String,
    delta: Schema.String,
    /** When the event happened, epoch ms. */
    at: Schema.Number,
})

export const LiveFeedSnapshotSchema = Schema.Struct({
    /** `floor(updatedAt / FEED_INTERVAL_MS)`: the same everywhere for one instant. */
    tick: Schema.Int,
    /** When the snapshot was taken, epoch ms. */
    updated_at: Schema.Number,
    latency_ms: Schema.Int,
    events: Schema.Array(FeedEventSchema),
})

/** Server → client frames on `/live/feed` (JSON text). */
export const LiveFeedMessageSchema = Schema.Union([
    Schema.TaggedStruct('FeedSnapshot', { snapshot: LiveFeedSnapshotSchema }),
])

export type FeedChannel = typeof FeedChannelSchema.Type
export type FeedEvent = typeof FeedEventSchema.Type
export type LiveFeedSnapshot = typeof LiveFeedSnapshotSchema.Type
export type LiveFeedMessage = typeof LiveFeedMessageSchema.Type

export class FeedUnavailable extends Schema.TaggedError<FeedUnavailable>()(
    'FeedUnavailable',
    {
        message: Schema.String,
    }
) {}

export type LiveFeedError = PlainTaggedError<FeedUnavailable | ValidationFailed>

/** `loadLiveFeed` input: nothing, or the caller's tick (decoded, unused). */
export const LoadLiveFeedInput = Schema.UndefinedOr(
    Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
)
