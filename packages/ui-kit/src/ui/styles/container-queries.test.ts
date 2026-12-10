import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

const STYLES = import.meta.dir
const GUIDE = join(STYLES, '..', '..', '..', 'docs', 'ui-kit-theme.md')

/** Every kit stylesheet, comments stripped, by file name. */
const sheets = readdirSync(STYLES)
    .filter((name) => name.endsWith('.css'))
    .map((name) => ({
        name,
        css: readFileSync(join(STYLES, name), 'utf8').replace(
            /\/\*[^]*?\*\//g,
            ''
        ),
    }))

/** The named container breakpoints (the theme guide's "Breakpoints" table). */
const BREAKPOINTS = ['20rem', '22rem', '36rem', '48rem', '60rem', '65rem']

describe('parts lay out by their container (#958)', () => {
    test('there are stylesheets to check', () => {
        expect(sheets.map((s) => s.name)).toContain('layout.css')
    })

    test.each(sheets)(
        '$name has no width @media query (only prefers-* and print)',
        ({ css }) => {
            for (const match of css.matchAll(/@media\s*([^{]*)\{/g)) {
                const condition = match[1]?.trim() ?? ''
                expect(condition).toMatch(
                    /^(\(prefers-[a-z-]+:\s*[a-z-]+\)|print)$/
                )
            }
        }
    )

    test.each(sheets)(
        '$name uses only the named breakpoints in @container',
        ({ css }) => {
            for (const match of css.matchAll(/@container\s*([^{]*)\{/g)) {
                const widths = [
                    ...(match[1] ?? '').matchAll(/(\d+(?:\.\d+)?rem)/g),
                ]
                expect(widths.length).toBeGreaterThan(0)
                for (const width of widths)
                    expect(BREAKPOINTS).toContain(width[1] ?? '')
                expect(match[1]).not.toMatch(/px|var\(/)
            }
        }
    )

    test('ChoiceTiles drop to one column only below 2xs (20rem), so a phone keeps two (#27)', () => {
        const fields = sheets.find((s) => s.name === 'fields.css')?.css ?? ''
        const query =
            /@container \(max-width: ([0-9.]+rem)\) \{\s*\.ui-choice-tiles-grid,/.exec(
                fields
            )
        expect(query?.[1]).toBe('20rem')
    })

    test('the theme guide lists every breakpoint', () => {
        const guide = readFileSync(GUIDE, 'utf8')
        for (const width of BREAKPOINTS)
            expect(guide).toContain(`| \`${width}\` |`)
    })
})
