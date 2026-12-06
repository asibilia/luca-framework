import { describe, expect, it } from 'bun:test'

import { TEST_ROOMS } from '../../../testing/live-rooms-fixture.ts'
import { fakeRateLimit } from '../../test/fake-bindings.ts'
import { GUEST, member } from '../../test/fake-room.ts'
import { declareLiveRooms } from '../protocol.ts'
import {
    createLiveRoomsRoute,
    IDENTITY_HEADER,
    type LiveIdentity,
} from './index.ts'

/**
 * The Worker route in front of the room objects: path and declaration
 * checks, Origin, `authorize`, the identity header and the connect limit.
 */

function routeSetup(options: { join?: boolean } = {}) {
    const forwarded: Request[] = []
    const env = {
        ROOMS: {
            idFromName: (name: string) => name,
            get: (id: unknown) => ({
                fetch: async (request: Request) => {
                    forwarded.push(request)
                    return new Response(String(id), { status: 200 })
                },
            }),
        },
    }
    const user = member({ userId: 'u1', name: 'Alice' })
    const calls: [string, string][] = []
    const route = createLiveRoomsRoute({
        decl: TEST_ROOMS,
        hooks: {
            resolveUser: async () => user,
            types: {
                lobby: { authorize: () => options.join ?? true },
                quiet: { authorize: () => true, key: (key) => key === 'ok' },
                board: {
                    authorize: (_u, room, action) => {
                        calls.push([room.id, action])
                        return action === 'join' ? (options.join ?? true) : true
                    },
                },
            },
        },
    })
    return { route, env, forwarded, calls }
}

const upgrade = (path: string, headers: Record<string, string> = {}) =>
    new Request(`https://app.example${path}`, {
        headers: {
            Upgrade: 'websocket',
            Origin: 'https://app.example',
            ...headers,
        },
    })

describe('live rooms: the Worker route', () => {
    it('is undefined off its path; 404 for undeclared types, docs and keys; 426 without upgrade', async () => {
        const { route, env } = routeSetup()
        expect(
            route(new Request('https://app.example/live/feed'), env)
        ).toBeUndefined()
        expect((await route(upgrade('/live/room/nope/x'), env))?.status).toBe(
            404
        )
        expect(
            (await route(upgrade('/live/room/lobby/x/doc/body'), env))?.status
        ).toBe(404)
        expect(
            (await route(upgrade('/live/room/board/x/doc/other'), env))?.status
        ).toBe(404)
        expect(
            (await route(upgrade('/live/room/quiet/not-ok'), env))?.status
        ).toBe(404)
        expect(
            (
                await route(
                    new Request('https://app.example/live/room/lobby/x'),
                    env
                )
            )?.status
        ).toBe(426)
    })

    it('refuses a foreign Origin (403); allows extra origins (the dev server)', async () => {
        const { route, env, forwarded } = routeSetup()
        const evil = upgrade('/live/room/lobby/x', {
            Origin: 'https://evil.example',
        })
        expect((await route(evil, env))?.status).toBe(403)
        const dev = upgrade('/live/room/lobby/x', {
            Origin: 'http://127.0.0.1:4848',
        })
        expect(
            (await route(dev, env, { extraOrigins: ['http://127.0.0.1:4848'] }))
                ?.status
        ).toBe(200)
        expect(forwarded).toHaveLength(1)
    })

    it('authorize join gates the upgrade; edit sets the access; identity replaces client headers', async () => {
        const denied = routeSetup({ join: false })
        expect(
            (await denied.route(upgrade('/live/room/board/b1'), denied.env))
                ?.status
        ).toBe(403)
        expect(denied.forwarded).toHaveLength(0)

        const { route, env, forwarded, calls } = routeSetup()
        const spoof = upgrade('/live/room/board/b1/doc/body', {
            cookie: 'sid=secret',
            [IDENTITY_HEADER]: JSON.stringify({
                user: { _tag: 'Member', userId: 'admin' },
            }),
        })
        const response = await route(spoof, env)
        expect(await response?.text()).toBe('board:b1')
        expect(calls).toEqual([
            ['board:b1', 'join'],
            ['board:b1', 'edit'],
        ])
        const sent = forwarded[0]
        expect(sent.headers.get('cookie')).toBeNull()
        const identity: LiveIdentity = JSON.parse(
            sent.headers.get(IDENTITY_HEADER) ?? '{}'
        )
        expect(identity).toMatchObject({
            user: { _tag: 'Member', userId: 'u1', name: 'Alice' },
            access: 'Editor',
            socket: { _tag: 'Doc', doc: 'body' },
            room: { type: 'board', key: 'b1' },
        })
    })

    it('the connect rate limit answers 429 past the limit (per client IP)', async () => {
        const limiter = fakeRateLimit(2)
        const decl = declareLiveRooms({
            durableObject: {
                binding: 'ROOMS',
                className: 'Room',
                migrationTag: 'v1',
            },
            connectLimit: {
                binding: 'LIMIT',
                namespaceId: '9',
                limit: 2,
                period: 60,
            },
            types: { lobby: {} },
        })
        const route = createLiveRoomsRoute({
            decl,
            hooks: {
                resolveUser: async () => GUEST,
                types: { lobby: { authorize: () => true } },
            },
        })
        const env = { ...routeSetup().env, LIMIT: limiter }
        const go = (ip: string) =>
            route(
                upgrade('/live/room/lobby/x', { 'cf-connecting-ip': ip }),
                env
            )
        expect((await go('1.1.1.1'))?.status).toBe(200)
        expect((await go('1.1.1.1'))?.status).toBe(200)
        expect((await go('1.1.1.1'))?.status).toBe(429)
        expect((await go('2.2.2.2'))?.status).toBe(200)
    })
})
