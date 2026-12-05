import { story } from '@alecsibilia/ui-kit/test'
import { describe, expect, it } from 'bun:test'

import {
    FeedMode,
    feedPulseKey,
    feedStatusBadge,
    feedTickLabel,
    initialLiveFeedModel,
    liveFeedSubscriptions,
    shownFeed,
    updateLiveFeed,
} from './live-feed.model.ts'

import type { LiveFeedSnapshot } from '../schemas/live-feed.schema.ts'

const sampleFeed: LiveFeedSnapshot = {
    tick: 1,
    updated_at: Date.UTC(2026, 11, 4, 12, 0, 0),
    latency_ms: 400,
    events: [
        {
            id: 'evt-1-0',
            channel: 'Auction',
            summary: 'Black Lotus',
            delta: '-4.2%',
            at: Date.UTC(2026, 11, 4, 12, 0, 0),
        },
    ],
}

describe('live-feed.model (Durable Object channel subscription)', () => {
    it('subscribes to the channel while Live and drops the subscription when Paused', () => {
        const live = initialLiveFeedModel
        expect(liveFeedSubscriptions(live).map((sub) => sub.key)).toEqual([
            'channel:/live/feed',
        ])
        story(updateLiveFeed, live)
            .send({ _tag: 'ModeToggled' })
            .expectModel((m) => {
                expect(m.mode).toBe(FeedMode.Paused)
                expect(liveFeedSubscriptions(m)).toEqual([])
            })
            .expectCommands([])
            .send({ _tag: 'ModeToggled' })
            .expectModel((m) => {
                expect(m.mode).toBe(FeedMode.Live)
                expect(liveFeedSubscriptions(m).length).toBe(1)
            })
    })

    it('decodes pushed text frames into SnapshotPushed and ignores pongs / garbage', () => {
        const sub = liveFeedSubscriptions(initialLiveFeedModel)[0]!
        expect(sub._tag).toBe('Channel')
        if (sub._tag !== 'Channel') return
        const pushed = { ...sampleFeed, tick: 9 }
        expect(
            sub.receive(
                JSON.stringify({ _tag: 'FeedSnapshot', snapshot: pushed })
            )
        ).toEqual({
            _tag: 'SnapshotPushed',
            snapshot: pushed,
        })
        expect(sub.receive('pong')).toBeUndefined()
        expect(sub.onStatus?.('Open')).toEqual({
            _tag: 'ChannelChanged',
            status: 'Open',
        })
    })

    it('shows the newer of the query value and the latest push; Poll Now is a kit Refetch', () => {
        const idle = { isPending: () => false }
        const polling = { isPending: () => true }
        const fromQuery = { ...sampleFeed, tick: 4 }
        story(updateLiveFeed, initialLiveFeedModel)
            // First paint: the query's value
            .expectModel((m) => expect(shownFeed(m, fromQuery)).toBe(fromQuery))
            .send({ _tag: 'ChannelChanged', status: 'Open' })
            .expectModel((m) =>
                expect(feedStatusBadge(m, idle).label).toBe('Live · DO channel')
            )
            .send({
                _tag: 'SnapshotPushed',
                snapshot: { ...sampleFeed, tick: 5 },
            })
            .expectModel((m) =>
                expect(feedTickLabel(m, fromQuery)).toStartWith('Tick #5')
            )
            // Older pushes never replace a newer one
            .send({
                _tag: 'SnapshotPushed',
                snapshot: { ...sampleFeed, tick: 3 },
            })
            .expectModel((m) => expect(feedPulseKey(m, fromQuery)).toBe(5))
            // One read path: Poll Now refetches the liveFeed query (no server call from a Command)
            .send({ _tag: 'RefreshRequested' })
            .expectCommands([{ _tag: 'Refetch', queryId: 'planner/liveFeed' }])
            // "Polling..." is the query's meta.isPending(), not model state
            .expectModel((m) =>
                expect(feedStatusBadge(m, polling).label).toBe('Polling...')
            )
            // The refetched value lands in the <Query> (newer than the push): it shows
            .expectModel((m) =>
                expect(feedPulseKey(m, { ...sampleFeed, tick: 6 })).toBe(6)
            )
            .send({ _tag: 'ModeToggled' })
            .send({
                _tag: 'SnapshotPushed',
                snapshot: { ...sampleFeed, tick: 7 },
            })
            .expectModel((m) => {
                expect(feedPulseKey(m, fromQuery)).toBe(5)
                expect(feedStatusBadge(m, idle).label).toBe('Paused')
            })
    })
})
