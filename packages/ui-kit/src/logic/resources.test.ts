import { describe, expect, it } from 'bun:test'

import {
    bindingSpecsOf,
    defineResources,
    resourceProblems,
    type ResourcesDecl,
} from './resources.ts'

import { declareLiveRooms } from '../live/declaration.ts'

/* The resource declaration: the bindings it gives, and what is wrong with it. */

const base: ResourcesDecl = {
    name: 'fixture-app',
    compatibility: { date: '2026-11-01', flags: [] },
}

describe('resources', () => {
    it('bindingSpecsOf names every binding with its kind, live rooms included', () => {
        const resources = defineResources({
            ...base,
            d1: { DB: {} },
            r2: { FILES: {} },
            rateLimits: {
                SIGN_IN_LIMIT: { namespaceId: '1', limit: 5, period: 60 },
            },
            durableObjects: {
                COUNTER: { className: 'Counter', migrationTag: 'v1' },
            },
            liveRooms: declareLiveRooms({
                durableObject: {
                    binding: 'LIVE_ROOM',
                    className: 'LiveRoom',
                    migrationTag: 'v2',
                },
                connectLimit: {
                    binding: 'LIVE_CONNECT_LIMIT',
                    namespaceId: '2',
                    limit: 30,
                    period: 60,
                },
                types: { page: { presence: true } },
            }),
        })
        expect(bindingSpecsOf(resources)).toEqual({
            DB: { kind: 'D1', method: 'prepare' },
            FILES: { kind: 'R2', method: 'put' },
            SIGN_IN_LIMIT: { kind: 'rate limit', method: 'limit' },
            COUNTER: { kind: 'Durable Object namespace', method: 'idFromName' },
            LIVE_ROOM: {
                kind: 'Durable Object namespace',
                method: 'idFromName',
            },
            LIVE_CONNECT_LIMIT: { kind: 'rate limit', method: 'limit' },
        })
    })

    it('resourceProblems: none for a sound declaration', () => {
        expect(
            resourceProblems({
                ...base,
                d1: { DB: {} },
                sessions: { database: 'DB' },
            })
        ).toEqual([])
    })

    it('resourceProblems: a name declared twice, and a sessions database that is not a D1 binding', () => {
        expect(
            resourceProblems({
                ...base,
                d1: { DB: {} },
                r2: { DB: {} },
                sessions: { database: 'MISSING' },
            })
        ).toEqual([
            'binding "DB" is declared in both d1 and r2',
            'sessions.database "MISSING" is not a D1 binding declared in d1',
        ])
    })
})
