import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import * as check from './check.ts'
import { THEME_GUIDES, themeFileProblems } from './theme-check.ts'

/**
 * `themeProblems`: what an app's `src/theme.css` may hold (custom
 * properties that are public kit tokens or `--app-*`, in `:root`,
 * `html[data-theme]` and `prefers-color-scheme` blocks; `@font-face` on the
 * app's font hosts; `@import` of the app's style hosts).
 */
describe('themeProblems', () => {
    const PUBLIC_TOKENS = ['--accent', '--accent-soft', '--font-sans']
    const ONLY_TOKENS =
        'src/theme.css may hold only custom properties, @font-face and @import; found'

    /** The problems of `css` with the test's public tokens and no hosts. */
    const problems = (
        css: string,
        hosts: { styleHosts?: string[]; fontHosts?: string[] } = {}
    ) =>
        check.themeProblems({
            css,
            publicTokens: PUBLIC_TOKENS,
            styleHosts: hosts.styleHosts ?? [],
            fontHosts: hosts.fontHosts ?? [],
        })

    it('passes comments, kit tokens and --app-* in :root and data-theme blocks, a prefers-color-scheme block, and a local @font-face', () => {
        const css = [
            '/* The app theme. */',
            ':root { --accent: #c00; --app-brand: #fc0 }',
            'html[data-theme="light"] { --accent: #900 }',
            '@media (prefers-color-scheme: light) {',
            '    :root:not([data-theme="dark"]) { --accent: #900 }',
            '}',
            '@font-face {',
            '    font-family: "Pkmn";',
            '    src: url("/fonts/pkmn.woff2");',
            '}',
            '',
        ].join('\n')
        expect(problems(css)).toEqual([])
    })

    it('reports a custom property that is neither a kit token nor --app-*', () => {
        expect(problems(':root { --accnt: red }')).toEqual([
            'src/theme.css sets --accnt, which is neither a kit token nor --app-*.',
        ])
    })

    it('reports a rule block whose selector is not :root or html[data-theme]', () => {
        expect(problems('.card { color: red }')).toEqual([
            `${ONLY_TOKENS} ".card".`,
        ])
    })

    it('reports a plain property in :root', () => {
        expect(problems(':root { color: red }')).toEqual([
            `${ONLY_TOKENS} "color" in :root.`,
        ])
    })

    it('reports an @media block other than prefers-color-scheme', () => {
        expect(
            problems('@media (min-width: 40rem) { :root { --accent: red } }')
        ).toEqual([`${ONLY_TOKENS} "@media (min-width: 40rem)".`])
    })

    it('ignores a rule inside a comment', () => {
        expect(problems('/* .card { color: red } */')).toEqual([])
    })

    it('allows an @import only of an https URL on one of the style hosts', () => {
        expect(
            problems('@import url("https://fonts.example.com/x.css");')
        ).toEqual([
            "src/theme.css imports https://fonts.example.com/x.css, which isn't in the app's style hosts (src/security.ts).",
        ])
        expect(
            problems('@import "https://fonts.example.com/x.css";', {
                styleHosts: ['https://fonts.example.com'],
            })
        ).toEqual([])
        expect(
            problems('@import "./x.css";', {
                styleHosts: ['https://fonts.example.com'],
            })
        ).toEqual([
            "src/theme.css imports ./x.css, which isn't in the app's style hosts (src/security.ts).",
        ])
    })

    it('allows an @font-face url on another origin only when it is one of the font hosts', () => {
        const css = [
            '@font-face {',
            '    font-family: "Pkmn";',
            '    src: url("https://cdn.example.com/a.woff2");',
            '}',
            '',
        ].join('\n')
        expect(problems(css)).toEqual([
            "src/theme.css loads the font https://cdn.example.com/a.woff2, which isn't in the app's font hosts (src/security.ts).",
        ])
        expect(
            problems(css, { fontHosts: ['https://cdn.example.com'] })
        ).toEqual([])
    })
})

/**
 * `componentCssProblems`: what an app component's `.component.css` may
 * hold (var() values for colors, radii and fonts).
 */
describe('componentCssProblems', () => {
    const PATH = 'src/components/card.component.css'
    const problems = (css: string) =>
        check.componentCssProblems({ path: PATH, css })

    it('reports a color literal', () => {
        expect(problems('.card { color: #f00 }')).toEqual([
            `${PATH} uses the color literal #f00; use var() of a theme token.`,
        ])
    })

    it('reports a named color and a literal font family, and passes var() values', () => {
        expect(problems('.card { color: red }')).toEqual([
            `${PATH} sets color to "red"; use var() of a theme token.`,
        ])
        expect(problems('.card { font-family: Arial }')).toEqual([
            `${PATH} sets font-family to "Arial"; use var() of a theme token.`,
        ])
        expect(
            problems(
                '.card { color: var(--app-brand); border-radius: var(--radius-md); font-family: var(--font-display) }'
            )
        ).toEqual([])
    })

    it('ignores a commented-out rule', () => {
        expect(problems('/* .card { color: red } */')).toEqual([])
    })
})

describe('themeFileProblems: the kit tokens', () => {
    it("accepts every token in the theme guides' tables in an app src/theme.css, the part and form tokens too", () => {
        const tokens = THEME_GUIDES.flatMap((name) => {
            const guide = readFileSync(
                join(import.meta.dir, '..', '..', 'docs', name),
                'utf8'
            )
            return [...guide.matchAll(/^\| `(--[a-z0-9-]+)` \|/gm)].map(
                (m) => m[1] ?? ''
            )
        })
        expect(tokens).toEqual(
            expect.arrayContaining([
                '--ui-notice-info-bg',
                '--ui-field-label-color',
                '--ui-card-muted-bg',
                '--success-edge',
                '--ui-button-height-md',
                '--ui-button-radius-lg',
                '--ui-button-font-weight-lg',
                '--ui-input-height',
                '--ui-input-border-width',
                '--ui-space-2xs',
                '--ui-list-gap',
                '--ui-badge-danger-solid-bg',
                '--ui-form-submit-incomplete-opacity',
                '--ui-code-field-box-failed-border',
            ])
        )
        const appDir = mkdtempSync(join(tmpdir(), 'ui-kit-theme-tokens-'))
        try {
            mkdirSync(join(appDir, 'src'), { recursive: true })
            writeFileSync(
                join(appDir, 'src/theme.css'),
                `:root {\n${tokens.map((t) => `    ${t}: var(--app-x);`).join('\n')}\n}\n`
            )
            expect(themeFileProblems(appDir)).toEqual([])
        } finally {
            rmSync(appDir, { recursive: true, force: true })
        }
    })
})
