import { mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import {
    DEFAULT_SESSIONS_CRON,
    resourceProblems,
} from '@alecsibilia/ui-kit/logic'
import { writeLocalConfig } from '@alecsibilia/ui-kit/vite'
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'

import { LIVE_ROOMS, PAGE_ROOM_KEYS } from './live-rooms.ts'
import { resources } from './resources.ts'
import { routes } from './routes.ts'

import { fakeDemoD1 } from '../tests/support/fake-app-env.ts'
import * as objects from '../worker/objects.ts'

const APP_DIR = resolve(import.meta.dir, '..')
const read = (path: string) => readFileSync(resolve(APP_DIR, path), 'utf8')

/** The local workerd config the kit writes (`.ui-kit/wrangler.json`) for `vite dev` and `ui-kit preview`. */
interface LocalWrangler {
    readonly compatibility_date: string
    readonly compatibility_flags: readonly string[]
    readonly cache?: unknown
    readonly d1_databases: readonly { readonly binding: string }[]
    readonly r2_buckets: readonly { readonly binding: string }[]
    readonly ratelimits: readonly unknown[]
    readonly durable_objects: { readonly bindings: readonly unknown[] }
    readonly migrations: readonly unknown[]
    readonly triggers?: { readonly crons: readonly string[] }
}

let local: LocalWrangler
let scratch = ''

beforeAll(() => {
    // A scratch app folder (the demo's migrations linked in), so the test
    // never rewrites the demo's own `.ui-kit/`.
    scratch = mkdtempSync(join(tmpdir(), 'ui-kit-demo-resources-'))
    symlinkSync(join(APP_DIR, 'migrations'), join(scratch, 'migrations'))
    const config = writeLocalConfig({ appDir: scratch, resources })
    local = JSON.parse(readFileSync(config.wranglerPath, 'utf8'))
})

afterAll(() => {
    rmSync(scratch, { recursive: true, force: true })
})

describe('one declaration (src/resources.ts) for Alchemy, the local config and the app', () => {
    it('the declaration is valid, and the local config carries every binding it declares', () => {
        expect(resourceProblems(resources)).toEqual([])
        expect(local.compatibility_date).toBe(resources.compatibility.date)
        expect(local.compatibility_flags).toEqual(['nodejs_compat'])
        expect(local.d1_databases.map((d) => d.binding)).toEqual(['DB'])
        expect(local.r2_buckets.map((b) => b.binding)).toEqual(['FEEDBACK'])
        expect(local.ratelimits).toContainEqual({
            name: 'SIGN_IN_LIMIT',
            namespace_id: resources.rateLimits.SIGN_IN_LIMIT.namespaceId,
            simple: { limit: 5, period: 60 },
        })
        expect(local.durable_objects.bindings).toContainEqual({
            name: 'FEED_CHANNEL',
            class_name: 'FeedChannel',
        })
        // Workers Cache in front of the Worker (read caching).
        expect(local.cache).toEqual({ enabled: true })
        // The kit's hourly sessions cleanup is the Worker's cron.
        expect(local.triggers?.crons).toEqual([DEFAULT_SESSIONS_CRON])
    })

    it('live rooms: the local config has the declared room object and connect limit; Alchemy and the Worker take them from the same declaration', () => {
        const rooms = LIVE_ROOMS.durableObject
        expect(local.durable_objects.bindings).toContainEqual({
            name: rooms.binding,
            class_name: rooms.className,
        })
        expect(local.migrations).toContainEqual({
            tag: rooms.migrationTag,
            new_sqlite_classes: [rooms.className],
        })
        expect(local.ratelimits).toContainEqual({
            name: 'LIVE_CONNECT_LIMIT',
            namespace_id: '1002',
            simple: { limit: 120, period: 60 },
        })
        expect(resources.liveRooms).toBe(LIVE_ROOMS)
        expect(read('alchemy.run.ts')).toContain(
            'uiKitApp(resources, { appDir: import.meta.dirname })'
        )
        for (const className of [
            resources.durableObjects.FEED_CHANNEL.className,
            rooms.className,
        ]) {
            expect(typeof Reflect.get(objects, className)).toBe('function')
        }
    })

    it('page room keys are the routes that opt into presence; the hooks’ D1 tables exist', () => {
        const withPresence = Object.entries(routes)
            .filter(([, entry]) => 'presence' in entry && entry.presence)
            .map(([tag]) => tag)
        expect([...PAGE_ROOM_KEYS].sort() as string[]).toEqual(
            withPresence.sort()
        )
        const tables = (
            fakeDemoD1()
                .db.query("SELECT name FROM sqlite_master WHERE type = 'table'")
                .all() as { name: string }[]
        ).map((r) => r.name)
        for (const table of LIVE_ROOMS.d1Tables ?? []) {
            expect(tables).toContain(table)
        }
    })
})

describe('repo and hosting setup', () => {
    const pkg = JSON.parse(read('package.json'))

    it('pins Alchemy exactly, to one beta, and has no deploy scripts', () => {
        expect(pkg.devDependencies.alchemy).toBe('2.0.0-beta.87')
        expect(pkg.devDependencies['@alchemy.run/cloudflare']).toBe(
            '2.0.0-beta.87'
        )
        for (const script of Object.values(pkg.scripts)) {
            expect(String(script)).not.toMatch(
                /alchemy|wrangler deploy|--remote/
            )
        }
    })

    it('server code holds no module-level mutable state or disk access', () => {
        const files = [
            ...new Bun.Glob('src/server/**/*.ts').scanSync(APP_DIR),
            ...new Bun.Glob('worker/*.ts').scanSync(APP_DIR),
        ].filter((file) => !file.endsWith('.test.ts'))
        expect(files.length).toBeGreaterThan(20)
        for (const file of files) {
            const source = read(file)
            expect(source).not.toMatch(/^(let|var) /m)
            expect(source).not.toMatch(/node:fs|process\.cwd/)
            expect(source).not.toMatch(/^const \w+ = new (Map|Set|Date)\b/m)
        }
    })
})
