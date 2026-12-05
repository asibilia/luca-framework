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
