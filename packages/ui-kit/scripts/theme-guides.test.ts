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

describe('components.css follows the scheme', () => {
    const css = read('src/ui/styles/components.css')

    it('components.css has no hex or rgb color literal', () => {
        expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/)
    })

    it('components.css defines no custom property', () => {
        expect(css).not.toMatch(/(^|[{;\s])--[a-z0-9-]+\s*:/)
    })

    it('components.css mixes accent and black with transparent', () => {
        expect(css).toContain(
            'color-mix(in srgb, var(--accent) 35%, transparent)'
        )
        expect(css).toContain('color-mix(in srgb, black 55%, transparent)')
    })

    it('the theme guide says workbench.css stays dark in both schemes', () => {
        const guide = read('docs/ui-kit-theme.md')
        const paragraph = guide
            .split(/\n\s*\n/)
            .find((p) => p.includes('workbench.css'))
        expect(paragraph).toBeDefined()
        expect(paragraph).toMatch(/dark/i)
        expect(paragraph).toMatch(/both/i)
    })
})

describe('the part stylesheets follow the scheme', () => {
    const sheets = [
        'src/ui/styles/fields.css',
        'src/ui/styles/display.css',
        'src/ui/styles/navigation.css',
        'src/ui/styles/layout.css',
    ]

    it.each(sheets)('%s has no hex or rgb color literal', (path) => {
        expect(read(path)).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/)
    })

    it.each(sheets)('%s defines no custom property', (path) => {
        expect(read(path)).not.toMatch(/(^|[{;\s])--[a-z0-9-]+\s*:/)
    })

    it.each(sheets)('styles.css imports %s', (path) => {
        expect(read('src/ui/styles.css')).toContain(
            `@import './styles/${path.split('/').pop()}';`
        )
    })
})

describe('workbench.css: the form fields, tabs and bottom bar follow the scheme', () => {
    const css = read('src/ui/styles/workbench.css').replace(
        /\/\*[^]*?\*\//g,
        ''
    )
    /** The declarations of every rule whose selector list is exactly `selector`. */
    const rules = (selector: string) =>
        [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
            .filter((m) => m[1]?.trim() === selector)
            .map((m) => m[2] ?? '')
            .join(';')

    const parts = [
        '.ui-input',
        '.ui-input:focus',
        '.ui-field--invalid .ui-input',
        '.ui-textarea',
        '.ui-textarea:focus',
        '.ui-tab',
        '.ui-tab:hover',
        '.ui-tab--active',
        '.ui-tabs',
        '.ui-bottom-bar',
    ]

    it.each(parts)('%s has no hex or rgb color literal', (selector) => {
        const body = rules(selector)
        expect(body).not.toBe('')
        expect({ selector, body }).not.toEqual({
            selector,
            body: expect.stringMatching(/#[0-9a-fA-F]{3,8}\b|rgba?\(/),
        })
    })

    it('a text input and a text area draw their background from --bg-input', () => {
        expect(rules('.ui-input')).toContain('background: var(--bg-input)')
        expect(rules('.ui-textarea')).toContain('background: var(--bg-input)')
    })

    it('the active tab border and the bottom bar mix tokens with transparent', () => {
        expect(rules('.ui-tab--active')).toContain(
            'color-mix(in srgb, var(--accent) 35%, transparent)'
        )
        // The bottom bar's fill is a token (#973); its default is the mix.
        expect(rules('.ui-bottom-bar')).toContain('var(--ui-bottom-bar-bg)')
        expect(read('src/ui/styles/text-form-tokens.css')).toContain(
            '--ui-bottom-bar-bg: color-mix(in srgb, var(--bg-elevated) 94%, transparent);'
        )
    })

    it('the theme guide names --bg-input for the workbench.css form fields', () => {
        const paragraph = read('docs/ui-kit-theme.md')
            .split(/\n\s*\n/)
            .find((p) => p.includes('workbench.css'))
        expect(paragraph).toContain('--bg-input')
        expect(paragraph).toContain('.ui-bottom-bar')
    })
})

describe('the theme in the docs', () => {
    it('the testing guide documents request on the Views, server markup line', () => {
        const line = read('docs/ui-kit-testing.md')
            .split('\n')
            .find((l) => l.includes('Views, server markup'))
        expect(line).toContain('request')
        expect(line).toContain('locals')
        expect(line).toContain('renderHtmlAsync')
        expect(line).toContain('formFlash')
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

    it('the rules and structure guides name .component.css', () => {
        const docs = ['docs/ui-kit-rules.md', 'docs/ui-kit-structure.md']
        const silent = docs.filter(
            (path) => !read(path).includes('.component.css')
        )
        expect(silent).toEqual([])
    })

    it('the README and the rules, architecture, structure and theme guides name src/theme.css; the rules guide drops "one app token stylesheet"', () => {
        const docs = [
            'README.md',
            'docs/ui-kit-rules.md',
            'docs/ui-kit-architecture.md',
            'docs/ui-kit-structure.md',
            'docs/ui-kit-theme.md',
        ]
        const silent = docs.filter(
            (path) => !read(path).includes('src/theme.css')
        )
        expect(silent).toEqual([])
        expect(read('docs/ui-kit-rules.md')).not.toContain(
            'one app token stylesheet'
        )
    })
})
