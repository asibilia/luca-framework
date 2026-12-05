import {
    channel,
    matchTag,
    refetch,
    type ChannelStatus,
    type RefetchCommand,
    type Subscription,
} from '@alecsibilia/ui-kit/logic'

import { formatClock } from './format.model.ts'

import { FEED_CHANNEL_PATH, parseLiveFeedMessage } from '../lib/live-feed.ts'
import type { plannerQueries } from '../queries/planner.queries.ts'
import type {
    FeedEvent,
    LiveFeedSnapshot,
} from '../schemas/live-feed.schema.ts'

export const FeedMode = {
    Live: 'Live',
    Paused: 'Paused',
} as const

export type FeedMode = (typeof FeedMode)[keyof typeof FeedMode]

/** State of the Durable Object channel while the feed is Live. */
export const FeedConnection = {
    Connecting: 'Connecting',
    Open: 'Open',
    Closed: 'Closed',
} as const

export type FeedConnection =
    (typeof FeedConnection)[keyof typeof FeedConnection]

/**
 * UI state plus the latest snapshot the Durable Object pushed (server data
 * that arrived as a Message). The first paint and every "Poll Now" are the
 * `liveFeed` `<Query>` value; the view shows whichever is newer
 * (`shownFeed`). Never seeded from the query.
 */
export interface LiveFeedModel {
    readonly mode: FeedMode
    readonly connection: FeedConnection
    readonly pushed: Pushed
}

/** The latest channel push, if any. */
export type Pushed =
    | { readonly _tag: 'Nothing' }
    | { readonly _tag: 'Snapshot'; readonly snapshot: LiveFeedSnapshot }

export type LiveFeedMsg =
    | { readonly _tag: 'ModeToggled' }
    | { readonly _tag: 'RefreshRequested' }
    | { readonly _tag: 'SnapshotPushed'; readonly snapshot: LiveFeedSnapshot }
    | { readonly _tag: 'ChannelChanged'; readonly status: ChannelStatus }

/**
 * "Poll Now" is the kit's `Refetch` of the `liveFeed` query: one read path.
 * The refreshed value lands in the `<Query>` in place; "Polling..." is the
 * query's own `meta.isPending()`; a failed poll is the `<Query>`'s error
 * view (with its own "Try again").
 */
export type LiveFeedCommand = RefetchCommand

const plannerRefetch = refetch<typeof plannerQueries>('planner')

export const initialLiveFeedModel: LiveFeedModel = {
    mode: FeedMode.Live,
    connection: FeedConnection.Connecting,
    pushed: { _tag: 'Nothing' },
}

export function updateLiveFeed(
    model: LiveFeedModel,
    msg: LiveFeedMsg
): readonly [LiveFeedModel, readonly LiveFeedCommand[]] {
    return matchTag(msg, {
        // Pausing removes the channel subscription; resuming adds it back.
        ModeToggled: () => [
            model.mode === FeedMode.Live
                ? { ...model, mode: FeedMode.Paused }
                : {
                      ...model,
                      mode: FeedMode.Live,
                      connection: FeedConnection.Connecting,
                  },
            [],
        ],

        RefreshRequested: () => [model, [plannerRefetch('liveFeed')]],

        SnapshotPushed: ({ snapshot }) => {
            if (model.mode !== FeedMode.Live) return [model, []]
            if (
                model.pushed._tag === 'Snapshot' &&
                snapshot.tick < model.pushed.snapshot.tick
            ) {
                return [model, []]
            }
            return [{ ...model, pushed: { _tag: 'Snapshot', snapshot } }, []]
        },

        ChannelChanged: ({ status }) => [{ ...model, connection: status }, []],
    })
}

/**
 * While Live, the feed listens to the Durable Object channel; Paused, it
 * listens to nothing (the kit closes the socket).
 */
