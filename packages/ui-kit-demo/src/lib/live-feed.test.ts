import { describe, expect, it } from 'bun:test'

import {
    FEED_INTERVAL_MS,
    feedMessageAt,
    feedSnapshotAt,
    parseLiveFeedMessage,
} from './live-feed.ts'

describe('the live feed wire (clock-derived snapshots)', () => {
    it('derives the feed from the clock: same instant, same snapshot', () => {
        const at = Date.UTC(2026, 11, 4, 12, 0, 0)
        expect(feedSnapshotAt(at)).toEqual(feedSnapshotAt(at))
        expect(feedSnapshotAt(at + FEED_INTERVAL_MS).tick).toBe(
            feedSnapshotAt(at).tick + 1
        )
        const snapshot = feedSnapshotAt(at)
        expect(snapshot.events.map((e) => e.at)).toEqual(
            [0, 1, 2, 3].map((i) => (snapshot.tick - i) * FEED_INTERVAL_MS)
        )
    })

    it('parses the snake_case wire frames and ignores anything else', () => {
        const message = feedMessageAt(Date.UTC(2026, 11, 4))
        expect(Object.keys(message.snapshot).sort()).toEqual([
            'events',
            'latency_ms',
            'tick',
            'updated_at',
        ])
        expect(parseLiveFeedMessage(JSON.stringify(message))).toEqual(message)
        expect(parseLiveFeedMessage('pong')).toBeUndefined()
        expect(
            parseLiveFeedMessage(
                '{"_tag":"FeedSnapshot","snapshot":{"tick":"x"}}'
            )
        ).toBeUndefined()
    })
})
