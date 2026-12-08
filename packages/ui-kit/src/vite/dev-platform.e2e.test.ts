import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { Database } from 'bun:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

import { devPlatform } from './dev-platform.ts'
import { writeLocalConfig } from './local-config.ts'

import { preview } from '../build/preview.ts'
import { defineResources, type D1Binding } from '../logic/resources.ts'

/**
 * `UI_KIT_D1_FILE_<binding>`: `vite dev` (`devPlatform`) and `ui-kit
 * preview` read and write the given sqlite file, apply no migrations to it
 * and check its `sessions` table when it is the sessions database. The
 * real local platform (Miniflare) starts here, over a fake `wrangler`
 * binary that only exits, since the kit applies no migrations to a given
 * file. That takes seconds, so these tests are end-to-end.
 */

const KEYS = ['UI_KIT_D1_FILE_DB', 'UI_KIT_D1_FILE_AUDIT']
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]))
const holder = globalThis as typeof globalThis & {
    __uiKitDevPlatform?: Promise<{ dispose(): Promise<void> }>
}

const KIT_SESSIONS = `CREATE TABLE sessions (
    session_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);`

let dir = ''

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ui-kit-dev-platform-'))
    const bin = join(dir, 'node_modules/.bin')
    mkdirSync(bin, { recursive: true })
    writeFileSync(join(bin, 'wrangler'), '#!/bin/sh\nexit 0\n', {
        mode: 0o755,
    })
    mkdirSync(join(dir, 'migrations'), { recursive: true })
    writeFileSync(join(dir, 'migrations/0001-app.sql'), KIT_SESSIONS)
    mkdirSync(join(dir, 'src'), { recursive: true })
})

afterEach(async () => {
    const current = holder.__uiKitDevPlatform
    holder.__uiKitDevPlatform = undefined
    try {
        await (await current)?.dispose()
    } catch {
        // Never started.
    }
    for (const key of KEYS) {
        const value = saved[key]
        if (value === undefined) delete process.env[key]
        else process.env[key] = value
    }
    rmSync(dir, { recursive: true, force: true })
})

const base = {
    name: 'file-app',
    compatibility: { date: '2026-11-01', flags: ['nodejs_compat'] },
} as const

function fileWith(sql: string): string {
    const path = join(dir, 'heroes.sqlite')
    const db = new Database(path, { create: true })
    db.run(sql)
    db.close()
    return path
}

function twoBindings(sessions: unknown) {
    return defineResources({
        ...base,
        d1: { DB: { migrations: 'migrations' }, AUDIT: {} },
        sessions: sessions as { database: 'DB' },
    })
}

async function startDev(resources: ReturnType<typeof twoBindings>) {
    const config = writeLocalConfig({ appDir: dir, resources })
    return devPlatform(config, Object.keys(resources.d1))
}

async function startPreview(resources: ReturnType<typeof twoBindings>) {
    writeFileSync(
        join(dir, 'src/resources.ts'),
        `export const resources = ${JSON.stringify(resources)}\n`
    )
    return preview({ appDir: dir, args: ['--port', '5499'] })
}

describe('a given local D1 file: the sessions table check', () => {
    it('vite dev and ui-kit preview refuse a sessions database file with no sessions table', async () => {
        const file = fileWith('CREATE TABLE trainers (id TEXT PRIMARY KEY)')
        process.env.UI_KIT_D1_FILE_DB = file
        const message = `UI_KIT_D1_FILE_DB: ${file} has no sessions table, and the kit applies no migrations to a given file.`
        for (const sessions of [
            { database: 'DB' },
            { database: 'DB', schema: 'app' },
        ]) {
            const resources = twoBindings(sessions)
            await expect(startDev(resources)).rejects.toThrow(message)
            await expect(startPreview(resources)).rejects.toThrow(message)
        }
    }, 60_000)

    it("names the kit's columns a given sessions table lacks", async () => {
        const file = fileWith(
            'CREATE TABLE sessions (session_id TEXT PRIMARY KEY, user_id TEXT NOT NULL)'
        )
        process.env.UI_KIT_D1_FILE_DB = file
        await expect(startDev(twoBindings({ database: 'DB' }))).rejects.toThrow(
            `UI_KIT_D1_FILE_DB: ${file}'s sessions table lacks the kit's columns created_at, expires_at.`
        )
    }, 60_000)

    it('has no table check for a binding that is not the sessions database', async () => {
        const file = fileWith('CREATE TABLE trainers (id TEXT PRIMARY KEY)')
        const seed = new Database(file)
        seed.run("INSERT INTO trainers (id) VALUES ('a1')")
        seed.close()
        process.env.UI_KIT_D1_FILE_AUDIT = file
        const proxy = await startDev(twoBindings({ database: 'DB' }))
        const audit = Reflect.get(proxy.env, 'AUDIT') as D1Binding
        const read = await audit.prepare('SELECT id FROM trainers').all()
        expect(read.results).toEqual([{ id: 'a1' }])
    }, 60_000)
})

describe('a given local D1 file: reading and writing it', () => {
    it("vite dev's env.DB reads and writes that exact file and leaves its WAL journal mode alone", async () => {
        const file = join(dir, 'heroes.sqlite')
        const other = new Database(file, { create: true })
        other.run('PRAGMA journal_mode = WAL')
        other.run(KIT_SESSIONS)
        other.run('CREATE TABLE trainers (id TEXT PRIMARY KEY)')
        other.run("INSERT INTO trainers (id) VALUES ('t1')")
        expect(other.query('PRAGMA journal_mode').get()).toEqual({
            journal_mode: 'wal',
        })
        process.env.UI_KIT_D1_FILE_DB = file
        try {
            const proxy = await startDev(twoBindings({ database: 'DB' }))
            const db = Reflect.get(proxy.env, 'DB') as D1Binding
            const read = await db.prepare('SELECT id FROM trainers').all()
            expect(read.results).toEqual([{ id: 't1' }])
            await db.prepare("INSERT INTO trainers (id) VALUES ('t2')").run()
            expect(
                other.query('SELECT id FROM trainers ORDER BY id').all()
            ).toEqual([{ id: 't1' }, { id: 't2' }])
            expect(other.query('PRAGMA journal_mode').get()).toEqual({
                journal_mode: 'wal',
            })
        } finally {
            other.close()
        }
    }, 60_000)
})
