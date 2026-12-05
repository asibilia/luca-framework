import { describe, expect, it } from 'bun:test'

import { PRIVATE_READ, readCacheHeaders, sharedRead } from './read-cache.ts'

import { err, ok } from '../logic/result.ts'

/* What a GET read's cache policy and outcome become as response headers. */

const shared = sharedRead<{ readonly id: string }>(10, 60, (value) => [
    'thing',
    `thing:${value.id}`,
    'bad tag\n',
])

describe('read caching (readCacheHeaders)', () => {
    it('shared Ok: edge TTL in CDN-Cache-Control, browsers revalidate, tagged (bad tags dropped)', () => {
        expect(
            readCacheHeaders(shared, ok({ id: 'a' }), { sessionRead: false })
        ).toEqual({
            'Cache-Control': 'no-cache',
            'CDN-Cache-Control':
                'public, max-age=10, stale-while-revalidate=60',
            'Cache-Tag': 'thing,thing:a',
        })
    })

    it('a read that touched the session is private, no-store whatever the policy', () => {
        expect(
            readCacheHeaders(shared, ok({ id: 'a' }), { sessionRead: true })
        ).toEqual({ 'Cache-Control': 'private, no-store' })
    })

    it('errors and private policies are never cached', () => {
        expect(
            readCacheHeaders(shared, err({ _tag: 'X' }), {
                sessionRead: false,
            })
        ).toEqual({ 'Cache-Control': 'no-store' })
        expect(
            readCacheHeaders(PRIVATE_READ, ok(1), { sessionRead: false })
        ).toEqual({ 'Cache-Control': 'private, no-store' })
    })
})
