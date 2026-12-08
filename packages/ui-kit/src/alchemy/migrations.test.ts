import {
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, describe, expect, it } from 'bun:test'

import * as migrations from './migrations.ts'
import { assembleMigrations, migrationPlan } from './migrations.ts'

import { defineResources } from '../logic/resources.ts'

const made: string[] = []
afterAll(() => {
    for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

/** An app folder with two migrations for `DB` and one for `LOGS`. */
function fixtureAppDir(): string {
    const appDir = mkdtempSync(join(tmpdir(), 'ui-kit-migrations-'))
    made.push(appDir)
    mkdirSync(join(appDir, 'migrations'))
    writeFileSync(
        join(appDir, 'migrations/0002-items.sql'),
        'CREATE TABLE items (id TEXT);'
    )
    writeFileSync(
        join(appDir, 'migrations/0001-plans.sql'),
        'CREATE TABLE plans (id TEXT);'
    )
    writeFileSync(join(appDir, 'migrations/notes.md'), 'not a migration')
    mkdirSync(join(appDir, 'logs-migrations'))
    writeFileSync(
        join(appDir, 'logs-migrations/0001-logs.sql'),
        'CREATE TABLE logs (id TEXT);'
    )
    return appDir
}

const resources = defineResources({
    name: 'fixture-app',
    compatibility: { date: '2026-11-01', flags: [] },
    d1: {
        DB: { migrations: 'migrations' },
        LOGS: { migrations: 'logs-migrations' },
        CACHE: {},
    },
    sessions: { database: 'DB' },
})

describe('D1 migrations assembly', () => {
    it("the sessions database gets the kit's migrations first (prefixed), then the app's in name order; others only their own", () => {
        const appDir = fixtureAppDir()
        const names = (binding: string) =>
            migrationPlan({ appDir, resources, binding }).map(([name]) => name)
        expect(names('DB')).toEqual([
            '0000-ui-kit-0001-sessions.sql',
            '0001-plans.sql',
            '0002-items.sql',
        ])
        expect(names('LOGS')).toEqual(['0001-logs.sql'])
        expect(names('CACHE')).toEqual([])
    })

    it('writes one folder per database under .ui-kit/migrations, replacing what was there', () => {
        const appDir = fixtureAppDir()
        const stale = join(appDir, '.ui-kit/migrations/DB')
        mkdirSync(stale, { recursive: true })
        writeFileSync(join(stale, '0009-gone.sql'), '')
        const dirs = assembleMigrations({ appDir, resources })
        expect(Object.keys(dirs)).toEqual(['DB', 'LOGS', 'CACHE'])
        expect(readdirSync(dirs.DB ?? '').sort()).toEqual([
            '0000-ui-kit-0001-sessions.sql',
            '0001-plans.sql',
            '0002-items.sql',
        ])
        expect(
            readFileSync(
                join(dirs.DB ?? '', '0000-ui-kit-0001-sessions.sql'),
                'utf8'
            )
        ).toContain('CREATE TABLE sessions')
        expect(readdirSync(dirs.CACHE ?? '')).toEqual([])
    })
})

/**
 * Called through the module namespace, so the older tests in this file
 * still load and run before `sessionsSchemaProblems` exists.
 */
const sessionsSchemaProblems: typeof migrations.sessionsSchemaProblems = (
    options
) => migrations.sessionsSchemaProblems(options)

/** The kit's sessions migration, read from the package. */
const KIT_SESSIONS_FILE = join(
    import.meta.dir,
    '../../migrations/0001-sessions.sql'
)

/** The problems for an app at `appDir` whose sessions table is in `migrations/`. */
const problemsOf = (appDir: string) =>
    sessionsSchemaProblems({ appDir, resources: appOwned('migrations') })

/** Resources whose sessions table is in the app's own migrations at `folder`. */
function appOwned(folder: string) {
    return defineResources({
        name: 'fixture-app',
        compatibility: { date: '2026-11-01', flags: [] },
        d1: { DB: { migrations: folder } },
        sessions: { database: 'DB', schema: 'app' },
    })
}

/** An app folder whose `migrations/` holds the given files. */
function appWith(files: Readonly<Record<string, string>>): string {
    const appDir = mkdtempSync(join(tmpdir(), 'ui-kit-sessions-schema-'))
    made.push(appDir)
    mkdirSync(join(appDir, 'migrations'))
    for (const [name, sql] of Object.entries(files)) {
        writeFileSync(join(appDir, 'migrations', name), sql)
    }
    return appDir
}

const NO_SESSIONS_TABLE =
    'sessions.schema is "app" but no migration in migrations creates the sessions table. Copy @alecsibilia/ui-kit/migrations/0001-sessions.sql.'

describe('app-owned sessions schema', () => {
    it("migrationPlan applies no kit migration when sessions.schema is 'app'", () => {
        const appDir = fixtureAppDir()
        const names = migrationPlan({
            appDir,
            resources: appOwned('migrations'),
            binding: 'DB',
        }).map(([name]) => name)
        expect(names).toEqual(['0001-plans.sql', '0002-items.sql'])
        const kit = names.filter((name) => name.startsWith('0000-ui-kit-'))
        expect(kit).toEqual([])
    })

    it('sessionsSchemaProblems: a migrations folder that does not exist, named as declared', () => {
        const appDir = appWith({})
        expect(
            sessionsSchemaProblems({
                appDir,
                resources: appOwned('../heroes-api/migrations'),
            })
        ).toEqual([
            'sessions.schema is "app" but d1.DB.migrations "../heroes-api/migrations" is not a folder.',
        ])
    })

    it('sessionsSchemaProblems: no migration creates the sessions table', () => {
        const appDir = appWith({
            '0001_users.sql': 'CREATE TABLE users (user_id TEXT PRIMARY KEY);',
        })
        expect(problemsOf(appDir)).toEqual([NO_SESSIONS_TABLE])
    })

    it('sessionsSchemaProblems: a CREATE TABLE sessions inside a -- or /* */ comment does not count', () => {
        const line = appWith({
            '0001_users.sql':
                '-- CREATE TABLE sessions\nCREATE TABLE users (user_id TEXT);',
        })
        expect(problemsOf(line)).toEqual([NO_SESSIONS_TABLE])
        const block = appWith({
            '0001_users.sql':
                '/* CREATE TABLE sessions (session_id TEXT) */\nCREATE TABLE users (user_id TEXT);',
        })
        expect(problemsOf(block)).toEqual([NO_SESSIONS_TABLE])
    })

    it('sessionsSchemaProblems: a lowercase create table if not exists with every kit column and an extra one passes', () => {
        const appDir = appWith({
            '0001_sessions.sql':
                'create table if not exists sessions (session_id text primary key, user_id text not null, created_at text not null, expires_at text not null, device text)',
        })
        expect(problemsOf(appDir)).toEqual([])
    })

    it("sessionsSchemaProblems: a sessions table missing the kit's columns names them", () => {
        const appDir = appWith({
            '0001_sessions.sql':
                'CREATE TABLE sessions (session_id TEXT PRIMARY KEY, user_id TEXT NOT NULL)',
        })
        expect(problemsOf(appDir)).toEqual([
            'sessions.schema is "app" but the sessions table in migrations lacks the kit\'s columns created_at, expires_at. Add a migration that adds them (see @alecsibilia/ui-kit/migrations/0001-sessions.sql).',
        ])
    })

    it('sessionsSchemaProblems: a later ALTER TABLE sessions ADD COLUMN supplies the missing columns', () => {
        const appDir = appWith({
            '0001_sessions.sql':
                'CREATE TABLE sessions (session_id TEXT PRIMARY KEY, user_id TEXT NOT NULL)',
            '0002_sessions_expiry.sql':
                'ALTER TABLE sessions ADD COLUMN created_at TEXT; ALTER TABLE sessions ADD COLUMN expires_at TEXT;',
        })
        expect(problemsOf(appDir)).toEqual([])
    })

    it("sessionsSchemaProblems reads the kit's columns from its 0001-sessions.sql, so a new kit column is reported", () => {
        const kitDir = mkdtempSync(join(tmpdir(), 'ui-kit-kit-sessions-'))
        made.push(kitDir)
        const kitFile = join(kitDir, '0001-sessions.sql')
        writeFileSync(
            kitFile,
            readFileSync(KIT_SESSIONS_FILE, 'utf8').replace(
                'expires_at TEXT NOT NULL',
                'expires_at TEXT NOT NULL,\n    device TEXT'
            )
        )
        expect(readFileSync(kitFile, 'utf8')).toContain('device TEXT')
        const appDir = appWith({
            '0001_sessions.sql':
                'CREATE TABLE sessions (session_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL)',
        })
        const resources = appOwned('migrations')
        expect(sessionsSchemaProblems({ appDir, resources })).toEqual([])
        const problems = sessionsSchemaProblems({
            appDir,
            resources,
            kitSessionsFile: kitFile,
        })
        expect(problems).toHaveLength(1)
        expect(problems[0]).toMatch(
            /^sessions\.schema is "app" but the sessions table in migrations lacks the kit's columns? device\./
        )
    })
})
