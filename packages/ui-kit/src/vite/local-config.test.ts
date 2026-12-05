import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, describe, expect, it } from 'bun:test'

import { writeLocalConfig } from './local-config.ts'

import { resources } from '../../testing/worker-fixture-app.ts'

const appDir = mkdtempSync(join(tmpdir(), 'ui-kit-local-config-'))
afterAll(() => rmSync(appDir, { recursive: true, force: true }))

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
