import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { Database } from 'bun:sqlite'
import { afterAll, afterEach, describe, expect, it } from 'bun:test'

import * as localConfig from './local-config.ts'

import { resources } from '../../testing/worker-fixture-app.ts'
import { preview } from '../build/preview.ts'
import { defineResources } from '../logic/resources.ts'

// A namespace import: the old tests keep running while `localD1Files` is new.
const { localD1Files, migrateLocalD1, wranglerBin, writeLocalConfig } =
    localConfig

const appDir = mkdtempSync(join(tmpdir(), 'ui-kit-local-config-'))
afterAll(() => rmSync(appDir, { recursive: true, force: true }))

const base = {
    name: 'files-app',
    compatibility: { date: '2026-11-01', flags: ['nodejs_compat'] },
} as const

function sqliteFile(dir: string, name = 'heroes.sqlite'): string {
    const path = join(dir, name)
    new Database(path, { create: true }).close()
    return path
}

describe('writeLocalConfig', () => {
    it('writes .ui-kit/wrangler.json (paths relative to it) and the assembled migrations, from the declaration', async () => {
        const config = writeLocalConfig({ appDir, resources })
        expect(config.wranglerPath).toBe(join(appDir, '.ui-kit/wrangler.json'))
        expect(config.stateDir).toBe(join(appDir, '.wrangler/state'))
        expect(config.d1).toEqual(['DB'])
        const written = await Bun.file(config.wranglerPath).json()
        expect(written).toMatchObject({
            name: 'fixture-app-local',
            main: '../dist/server/server.js',
            assets: { directory: '../dist/client' },
            d1_databases: [{ binding: 'DB', migrations_dir: 'migrations/DB' }],
        })
        expect(readdirSync(join(appDir, '.ui-kit/migrations/DB'))).toEqual([
            '0000-ui-kit-0001-sessions.sql',
        ])
    })

    it('refuses a declaration with problems', () => {
        expect(() =>
            writeLocalConfig({
                appDir,
                resources: { ...resources, sessions: { database: 'NOPE' } },
            })
        ).toThrow('sessions.database "NOPE"')
    })
})

describe('localD1Files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ui-kit-d1-files-'))
    afterAll(() => rmSync(dir, { recursive: true, force: true }))
    const one = defineResources({ ...base, d1: { DB: {} } })

    it('returns the existing file by binding, and {} with no UI_KIT_D1_FILE_ variable', () => {
        const file = sqliteFile(dir)
        expect(
            localD1Files({ resources: one, env: { UI_KIT_D1_FILE_DB: file } })
        ).toEqual({ DB: file })
        const none = localD1Files({ resources: one, env: { OTHER: 'x' } })
        expect(none).toEqual({})
    })

    it('refuses a relative path', () => {
        expect(() =>
            localD1Files({
                resources: one,
                env: { UI_KIT_D1_FILE_DB: 'heroes.sqlite' },
            })
        ).toThrow(
            'UI_KIT_D1_FILE_DB must be an absolute path; got "heroes.sqlite".'
        )
    })

    it('refuses a path with no file', () => {
        const missing = join(dir, 'missing.sqlite')
        expect(() =>
            localD1Files({
                resources: one,
                env: { UI_KIT_D1_FILE_DB: missing },
            })
        ).toThrow(`UI_KIT_D1_FILE_DB is "${missing}", but no file is there.`)
    })

    it('refuses a variable that names no D1 binding, listing the declared ones sorted or none', () => {
        const file = sqliteFile(dir, 'other.sqlite')
        const env = { UI_KIT_D1_FILE_CACHE: file }
        expect(() => localD1Files({ resources: one, env })).toThrow(
            'UI_KIT_D1_FILE_CACHE names no D1 binding in resources (d1 has DB).'
        )
        const two = defineResources({
            ...base,
            d1: { DB: {}, AUDIT: {} },
        })
        expect(() => localD1Files({ resources: two, env })).toThrow(
            'UI_KIT_D1_FILE_CACHE names no D1 binding in resources (d1 has AUDIT, DB).'
        )
        expect(() =>
            localD1Files({ resources: defineResources(base), env })
        ).toThrow(
            'UI_KIT_D1_FILE_CACHE names no D1 binding in resources (d1 has none).'
        )
    })

    it('names the first variable in name order when several name no binding', () => {
        const file = sqliteFile(dir, 'third.sqlite')
        expect(() =>
            localD1Files({
                resources: one,
                env: {
                    UI_KIT_D1_FILE_CACHE: file,
                    UI_KIT_D1_FILE_AUDIT: file,
                },
            })
        ).toThrow('UI_KIT_D1_FILE_AUDIT names no D1 binding')
    })
})

