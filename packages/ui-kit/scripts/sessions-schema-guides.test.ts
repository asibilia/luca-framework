import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * The app-owned sessions schema (`sessions.schema: 'app'`) in the kit's
 * README, its guides and the sessions migration's header: a looked-up D1
 * shared with another Worker, the dated owner decision, and the app
 * testing its copy of the table against the exported file.
 */
const KIT = join(import.meta.dir, '..')
const read = (path: string) => readFileSync(path, 'utf8')
const EXPORTED = '@alecsibilia/ui-kit/migrations/0001-sessions.sql'
const APP_SCHEMA = "schema: 'app'"

/** The README's "A minimal app" step 8 (up to step 9). */
function readmeStep8(): string {
    const readme = read(join(KIT, 'README.md'))
    const start = readme.indexOf('**8. Vite and Alchemy.**')
    const end = readme.indexOf('**9. ', start)
    expect(start).toBeGreaterThan(-1)
    return readme.slice(start, end === -1 ? undefined : end)
}

describe('the app-owned sessions schema in the docs', () => {
    it("README step 8 shows a prod-only looked-up D1, a migrations folder outside the app and sessions.schema 'app', and the column check; the rules guide's Infra row says a looked-up D1 is never created or migrated", () => {
        const step = readmeStep8()
        expect(step).toContain('Cloudflare.D1.Database.lookup({ name')
        expect(step).toMatch(/prod/)
        expect(step).toMatch(/migrations: '\.\.\//)
        expect(step).toContain(APP_SCHEMA)
        expect(step).toMatch(/column check/i)
        const rules = read(join(KIT, 'docs', 'ui-kit-rules.md'))
        const infra = rules
            .split('\n')
            .find((line) => line.startsWith('| Infra as code |'))
        expect(infra).toBeDefined()
        expect(infra ?? '').toMatch(/looked[- ]up D1/i)
        expect(infra ?? '').toMatch(/never created or migrated/i)
    })

    it("the rules guide's Final structure calls entry has a 2026-12-08 exception for sessions.schema: 'app' and the column check against 0001-sessions.sql", () => {
        const rules = read(join(KIT, 'docs', 'ui-kit-rules.md'))
        const entry = rules
            .split('\n')
            .find((line) => line.includes('**Final structure calls**'))
        expect(entry).toBeDefined()
        expect(entry ?? '').toContain('2026-12-08')
        expect(entry ?? '').toContain("sessions.schema: 'app'")
        expect(entry ?? '').toMatch(/every column/i)
        expect(entry ?? '').toContain('0001-sessions.sql')
    })

    it("the sessions migration's header, the architecture guide and the README say the app owns the table with schema 'app' and tests its copy against the exported file", () => {
        const sql = read(join(KIT, 'migrations', '0001-sessions.sql'))
        // The header's comment lines read as one paragraph.
        const header = sql
            .slice(0, sql.indexOf('CREATE TABLE'))
            .replace(/^--\s?/gm, '')
            .replace(/\s+/g, ' ')
        const architecture = read(join(KIT, 'docs', 'ui-kit-architecture.md'))
        const readme = read(join(KIT, 'README.md'))
        for (const text of [header, architecture, readme]) {
            expect(text).toContain(APP_SCHEMA)
            expect(text).toContain(EXPORTED)
            expect(text).toMatch(/app owns/i)
        }
    })

    it("the testing guide's Programs line names fakeD1's sessionsSchema: 'app'", () => {
        const testing = read(join(KIT, 'docs', 'ui-kit-testing.md'))
        const programs = testing
            .split('\n')
            .find((line) => line.startsWith('- **Programs:**'))
        expect(programs).toBeDefined()
        expect(programs ?? '').toContain("sessionsSchema: 'app'")
    })
})