export function liveFeedSubscriptions(
    model: LiveFeedModel
): readonly Subscription<LiveFeedMsg>[] {
    if (model.mode !== FeedMode.Live) return []
    return [
        channel(
            FEED_CHANNEL_PATH,
            parseLiveFeedMessage,
            (message): LiveFeedMsg => ({
                _tag: 'SnapshotPushed',
                snapshot: message.snapshot,
            }),
            {
                frames: 'text',
                onStatus: (status): LiveFeedMsg => ({
                    _tag: 'ChannelChanged',
                    status,
                }),
            }
        ),
    ]
}

// ---------------------------------------------------------------------------
// Selectors for the live feed view (its JSX makes no decisions).
// ---------------------------------------------------------------------------

/**
 * The snapshot on screen: the query's (first paint, "Poll Now") or the
 * latest push, whichever has the newer tick.
 */
export function shownFeed(
    model: LiveFeedModel,
    fromQuery: LiveFeedSnapshot
): LiveFeedSnapshot {
    return model.pushed._tag === 'Snapshot' &&
        model.pushed.snapshot.tick > fromQuery.tick
        ? model.pushed.snapshot
        : fromQuery
}

export function feedCardTone(model: LiveFeedModel): 'success' | 'default' {
    return model.mode === FeedMode.Live ? 'success' : 'default'
}

/** Read-side of the feed `<Query>`'s `meta` (structural, so this file imports no kit view types). */
export interface FeedQueryMeta {
    readonly isPending: () => boolean
}

/** Status badge; `meta.isPending()` is a "Poll Now" refetch in flight. */
export function feedStatusBadge(
    model: LiveFeedModel,
    meta: FeedQueryMeta
): {
    readonly label: string
    readonly tone: 'success' | 'warning' | 'info'
} {
    if (meta.isPending()) return { label: 'Polling...', tone: 'info' }
    if (model.mode !== FeedMode.Live)
        return { label: 'Paused', tone: 'warning' }
    return CONNECTION_BADGES[model.connection]
}

/** "Poll Now" is disabled while its refetch runs. */
export function isPollDisabled(meta: FeedQueryMeta): boolean {
    return meta.isPending()
}

const CONNECTION_BADGES: {
    readonly [K in FeedConnection]: {
        readonly label: string
        readonly tone: 'success' | 'warning' | 'info'
    }
} = {
    Connecting: { label: 'Connecting...', tone: 'info' },
    Open: { label: 'Live · DO channel', tone: 'success' },
    Closed: { label: 'Reconnecting...', tone: 'warning' },
}

export function feedToggleLabel(model: LiveFeedModel): string {
    return model.mode === FeedMode.Live ? 'Pause' : 'Resume'
}

/** `Tick #N · HH:MM:SS UTC`. */
export function feedTickLabel(
    model: LiveFeedModel,
    fromQuery: LiveFeedSnapshot
): string {
    const feed = shownFeed(model, fromQuery)
    return `Tick #${feed.tick} · ${formatClock(feed.updated_at)}`
}

/** `Read in Nms` (the first frame's server read). */
export function feedLatencyLabel(
    model: LiveFeedModel,
    fromQuery: LiveFeedSnapshot
): string {
    return `Read in ${shownFeed(model, fromQuery).latency_ms}ms`
}

/** Rows on screen (keyed by event id in the table). */
export function feedEvents(
    model: LiveFeedModel,
    fromQuery: LiveFeedSnapshot
): readonly FeedEvent[] {
    return shownFeed(model, fromQuery).events
}

/** Pulse key: changes on every new tick shown. */
export function feedPulseKey(
    model: LiveFeedModel,
    fromQuery: LiveFeedSnapshot
): number {
    return shownFeed(model, fromQuery).tick
}

export function feedChannelTone(
    feedChannel: FeedEvent['channel']
): 'violet' | 'info' | 'warning' {
    return CHANNEL_TONES[feedChannel]
}

const CHANNEL_TONES: {
    readonly [K in FeedEvent['channel']]: 'violet' | 'info' | 'warning'
} = {
    Raid: 'violet',
    Sim: 'info',
    Auction: 'warning',
}
