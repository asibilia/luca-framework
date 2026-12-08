import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { Database } from 'bun:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

import {
    decodeLocalD1Request,
    encodeLocalD1Request,
    LOCAL_D1_VAR,
    withLocalD1,
} from './local-d1-client.ts'
import { serveLocalD1 } from './local-d1-file.ts'

import type { D1Binding } from '../logic/resources.ts'

/**
 * `UI_KIT_D1_FILE_<binding>` as a Worker in workerd sees it: a raw env's
 * binding swapped for a client of `serveLocalD1` over the given sqlite
 * file, and the request encoding between them. The tests that start the
 * real local platform (Miniflare) for `vite dev` and `ui-kit preview` are
 * in `dev-platform.e2e.test.ts`.
 */

let dir = ''

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ui-kit-local-d1-'))
})

afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
})

function fileWith(sql: string): string {
    const path = join(dir, 'heroes.sqlite')
    const db = new Database(path, { create: true })
    db.run(sql)
    db.close()
    return path
}

describe('a given local D1 file: Durable Object envs and blobs', () => {
    it("withLocalD1 swaps a raw env's binding for the given file, once", async () => {
        const file = fileWith('CREATE TABLE trainers (id TEXT PRIMARY KEY)')
        const seed = new Database(file)
        seed.run("INSERT INTO trainers (id) VALUES ('only-in-file')")
        seed.close()
        const served = await serveLocalD1({ DB: file })
        try {
            const raw = {
                DB: 'miniflare d1',
                KEEP: 7,
                [LOCAL_D1_VAR]: JSON.stringify(served.urls),
            }
            const env = withLocalD1(raw) as { DB: D1Binding; KEEP: number }
            const read = await env.DB.prepare('SELECT id FROM trainers').all()
            expect(read.results).toEqual([{ id: 'only-in-file' }])
            expect(env.KEEP).toBe(7)
            expect(withLocalD1(env)).toBe(env)
            expect(withLocalD1(raw)).toBe(env)
            expect(withLocalD1({ DB: 'miniflare d1' })).toEqual({
                DB: 'miniflare d1',
            })
        } finally {
            served.stop()
        }
    })

    it('a bound Uint8Array survives the request encoding', () => {
        const decoded = decodeLocalD1Request(
            encodeLocalD1Request({
                query: {
                    sql: 'INSERT INTO blobs (data) VALUES (?)',
                    params: [new Uint8Array([1, 2, 255])],
                    mode: 'run',
                },
            })
        )
        const params = 'query' in decoded ? decoded.query.params : []
        expect(params[0]).toBeInstanceOf(Uint8Array)
        expect(Array.from(params[0] as Uint8Array)).toEqual([1, 2, 255])
    })

    it('a blob written through the binding reads back as an array of bytes', async () => {
        const file = fileWith('CREATE TABLE blobs (data BLOB)')
        const served = await serveLocalD1({ DB: file })
        try {
            const env = withLocalD1({
                [LOCAL_D1_VAR]: JSON.stringify(served.urls),
            }) as { DB: D1Binding }
            await env.DB.prepare('INSERT INTO blobs (data) VALUES (?)')
                .bind(new Uint8Array([1, 2, 255]))
                .run()
            const read = await env.DB.prepare('SELECT data FROM blobs').all()
            expect(read.results).toEqual([{ data: [1, 2, 255] }])
            const other = new Database(file)
            const row = other.query('SELECT data FROM blobs').get() as {
                data: Uint8Array
            }
            other.close()
            expect(Array.from(row.data)).toEqual([1, 2, 255])
        } finally {
            served.stop()
        }
    })
})
