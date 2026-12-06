import { describe, expect, it } from 'bun:test'

import type { ViewerChannelLike } from './room-hub.ts'

import {
    hubWithFakes,
    peer,
    presenceFrame,
    welcomeFrame,
} from '../../testing/live-client-fakes.ts'
import { LIVE_TIMING } from '../live/protocol.ts'

/**
 * The page's room hub: one ref-counted socket per room per page, shared by
 * every island and subscription on it. Fake sockets and a manual clock.
 */

describe('room hub: one ref-counted socket per room per page', () => {
    it('shares one socket per room; the last release closes it', () => {
        const { hub, sockets } = hubWithFakes()
        const a = hub.acquire('/live/room/board/x')
        const b = hub.acquire('/live/room/board/x')
        const c = hub.acquire('/live/room/lobby/home')
        expect(sockets.map((s) => s.path)).toEqual([
            '/live/room/board/x',
            '/live/room/lobby/home',
        ])
        a.release()
        a.release() // idempotent
        expect(sockets[0].closed).toBe(false)
        b.release()
        expect(sockets[0].closed).toBe(true)
        expect(hub.paths()).toEqual(['/live/room/lobby/home'])
        c.release()
        expect(hub.paths()).toEqual([])
    })

    it('a hold parks rooms across a page swap: re-acquired rooms keep their socket, the rest close on release', () => {
        const { hub, sockets } = hubWithFakes()
        const board = hub.acquire('/live/room/board/x')
        const page = hub.acquire('/live/room/lobby/home')
        sockets[0].open()
        sockets[0].receive(welcomeFrame('me'))
        const release = hub.hold()
        // The old page's islands go...
        board.release()
        page.release()
        expect(sockets.map((s) => s.closed)).toEqual([false, false])
        // ...the next page's islands take the board room back: same socket, its welcome kept.
        const again = hub.acquire('/live/room/board/x')
        expect(sockets.length).toBe(2)
        expect(again.welcome()?.self).toBe('me')
        release()
        release() // idempotent
        expect(sockets[0].closed).toBe(false)
        expect(sockets[1].closed).toBe(true)
        expect(hub.paths()).toEqual(['/live/room/board/x'])
        // Without a hold, the last release closes at once again.
        again.release()
        expect(sockets[0].closed).toBe(true)
    })

    it('nested holds: rooms close only when the last hold ends', () => {
        const { hub, sockets } = hubWithFakes()
        const a = hub.acquire('/live/room/lobby/a')
        const first = hub.hold()
        const second = hub.hold()
        a.release()
        first()
        expect(sockets[0].closed).toBe(false)
        second()
        expect(sockets[0].closed).toBe(true)
    })

    it('parses frames once, fans them out, keeps welcome + presence for late users', () => {
        const { hub, sockets } = hubWithFakes()
        const first = hub.acquire('/live/room/board/x')
        const seen: string[] = []
        first.onFrame((f) => seen.push(f.t))
        sockets[0].open()
        sockets[0].receive(welcomeFrame('me'))
        sockets[0].receive(presenceFrame([peer('me'), peer('you')]))
        sockets[0].receive('pong')
        sockets[0].receive('{"t":"cursors","c":[["you",10,20]]}')
        expect(seen).toEqual(['welcome', 'presence', 'cursors'])
        const late = hub.acquire('/live/room/board/x')
        expect(late.welcome()?.self).toBe('me')
        expect(late.presence()?.peers.length).toBe(2)
        expect(late.send('l')).toBe(true)
        expect(sockets[0].sent).toEqual(['l'])
    })

    it('drops sends while not open; reports status at once and on change', () => {
        const { hub, sockets } = hubWithFakes()
        const h = hub.acquire('/live/room/board/x')
        const statuses: string[] = []
        h.onStatus((s) => statuses.push(s))
        expect(h.send('c 1 2')).toBe(false)
        sockets[0].open()
        sockets[0].drop()
        expect(statuses).toEqual(['Connecting', 'Open', 'Closed'])
        expect(h.welcome()).toBeUndefined()
    })

    it('reconnects with jittered backoff; 4403 (access changed) reconnects at once', () => {
        const { hub, clock, sockets } = hubWithFakes()
        hub.acquire('/live/room/board/x')
        sockets[0].drop()
        // random 0 -> half the step
        expect(clock.pending()).toEqual([LIVE_TIMING.RECONNECT_MIN_MS / 2])
        clock.advance(500)
        expect(sockets.length).toBe(2)
        sockets[1].drop()
        expect(clock.pending()).toEqual([1000]) // doubled step, half fixed
        clock.advance(1000)
        sockets[2].open()
        sockets[2].drop(4403)
        expect(clock.pending()).toEqual([0])
        clock.advance(0)
        expect(sockets.length).toBe(4)
    })

    it('viewer changed: reopens every room now and tells the other tabs', () => {
        const posted: unknown[] = []
        const channel: ViewerChannelLike = {
            onmessage: null,
            postMessage: (m) => posted.push(m),
            close: () => {},
        }
        const { hub, sockets } = hubWithFakes(() => channel)
        hub.acquire('/live/room/board/x')
        hub.acquire('/live/room/lobby/home')
        for (const s of sockets) s.open()
        hub.viewerChanged()
        expect(sockets.slice(0, 2).every((s) => s.closed)).toBe(true)
        expect(sockets.length).toBe(4)
        expect(posted).toEqual(['changed'])
        // Another tab signed out: this one reopens too.
        channel.onmessage?.({ data: 'changed' })
        expect(sockets.length).toBe(6)
    })
})
