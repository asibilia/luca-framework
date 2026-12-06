/**
 * The live feed, as pure functions shared by the server function
 * (`loadLiveFeed`, first paint), the `FeedChannel` Durable Object (pushes)
 * and the browser (frame parsing). No Effect, no Solid, no DOM: it loads in
 * workerd, the Durable Object and the client bundle alike.
 *
 * The feed is derived from the clock: the snapshot at an instant is a
 * function of that instant, so reading it writes nothing (the round-1
 * version bumped a D1 counter on every read and poll).
 *
 * Wire types: `live-feed.schema.ts`.
 */
import type {
    FeedEvent,
    LiveFeedMessage,
    LiveFeedSnapshot,
} from '../schemas/live-feed.schema.ts'

/** The WebSocket endpoint the Worker hands to the `FeedChannel` Durable Object. */
export const FEED_CHANNEL_PATH = '/live/feed'

/** How often the Durable Object pushes a snapshot while a socket is open. */
export const FEED_INTERVAL_MS = 4000

/** The ping a client may send; the runtime answers `pong` without waking the object. */
export const FEED_PING = { request: 'ping', response: 'pong' } as const

/** Events per snapshot. */
const FEED_WINDOW = 4

const FEED_ROTATION: readonly Omit<FeedEvent, 'id' | 'at'>[] = [
    { channel: 'Auction', summary: 'Black Lotus (x5)', delta: '-4.2% (62g)' },
    {
        channel: 'Raid',
        summary: 'Naxxramas · Maexxna Cleared',
        delta: 'Wraith Blade',
    },
    {
        channel: 'Sim',
        summary: 'Elemental P6 Profile #418',
        delta: '+34.6 DPS',
    },
    {
        channel: 'Auction',
        summary: 'Flask of Supreme Power',
        delta: '+2.1% (148g)',
    },
    {
        channel: 'Raid',
        summary: 'Naxxramas · Sapphiron Down',
        delta: 'Restrained Essence',
    },
    { channel: 'Sim', summary: 'Nature Crit Cap Sweep', delta: '+18.2 DPS' },
    {
        channel: 'Auction',
        summary: 'Brilliant Wizard Oil',
        delta: '-1.8% (24g)',
    },
    { channel: 'Raid', summary: "AQ40 · C'Thun Speedrun", delta: '38m 14s' },
]

/**
 * The feed at `nowMs` (epoch ms, from the caller's clock: Effect `Clock`
 * on the server, `Date.now()` in the Durable Object's handler, never
 * module scope). Newest event first, one event per interval.
 *
 * @param nowMs - the instant, epoch ms
 * @param latencyMs - what the snapshot reports as its fetch latency
 *
 * @example
 * ```ts
 * feedSnapshotAt(8_000).tick; // 2
 * ```
 */
export function feedSnapshotAt(nowMs: number, latencyMs = 0): LiveFeedSnapshot {
    const tick = Math.floor(nowMs / FEED_INTERVAL_MS)
    const events: FeedEvent[] = []
    for (let i = 0; i < FEED_WINDOW; i += 1) {
        const eventTick = tick - i
        const base = FEED_ROTATION[eventTick % FEED_ROTATION.length]
        if (base === undefined) continue
        events.push({
            id: `evt-${eventTick}`,
            channel: base.channel,
            summary: base.summary,
            delta: base.delta,
            at: eventTick * FEED_INTERVAL_MS,
        })
    }
    return { tick, updated_at: nowMs, latency_ms: latencyMs, events }
}

/** The frame the Durable Object sends for `nowMs`. */
export function feedMessageAt(nowMs: number): LiveFeedMessage {
    return { _tag: 'FeedSnapshot', snapshot: feedSnapshotAt(nowMs) }
}

/** The next push time after `nowMs`: the start of the next tick. */
export function nextFeedPushAt(nowMs: number): number {
    return (Math.floor(nowMs / FEED_INTERVAL_MS) + 1) * FEED_INTERVAL_MS
}

const CHANNELS: ReadonlySet<string> = new Set(['Auction', 'Raid', 'Sim'])

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
}

function isFeedEvent(value: unknown): value is FeedEvent {
    return (
        isRecord(value) &&
        typeof value.id === 'string' &&
        typeof value.channel === 'string' &&
        CHANNELS.has(value.channel) &&
        typeof value.summary === 'string' &&
        typeof value.delta === 'string' &&
        typeof value.at === 'number'
    )
}

function isSnapshot(value: unknown): value is LiveFeedSnapshot {
    return (
        isRecord(value) &&
        Number.isInteger(value.tick) &&
        typeof value.updated_at === 'number' &&
        Number.isInteger(value.latency_ms) &&
        Array.isArray(value.events) &&
        value.events.every(isFeedEvent)
    )
}

/**
 * Parses one `/live/feed` text frame (browser side; no Effect in the
 * client). Anything that isn't a well-formed message (a `pong`, garbage)
 * is `undefined`, which a subscription ignores.
 */
export function parseLiveFeedMessage(
    text: string
): LiveFeedMessage | undefined {
    let value: unknown
    try {
        value = JSON.parse(text)
    } catch {
        return undefined
    }
    if (!isRecord(value) || value._tag !== 'FeedSnapshot') return undefined
    if (!isSnapshot(value.snapshot)) return undefined
    return { _tag: 'FeedSnapshot', snapshot: value.snapshot }
}
