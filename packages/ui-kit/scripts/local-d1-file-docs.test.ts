import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * `UI_KIT_D1_FILE_<binding>` in the docs: the rules guide records it as a
 * dated owner-approved exception, and the README's Scripts part documents it.
 */
const KIT = join(import.meta.dir, '..')
const read = (path: string) => readFileSync(path, 'utf8')

describe('UI_KIT_D1_FILE_ in the docs', () => {
    it('the rules guide has a dated (2026-12-08) owner decision calling it an exception to deriving local dev bindings from one declaration', () => {
        const rules = read(join(KIT, 'docs', 'ui-kit-rules.md'))
        const decisions = rules.slice(rules.indexOf('## Owner decisions'))
        const entry = decisions
            .split('\n')
            .find(
                (line) =>
                    line.includes('UI_KIT_D1_FILE_') &&
                    line.includes('2026-12-08')
            )
        expect(entry).toBeDefined()
        expect(entry).toMatch(/exception/i)
        expect(entry).toMatch(/one declaration/i)
    })

    it("the README's Scripts part documents UI_KIT_D1_FILE_DB, the checks and WAL", () => {
        const readme = read(join(KIT, 'README.md'))
        const start = readme.indexOf('**9. Scripts**')
        expect(start).toBeGreaterThan(-1)
        const rest = readme.slice(start + 1)
        const next = rest.search(/\n## /)
        const scripts = next === -1 ? rest : rest.slice(0, next)
        expect(scripts).toContain('UI_KIT_D1_FILE_DB')
        expect(scripts).toContain('UI_KIT_D1_FILE_')
        expect(scripts).toMatch(/absolute path/i)
        expect(scripts).toMatch(/no migrations/i)
        expect(scripts).toMatch(/`sessions` table/)
        expect(scripts).toContain('ui-kit preview')
        expect(scripts).toMatch(/never|only/i)
        expect(scripts).toContain('PRAGMA journal_mode = WAL')
    })
})
