import { describe, expect, it } from 'bun:test'

import { cronsOf, wranglerConfig } from './wrangler-config.ts'

import { APP_CRON, resources } from '../../testing/worker-fixture-app.ts'
import { DEFAULT_SESSIONS_CRON } from '../logic/resources.ts'

describe('the local wrangler config from the resource declaration', () => {
    it('declares every binding Alchemy deploys, with local names, the cache, Durable Object migrations and both crons', () => {
        expect(
            wranglerConfig({
                resources,
                name: 'fixture-app-local',
                main: '../dist/server/server.js',
                assets: '../dist/client',
                migrations: { DB: 'migrations/DB' },
            })
        ).toEqual({
            name: 'fixture-app-local',
            main: '../dist/server/server.js',
            compatibility_date: '2026-11-01',
            compatibility_flags: ['nodejs_compat'],
            assets: { directory: '../dist/client' },
            cache: { enabled: true },
            d1_databases: [
                {
                    binding: 'DB',
                    database_name: 'fixture-app-db-local',
                    database_id: '00000000-0000-0000-0000-000000000000',
                    migrations_dir: 'migrations/DB',
                },
            ],
            r2_buckets: [
                { binding: 'FILES', bucket_name: 'fixture-app-files-local' },
            ],
            ratelimits: [
                {
                    name: 'SIGN_IN_LIMIT',
                    namespace_id: '1001',
                    simple: { limit: 5, period: 60 },
                },
            ],
            durable_objects: {
                bindings: [{ name: 'FEED', class_name: 'Feed' }],
            },
            migrations: [{ tag: 'v1', new_sqlite_classes: ['Feed'] }],
            triggers: { crons: [APP_CRON, DEFAULT_SESSIONS_CRON] },
        })
    })

    it('a side Worker (no assets, no crons) and an app without sessions or cache', () => {
        const config = wranglerConfig({
            resources: {
                name: 'bare',
                compatibility: { date: '2026-11-01', flags: [] },
            },
            name: 'bare-objects',
            main: 'objects.ts',
            migrations: {},
            crons: false,
        })
        expect(config).not.toHaveProperty('assets')
        expect(config).not.toHaveProperty('cache')
        expect(config).not.toHaveProperty('triggers')
        expect(
            cronsOf({ ...resources, crons: [DEFAULT_SESSIONS_CRON] })
        ).toEqual([DEFAULT_SESSIONS_CRON])
    })
})
