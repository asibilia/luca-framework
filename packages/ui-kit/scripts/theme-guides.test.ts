import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * The theme in the kit's README and guides: the theme guide, its links,
 * the README's subpath rows, and `renderHtml`'s `request` in the testing
 * guide.
 */
const KIT = join(import.meta.dir, '..')
const read = (path: string) => readFileSync(join(KIT, path), 'utf8')

/** The README's Subpaths table row for `subpath`. */
function subpathRow(subpath: string): string {
    const readme = read('README.md')
    const section = readme.slice(readme.indexOf('## Subpaths'))
    const rows = section.split('\n').filter((line) => line[0] === '|')
    return rows.find((row) => row.startsWith(`| \`${subpath}\` |`)) ?? ''
}

describe('the theme in the docs', () => {
    it('the testing guide documents request on the Views, server markup line', () => {
        const line = read('docs/ui-kit-testing.md')
            .split('\n')
            .find((l) => l.includes('Views, server markup'))
        expect(line).toContain('request')
    })

    it('the theme guide says prerendered pages have no data-theme and follow only prefers-color-scheme, and covers auto', () => {
        const guide = read('docs/ui-kit-theme.md')
        expect(guide).toContain('auto')
        const prerender = guide
            .split(/\n\s*\n/)
            .filter((paragraph) => /prerender/i.test(paragraph))
        expect(
            prerender.some(
                (paragraph) =>
                    paragraph.includes('data-theme') &&
                    paragraph.includes('prefers-color-scheme')
            )
        ).toBe(true)
    })

    it('the rules guide and the README guide table link the theme guide; the subpath rows list the theme exports', () => {
        expect(read('docs/ui-kit-rules.md')).toContain('ui-kit-theme.md')
        const readme = read('README.md')
        const guides = readme
            .slice(0, readme.indexOf('## Stack'))
            .split('\n')
            .filter((line) => line[0] === '|')
        expect(
            guides.some((row) => row.includes('(docs/ui-kit-theme.md)'))
        ).toBe(true)
        const logic = subpathRow('/logic')
        for (const name of ['applyTheme', 'ThemeChoice', 'themeOfCookieHeader'])
            expect(logic).toContain(name)
        expect(subpathRow('/server')).toContain('themeCookie')
    })
})
