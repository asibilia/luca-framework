import {
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import * as Cloudflare from '@alchemy.run/cloudflare'
import * as Alchemy from 'alchemy'
import { afterAll, describe, expect, it } from 'bun:test'
import * as Effect from 'effect/Effect'

import { defineResources } from '../logic/resources.ts'
import * as alchemy from './index.ts'

const made: string[] = []
afterAll(() => {
    for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

function fixtureAppDir(): string {
    const appDir = mkdtempSync(join(tmpdir(), 'ui-kit-worker-'))
    made.push(appDir)
    mkdirSync(join(appDir, 'migrations'))
    writeFileSync(
        join(appDir, 'migrations/0001-plans.sql'),
        'CREATE TABLE plans (id TEXT);'
    )
    return appDir
}

const resources = defineResources({
    name: 'fixture-app',
    compatibility: { date: '2026-11-01', flags: [] },
    d1: { DB: { migrations: 'migrations' } },
    sessions: { database: 'DB' },
})

type Options = Parameters<typeof alchemy.uiKitWorker>[0]

/** Runs `uiKitWorker` on a stage and returns the failure message. */
async function failureOf(stage: string, options: Partial<Options>) {
    const full = { resources, appDir: fixtureAppDir(), ...options } as Options
    const built = Effect.suspend(() => alchemy.uiKitWorker(full))
    const program = Effect.provideService(built, Alchemy.Stage, stage)
    try {
        await Effect.runPromise(program as Effect.Effect<unknown>)
    } catch (error) {
        return String(error instanceof Error ? error.message : error)
    }
    return ''
}

type Registered = { Type: string; Props: Record<string, unknown> }

/** Runs `uiKitWorker` on a stage against a fake stack; returns what it registered. */
async function runOn(stage: string, options: Partial<Options>) {
    const full = { resources, appDir: fixtureAppDir(), ...options } as Options
    const registered: Record<string, Registered> = {}
    const stack = {
        name: 'fixture',
        stage,
        resources: registered,
        bindings: {},
        actions: {},
    }
    const built = Effect.suspend(() => alchemy.uiKitWorker(full)).pipe(
        Effect.provideService(Alchemy.Stage, stage),
        Effect.provideService(Alchemy.Stack, stack as never)
    )
    const program = built as unknown as Effect.Effect<Record<string, unknown>>
    const result = await Effect.runPromise(program)
    const byType = (type: string) =>
        Object.values(registered).filter((r) => r.Type === type)
    return { result, registered, byType }
}

function workerOf(run: Awaited<ReturnType<typeof runOn>>) {
    const found = Object.values(run.registered).find((r) =>
        /Worker$/.test(r.Type)
    )
    if (!found) throw new Error('no Worker registered')
    return found.Props
}

describe('uiKitWorker and uiKitMigrations', () => {
    it('workersDev defaults to on for a PR stage and off on prod with a domain', async () => {
        const pr = await runOn('pr-1', {})
        expect(workerOf(pr).workersDev).toBe(true)
        const prod = await runOn('prod', { domain: 'app.example.com' })
        expect(workerOf(prod).workersDev).toBe(false)
    })

    it('uiKitWorker passes the default main and assets to the Worker', async () => {
        const props = workerOf(await runOn('pr-1', {}))
        expect(props.main).toBe('./dist/server/server.js')
        expect(props.assets).toBe('./dist/client')
        const custom = workerOf(
            await runOn('pr-1', { main: './m.js', assets: './a' })
        )
        expect(custom.main).toBe('./m.js')
        expect(custom.assets).toBe('./a')
    })

    it('a use binding is bound as-is and not created, while other bindings are created with stage names', async () => {
        const twoStores = defineResources({
            name: 'fixture-app',
            compatibility: { date: '2026-11-01', flags: [] },
            d1: { DB: { migrations: 'migrations' } },
            r2: { FILES: {}, OWN: {} },
            sessions: { database: 'DB' },
        })
        const own = { Type: 'own-bucket', Props: {} }
        const appDir = fixtureAppDir()
        const run = await runOn('pr-1', {
            resources: twoStores,
            appDir,
            use: {
                OWN: own,
                DB: {
                    Props: {
                        migrations: alchemy.uiKitMigrations({
                            appDir,
                            resources: twoStores,
                        }),
                    },
                },
            } as unknown as Options['use'],
        })
        const worker = workerOf(run)
        const env = worker.env as Record<string, unknown>
        expect(env.OWN).toBe(own)
        expect(run.registered.FILES?.Props.name).toBe('fixture-app-files-pr-1')
        const created = Object.keys(run.registered).filter((k) =>
            /FILES|OWN|DB/.test(k)
        )
        expect(created.some((k) => k.includes('FILES'))).toBe(true)
        expect(created.some((k) => k.includes('OWN'))).toBe(false)
        expect(created.some((k) => k.includes('DB'))).toBe(false)
    })

    it('the sessions database from use passes when it has the merged migrations folder', async () => {
        const appDir = fixtureAppDir()
        const dir = alchemy.uiKitMigrations({ appDir, resources })
        for (const migrations of [dir, { dir }]) {
            const run = await runOn('pr-1', {
                appDir,
                use: {
                    DB: { Props: { migrations } },
                } as unknown as Options['use'],
            })
            expect(workerOf(run).name).toBeDefined()
        }
    })

    it('/alchemy exports uiKitWorker and uiKitMigrations', () => {
        expect(typeof alchemy.uiKitWorker).toBe('function')
        expect(typeof alchemy.uiKitMigrations).toBe('function')
        expect(typeof alchemy.uiKitApp).toBe('function')
    })

    it("uiKitMigrations returns one folder with the kit's sessions migration and the app's", () => {
        const appDir = fixtureAppDir()
        const dir = alchemy.uiKitMigrations({ appDir, resources })
        expect(typeof dir).toBe('string')
        expect(readdirSync(dir).sort()).toEqual([
            '0000-ui-kit-0001-sessions.sql',
            '0001-plans.sql',
        ])
    })

    it('fails when the sessions database came from use without migrationsDir', async () => {
        const message = await failureOf('pr-1', {
            use: { DB: {} } as unknown as Options['use'],
        })
        expect(message).toContain(
            'uiKitWorker: the sessions database came from use, so give it migrationsDir: uiKitMigrations({ appDir, resources }).'
        )
    })

    it('workersDev defaults to off on prod, so prod without a domain is unreachable', async () => {
        const message = await failureOf('prod', {})
        expect(message).toContain(
            'uiKitWorker: prod has no domain and workersDev is off, so the Worker would be unreachable. Set domain or workersDev.'
        )
    })

    it('rejects an env binding that clashes with a kit binding', async () => {
        const options: Partial<Options> = { env: { DB: 'value' } }
        const message = await failureOf('pr-1', options)
        expect(message).toContain(
            'uiKitWorker: env.DB clashes with a kit binding.'
        )
    })

    it('uiKitWorker defaults main and assets, and uiKitApp is built on it', async () => {
        const props = workerOf(await runOn('pr-1', {}))
        expect(props.main).toBe('./dist/server/server.js')
        expect(props.assets).toBe('./dist/client')
        // uiKitApp's stack can't run in a unit test: running it builds
        // Cloudflare's providers and state store, which need an HttpClient,
        // credentials and the network. So its wiring is read from its source.
        const app = readFileSync(join(import.meta.dirname, 'app.ts'), 'utf8')
        expect(app).toMatch(/uiKitWorker\(\{[^}]*resources[^}]*placement/s)
        expect(app).not.toContain('Cloudflare.Worker(')
    })

    it('uiKitWorker returns the Worker and every resource it made by binding name', async () => {
        const run = await runOn('pr-1', {})
        expect(run.result.worker).toBeDefined()
        expect(run.registered.DB?.Props.name).toBe('fixture-app-pr-1')
        const db = run.result.DB as { Type: string } | undefined
        expect(db).toBeDefined()
        expect(run.byType(db?.Type ?? '')).toContain(db as never)
    })

    it('an email sender is a send_email binding on prod only', async () => {
        const mailing = defineResources({
            ...resources,
            email: { EMAIL: { from: 'HeartGold \x3Chello@example.com\x3E' } },
        })
        const prod = workerOf(
            await runOn('prod', {
                resources: mailing,
                domain: 'app.example.com',
            })
        )
        const expected = await Effect.runPromise(
            Cloudflare.Email.SendEmail('EMAIL', {
                allowedSenderAddresses: ['hello@example.com'],
            })
        )
        expect((prod.env as Record<string, unknown>).EMAIL).toEqual(expected)
        const preview = workerOf(await runOn('pr-7', { resources: mailing }))
        expect(preview.env as Record<string, unknown>).not.toHaveProperty(
            'EMAIL'
        )
    })

    it("with sessions.schema 'app', a looked-up sessions database from use is bound as-is and no D1 is made", async () => {
        const appOwned = defineResources({
            name: 'fixture-app',
            compatibility: { date: '2026-11-01', flags: [] },
            d1: { DB: { migrations: 'migrations' } },
            sessions: { database: 'DB', schema: 'app' },
        })
        const appDir = fixtureAppDir()
        writeFileSync(
            join(appDir, 'migrations/0000-sessions.sql'),
            'CREATE TABLE sessions (session_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL);'
        )
        const lookup = Cloudflare.D1.Database.lookup({
            name: 'heartgold-family',
        })
        const run = await runOn('prod', {
            resources: appOwned,
            appDir,
            domain: 'app.example.com',
            use: { DB: lookup } as unknown as Options['use'],
        })
        const env = workerOf(run).env as Record<string, unknown>
        expect(env.DB).toBe(lookup)
        expect(Object.keys(run.registered).some((k) => k.includes('DB'))).toBe(
            false
        )
        expect(
            Object.values(run.registered).some((r) => /D1/.test(r.Type))
        ).toBe(false)
    })

    it("with sessions.schema 'app', a migrations folder that never creates sessions fails", async () => {
        const appOwned = defineResources({
            name: 'fixture-app',
            compatibility: { date: '2026-11-01', flags: [] },
            d1: { DB: { migrations: 'migrations' } },
            sessions: { database: 'DB', schema: 'app' },
        })
        const message = await failureOf('pr-1', { resources: appOwned })
        expect(
            message.startsWith(
                'uiKitWorker: sessions.schema is "app" but no migration in migrations creates the sessions table.'
            )
        ).toBe(true)
    })

    it('the rules guide no longer says uiKitApp turns on workers.dev on every stage', () => {
        const guide = readFileSync(
            resolve(import.meta.dirname, '../../docs/ui-kit-rules.md'),
            'utf8'
        )
        expect(guide).not.toContain('on every stage today')
    })

    it('defaults placement to Smart Placement when the app declares a D1 database', async () => {
        const pr = await runOn('pr-1', {})
        expect(workerOf(pr).placement).toEqual({ mode: 'smart' })
        const prod = await runOn('prod', { domain: 'app.example.com' })
        expect(workerOf(prod).placement).toEqual({ mode: 'smart' })
    })

    it('defaults placement to Smart Placement when a looked-up D1 database is passed in use', async () => {
        const appOwned = defineResources({
            name: 'fixture-app',
            compatibility: { date: '2026-11-01', flags: [] },
            d1: { DB: { migrations: 'migrations' } },
            sessions: { database: 'DB', schema: 'app' },
        })
        const appDir = fixtureAppDir()
        writeFileSync(
            join(appDir, 'migrations/0000-sessions.sql'),
            'CREATE TABLE sessions (session_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL);'
        )
        const lookup = Cloudflare.D1.Database.lookup({ name: 'shared-db' })
        const run = await runOn('prod', {
            resources: appOwned,
            appDir,
            domain: 'app.example.com',
            use: { DB: lookup } as unknown as Options['use'],
        })
        expect(workerOf(run).placement).toEqual({ mode: 'smart' })
    })

    it('omits placement when the app has no D1 database', async () => {
        const r2Only = defineResources({
            name: 'fixture-app',
            compatibility: { date: '2026-11-01', flags: [] },
            r2: { FILES: {} },
        })
        const noStorage = defineResources({
            name: 'fixture-app',
            compatibility: { date: '2026-11-01', flags: [] },
        })
        expect(
            workerOf(await runOn('pr-1', { resources: r2Only }))
        ).not.toHaveProperty('placement')
        expect(
            workerOf(await runOn('pr-1', { resources: noStorage }))
        ).not.toHaveProperty('placement')
    })

    it("omits placement when placement is 'none', even with D1", async () => {
        const run = await runOn('pr-1', { placement: 'none' })
        expect(workerOf(run)).not.toHaveProperty('placement')
    })

    it('forwards an explicit placement object directly', async () => {
        const targeted: Cloudflare.WorkerPlacement = {
            mode: 'targeted',
            region: 'aws:us-east-1',
        }
        const withD1 = await runOn('pr-1', { placement: targeted })
        expect(workerOf(withD1).placement).toEqual(targeted)
        const noD1 = defineResources({
            name: 'fixture-app',
            compatibility: { date: '2026-11-01', flags: [] },
        })
        const withoutD1 = await runOn('pr-1', {
            resources: noD1,
            placement: { mode: 'smart' },
        })
        expect(workerOf(withoutD1).placement).toEqual({ mode: 'smart' })
    })
})
