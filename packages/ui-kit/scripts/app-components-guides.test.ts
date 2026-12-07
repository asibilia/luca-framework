import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * The app components layer in the kit's README, its guides and the lint
 * plugin's README: the term is defined, the `/ui/html` subpath is listed,
 * and the old "a raw HTML tag is always a type error" wording is gone.
 */
const KIT = join(import.meta.dir, '..')
const PLUGIN = join(KIT, '..', 'oxlint-plugin-ui-kit')
const read = (path: string) => readFileSync(path, 'utf8')
const APP_COMPONENT = /app component/i
const OLD_README_NOTE =
    "app JSX is the kit's closed set, so a raw HTML tag is a type error."

describe('app components in the docs', () => {
    it('the README lists /ui/html in its Subpaths table', () => {
        const readme = read(join(KIT, 'README.md'))
        const section = readme.slice(readme.indexOf('## Subpaths'))
        const rows = section.split('\n').filter((line) => line[0] === '|')
        expect(rows.some((row) => row.includes('`/ui/html`'))).toBe(true)
    })

    it('the rules guide defines app components in a dated owner decision (2026-12-07) and its closed-kit bullet names src/components/', () => {
        const rules = read(join(KIT, 'docs', 'ui-kit-rules.md'))
        const decisions = rules.slice(rules.indexOf('## Owner decisions'))
        const lines = decisions.split('\n')
        const dated = lines.filter((line) => line.includes('(2026-12-07)'))
        expect(dated.some((line) => APP_COMPONENT.test(line))).toBe(true)
        const all = rules.split('\n')
        const closedKit = all.filter((line) => /closed kit/i.test(line))
        expect(closedKit.length).toBeGreaterThan(0)
        for (const line of closedKit) expect(line).toContain('src/components/')
    })

    it('the structure guide, the README and the plugin README define app components', () => {
        const structure = read(join(KIT, 'docs', 'ui-kit-structure.md'))
        expect(structure).toMatch(APP_COMPONENT)
        expect(structure).toContain('.component.tsx')
        const readme = read(join(KIT, 'README.md'))
        expect(readme).toMatch(APP_COMPONENT)
        expect(readme).not.toContain(OLD_README_NOTE)
        const plugin = read(join(PLUGIN, 'README.md'))
        expect(plugin).toMatch(APP_COMPONENT)
        expect(plugin).toContain('html-jsx-only-in-components')
    })
})
