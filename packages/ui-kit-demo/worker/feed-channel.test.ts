import { describe, expect, it } from 'bun:test'

import {
    channelAlarm,
    channelConnect,
    isAllowedOrigin,
    routeLiveFeed,
    type ChannelSocket,
} from './feed-channel.ts'

import { parseLiveFeedMessage } from '../src/lib/live-feed.ts'

/** A `FeedChannel` state and runtime over plain objects; `sent[i]` is what socket `i` received. */
function fakeChannel() {
    const sent: string[][] = []
    const sockets: ChannelSocket[] = []
    let alarm: number | null = null
    const ctx = {
        acceptWebSocket: (socket: ChannelSocket) => {
            sockets.push(socket)
        },
        getWebSockets: () => sockets,
        setWebSocketAutoResponse: () => {},
        storage: {
            getAlarm: async () => alarm,
            setAlarm: async (at: number) => {
                alarm = at
            },
        },
    }
    let now = Date.UTC(2026, 11, 4, 12, 0, 1)
    const runtime = {
        newPair: () => {
            const box: string[] = []
            sent.push(box)
            const end = { send: (m: string) => box.push(m), close: () => {} }
            return { client: end, server: end }
        },
        switchingProtocols: () => new Response(null, { status: 200 }),
        autoResponse: () => ({}),
        now: () => now,
    }
    return {
        ctx,
        runtime,
        sent,
        alarm: () => alarm,
        advance: (ms: number) => {
            now += ms
        },
        drop: () => sockets.splice(0),
    }
}

describe('the live feed Durable Object (FeedChannel) and its Worker route', () => {
    it('sends a snapshot on connect, pushes on the alarm only while sockets are open', async () => {
        const ch = fakeChannel()
        const upgrade = new Request('https://x/live/feed', {
            headers: { Upgrade: 'websocket' },
        })
        await channelConnect(ch.ctx, ch.runtime, upgrade)
        expect(ch.sent[0]).toHaveLength(1)
        expect(parseLiveFeedMessage(ch.sent[0]?.[0] ?? '')?._tag).toBe(
            'FeedSnapshot'
        )
        expect(ch.alarm()).toBe(Date.UTC(2026, 11, 4, 12, 0, 4))

        ch.advance(3000)
        await channelAlarm(ch.ctx, ch.runtime)
        expect(ch.sent[0]).toHaveLength(2)
        expect(ch.alarm()).toBe(Date.UTC(2026, 11, 4, 12, 0, 8))

        ch.drop()
        const before = ch.alarm()
        ch.advance(4000)
        await channelAlarm(ch.ctx, ch.runtime)
        // Not re-armed: it fired and nobody listens.
        expect(ch.alarm()).toBe(before)

        const plain = await channelConnect(
            ch.ctx,
            ch.runtime,
            new Request('https://x/live/feed')
        )
        expect(plain.status).toBe(426)
    })

    it('routes only same-origin /live/feed upgrades to the one market object', async () => {
        const seen: string[] = []
        const env = {
            FEED_CHANNEL: {
                idFromName: (name: string) => name,
                get: (id: unknown) => ({
                    fetch: async () => {
                        seen.push(String(id))
                        return new Response(null, { status: 204 })
                    },
                }),
            },
        }
        expect(routeLiveFeed(new Request('https://x/'), env)).toBeUndefined()
        const plain = await routeLiveFeed(
            new Request('https://x/live/feed'),
            env
        )
        expect(plain?.status).toBe(426)
        await routeLiveFeed(
            new Request('https://x/live/feed', {
                headers: { Upgrade: 'websocket' },
            }),
            env
        )
        expect(seen).toEqual(['market'])

        const cross = await routeLiveFeed(
            new Request('https://x/live/feed', {
                headers: {
                    Upgrade: 'websocket',
                    Origin: 'https://evil.example',
                },
            }),
            env
        )
        expect(cross?.status).toBe(403)
        // Never reached the object.
        expect(seen).toEqual(['market'])
    })

    it('Origin check: same origin, the dev server origins, or no Origin (non-browser)', () => {
        const at = (url: string, origin?: string) =>
            new Request(url, { headers: origin ? { Origin: origin } : {} })
        const feed = 'https://demo.example/live/feed'
        expect(
            isAllowedOrigin({
                request: at(feed, 'https://demo.example'),
                extraOrigins: [],
            })
        ).toBe(true)
        expect(
            isAllowedOrigin({
                request: at(feed, 'https://evil.example'),
                extraOrigins: [],
            })
        ).toBe(false)
        expect(
            isAllowedOrigin({
                request: at(feed, 'http://demo.example'),
                extraOrigins: [],
            })
        ).toBe(false)
        expect(isAllowedOrigin({ request: at(feed), extraOrigins: [] })).toBe(
            true
        )
        const dev = ['http://127.0.0.1:5400']
        const side = 'http://127.0.0.1:5450/live/feed'
        expect(
            isAllowedOrigin({
                request: at(side, 'http://127.0.0.1:5400'),
                extraOrigins: dev,
            })
        ).toBe(true)
        expect(
            isAllowedOrigin({
                request: at(side, 'http://127.0.0.1:5173'),
                extraOrigins: dev,
            })
        ).toBe(false)
    })
})
