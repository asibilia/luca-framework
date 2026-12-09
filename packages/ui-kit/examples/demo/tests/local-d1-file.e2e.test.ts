import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { Database } from 'bun:sqlite'
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'

/**
 * `ui-kit preview` with `UI_KIT_D1_FILE_DB` set: the built demo's `env.DB`
 * is the given sqlite file (made here with `bun:sqlite`, its tables
 * created by the test from the kit's and the demo's migrations), shown by a plan page that renders a
 * row only that file holds.
 */

const appDir = join(import.meta.dir, '..')
const PORT = 5420
const origin = `http://127.0.0.1:${PORT}`

let dir = ''
let server: ReturnType<typeof Bun.spawn> | undefined
let failure = ''

beforeAll(async () => {
    const build = Bun.spawnSync(['bun', 'run', 'build'], {
        cwd: appDir,
        stdout: 'pipe',
        stderr: 'pipe',
    })
    if (build.exitCode !== 0) {
        failure = `build failed:\n${build.stdout.toString()}${build.stderr.toString()}`
        return
    }
    dir = mkdtempSync(join(tmpdir(), 'ui-kit-demo-d1-file-'))
    const file = join(dir, 'heroes.sqlite')
    const db = new Database(file, { create: true })
    db.run('PRAGMA journal_mode = WAL')
    db.run(
        readFileSync(
            createRequire(import.meta.url).resolve(
                '@alecsibilia/ui-kit/migrations/0001-sessions.sql'
            ),
            'utf8'
        )
    )
    const migrations = join(appDir, 'migrations')
    for (const name of readdirSync(migrations).sort()) {
        db.run(readFileSync(join(migrations, name), 'utf8'))
    }
    db.run(
        `INSERT INTO plans (plan_id, character_name, version, slots, saved_at) VALUES ('file-plan', 'FileOnlyHero', 1, '{}', '2026-12-04T00:00:00.000Z')`
    )
    db.close()
    const command = ['bun', 'run', 'preview', '--', '--port', String(PORT)]
    server = Bun.spawn(command, {
        cwd: appDir,
        env: {
            ...process.env,
            UI_KIT_D1_FILE_DB: file,
            WRANGLER_SEND_METRICS: 'false',
        },
        stdout: 'ignore',
        stderr: 'pipe',
    })
    const deadline = Date.now() + 90_000
    while (Date.now() < deadline) {
        try {
            const response = await fetch(`${origin}/plans/file-plan`)
            if (response.status === 200) return
        } catch {
            // Not listening yet.
        }
        await Bun.sleep(500)
    }
    failure = 'ui-kit preview did not answer within 90 s'
}, 240_000)

afterAll(async () => {
    server?.kill()
    await server?.exited
    if (dir) rmSync(dir, { recursive: true, force: true })
})

describe('ui-kit preview with UI_KIT_D1_FILE_DB', () => {
    it('serves a page whose data is a row from the given file', async () => {
        expect(failure).toBe('')
        const response = await fetch(`${origin}/plans/file-plan`)
        expect(response.status).toBe(200)
        expect(await response.text()).toContain('FileOnlyHero')
    })
})