describe('migrateLocalD1 with a given file', () => {
    const KEY = 'UI_KIT_D1_FILE_DB'
    const before = process.env[KEY]
    afterEach(() => {
        if (before === undefined) delete process.env[KEY]
        else process.env[KEY] = before
    })

    it('runs no wrangler migration for a binding that has a file, and still runs it for the others', async () => {
        const dir = mkdtempSync(join(tmpdir(), 'ui-kit-migrate-files-'))
        try {
            const log = join(dir, 'wrangler.log')
            const bin = join(dir, 'node_modules/.bin')
            mkdirSync(bin, { recursive: true })
            writeFileSync(
                join(bin, 'wrangler'),
                `#!/bin/sh\necho "$@" >> "${log}"\n`,
                { mode: 0o755 }
            )
            process.env[KEY] = sqliteFile(dir)
            const two = defineResources({
                ...base,
                d1: { DB: {}, AUDIT: {} },
                sessions: { database: 'DB' },
            })
            await migrateLocalD1(
                writeLocalConfig({ appDir: dir, resources: two })
            )
            const lines = existsSync(log)
                ? readFileSync(log, 'utf8').trim().split('\n')
                : []
            const applied = (binding: string) =>
                lines.filter((l) => l.includes(` apply ${binding} `))
            expect(applied('AUDIT')).toHaveLength(1)
            expect(applied('DB')).toHaveLength(0)
        } finally {
            rmSync(dir, { recursive: true, force: true })
        }
    })
})

function writeFakeWrangler({
    root,
    log,
}: {
    readonly root: string
    readonly log?: string
}): string {
    const binDir = join(root, 'node_modules', '.bin')
    mkdirSync(binDir, { recursive: true })
    const bin = join(binDir, 'wrangler')
    const body =
        log === undefined
            ? '#!/bin/sh\nexit 0\n'
            : `#!/bin/sh\nprintf '%s\\t%s\\n' "$(pwd -P)" "$*" >> "${log}"\n`
    writeFileSync(bin, body, { mode: 0o755 })
    return bin
}

describe('wranglerBin', () => {
    it('finds a wrangler hoisted to a workspace root when appDir is nested', () => {
        const workspace = mkdtempSync(join(tmpdir(), 'ui-kit-wrangler-hoist-'))
        try {
            const hoisted = writeFakeWrangler({ root: workspace })
            const nestedApp = join(workspace, 'packages', 'website')
            mkdirSync(nestedApp, { recursive: true })
            expect(wranglerBin(nestedApp)).toBe(hoisted)
        } finally {
            rmSync(workspace, { recursive: true, force: true })
        }
    })

    it('prefers an app-local wrangler when both app-local and workspace-root bins exist', () => {
        const workspace = mkdtempSync(join(tmpdir(), 'ui-kit-wrangler-local-'))
        try {
            writeFakeWrangler({ root: workspace })
            const nestedApp = join(workspace, 'packages', 'website')
            const local = writeFakeWrangler({ root: nestedApp })
            expect(wranglerBin(nestedApp)).toBe(local)
        } finally {
            rmSync(workspace, { recursive: true, force: true })
        }
    })

    it('throws a clear error when no wrangler exists at or above appDir', () => {
        const dir = mkdtempSync(join(tmpdir(), 'ui-kit-wrangler-missing-'))
        try {
            const nestedApp = join(dir, 'packages', 'website')
            mkdirSync(nestedApp, { recursive: true })
            const expectedStart = resolve(nestedApp)
            expect(() => wranglerBin(nestedApp)).toThrow(
                `wrangler not found: no node_modules/.bin/wrangler`
            )
            expect(() => wranglerBin(nestedApp)).toThrow(expectedStart)
        } finally {
            rmSync(dir, { recursive: true, force: true })
        }
    })
})

describe('hoisted workspace integration', () => {
    it('runs migrateLocalD1 and preview with a hoisted workspace-root wrangler and nested app cwd', async () => {
        const workspace = realpathSync(
            mkdtempSync(join(tmpdir(), 'ui-kit-hoisted-workspace-'))
        )
        try {
            const log = join(workspace, 'wrangler.log')
            writeFakeWrangler({ root: workspace, log })

            const nestedApp = join(workspace, 'packages', 'website')
            mkdirSync(join(nestedApp, 'src'), { recursive: true })
            writeFileSync(
                join(nestedApp, 'src', 'resources.ts'),
                [
                    'export const resources = {',
                    "    name: 'nested-app',",
                    "    compatibility: { date: '2026-11-01', flags: ['nodejs_compat'] },",
                    '    d1: { DB: {} },',
                    "    sessions: { database: 'DB' },",
                    '}',
                    '',
                ].join('\n')
            )

            const nestedResources = defineResources({
                ...base,
                name: 'nested-app',
                d1: { DB: {} },
                sessions: { database: 'DB' },
            })
            await migrateLocalD1(
                writeLocalConfig({
                    appDir: nestedApp,
                    resources: nestedResources,
                })
            )

            const code = await preview({
                appDir: nestedApp,
                args: ['--port', '5499'],
            })
            expect(code).toBe(0)

            const entries = readFileSync(log, 'utf8')
                .trim()
                .split('\n')
                .map((line) => {
                    const [cwd, args] = line.split('\t')
                    return { cwd, args: args ?? '' }
                })

            const migrations = entries.filter((e) =>
                e.args.startsWith('d1 migrations apply DB --local ')
            )
            const devRuns = entries.filter(
                (e) =>
                    e.args.startsWith('dev -c .ui-kit/wrangler.json ') &&
                    e.args.includes('--port 5499')
            )

            expect(migrations).toHaveLength(2)
            expect(devRuns).toHaveLength(1)
            for (const entry of entries) {
                expect(entry.cwd).toBe(nestedApp)
            }
        } finally {
            rmSync(workspace, { recursive: true, force: true })
        }
    })
})
