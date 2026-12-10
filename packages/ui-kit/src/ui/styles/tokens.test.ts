import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

/**
 * The kit's theme tokens as a public contract: `tokens.css` holds a `:root`
 * block of non-color tokens, a dark block, and two light blocks (the
 * `prefers-color-scheme` one and the forced `data-theme` one), and
 * `docs/ui-kit-theme.md` lists every token in one table.
 */
const KIT = join(import.meta.dir, '..', '..', '..')
const CSS = readFileSync(join(import.meta.dir, 'tokens.css'), 'utf8').replace(
    /\/\*[^]*?\*\//g,
    ''
)
const GUIDE = join(KIT, 'docs', 'ui-kit-theme.md')

const LIGHT: Readonly<Record<string, string>> = {
    '--bg': '#f7f9fc',
    '--bg-elevated': '#ffffff',
    '--bg-surface': '#f1f4f9',
    '--bg-muted': '#e7ecf3',
    '--bg-input': '#ffffff',
    '--border': '#d5dce7',
    '--border-strong': '#b4c0d2',
    '--text': '#0f172a',
    '--text-muted': '#475569',
    '--text-subtle': '#64748b',
    '--accent': '#0369a1',
    '--accent-soft': 'rgba(3, 105, 161, 0.1)',
    '--accent-edge': '#075985',
    '--success': '#047857',
    '--success-soft': 'rgba(4, 120, 87, 0.1)',
    '--success-edge': '#065f46',
    '--warning': '#b45309',
    '--warning-soft': 'rgba(180, 83, 9, 0.1)',
    '--danger': '#b91c1c',
    '--danger-soft': 'rgba(185, 28, 28, 0.1)',
    '--violet': '#6d28d9',
    '--violet-soft': 'rgba(109, 40, 217, 0.1)',
    '--ui-chart-1': '#0284c7',
    '--ui-chart-2': '#7c3aed',
    '--ui-chart-3': '#059669',
    '--ui-chart-4': '#d97706',
    '--ui-chart-5': '#dc2626',
    '--ui-chart-6': '#db2777',
    '--ui-chart-7': '#0891b2',
    '--ui-chart-8': '#65a30d',
    '--ui-chart-9': '#ea580c',
    '--ui-chart-10': '#4f46e5',
    '--ui-chart-11': '#0d9488',
    '--ui-chart-12': '#c026d3',
    '--ui-header-eyebrow-color': 'var(--accent)',
    '--ui-avatar-bg': 'var(--accent-soft)',
    '--ui-avatar-text': 'var(--accent)',
    '--ui-status-dot-online': 'var(--success)',
    '--ui-status-dot-offline': 'var(--text-muted)',
    '--ui-status-dot-warning': 'var(--warning)',
    '--ui-status-dot-danger': 'var(--danger)',
    '--ui-badge-strong-bg': 'var(--text)',
    '--ui-badge-strong-text': 'var(--bg)',
    '--ui-tabs-underline-color': 'var(--accent)',
    '--ui-tabs-segmented-bg': 'var(--bg-surface)',
    '--ui-tabs-segmented-active-bg': 'var(--bg-elevated)',
    '--ui-tab-bar-bg': 'var(--bg-elevated)',
    '--ui-tab-bar-text': 'var(--text-muted)',
    '--ui-tab-bar-active': 'var(--accent)',
    '--ui-tab-bar-pill-bg': 'var(--accent-soft)',
    '--ui-link-list-inset-bg': 'var(--bg-elevated)',
    '--ui-link-list-icon-bg': 'transparent',
    '--ui-link-list-icon-color': 'var(--text-muted)',
    '--ui-image-fallback-bg': 'var(--bg-muted)',
    '--ui-image-fallback-text': 'var(--text-subtle)',
    '--ui-tabs-chips-bg': 'var(--bg-surface)',
    '--ui-tabs-chips-text': 'var(--text-muted)',
    '--ui-tabs-chips-border': 'var(--border)',
    '--ui-tabs-chips-active-bg': 'var(--accent-soft)',
    '--ui-tabs-chips-active-text': 'var(--accent)',
    '--ui-tabs-chips-active-border':
        'color-mix(in srgb, var(--accent) 45%, transparent)',
    '--ui-card-accent-border':
        'color-mix(in srgb, var(--accent) 35%, transparent)',
    '--ui-card-accent-bg': 'var(--bg-elevated)',
    '--ui-card-success-border':
        'color-mix(in srgb, var(--success) 35%, transparent)',
    '--ui-card-success-bg': 'var(--bg-elevated)',
    '--ui-card-warning-border':
        'color-mix(in srgb, var(--warning) 40%, transparent)',
    '--ui-card-warning-bg': 'var(--bg-elevated)',
    '--ui-card-danger-border':
        'color-mix(in srgb, var(--danger) 40%, transparent)',
    '--ui-card-danger-bg': 'var(--bg-elevated)',
    '--ui-card-violet-border':
        'color-mix(in srgb, var(--violet) 40%, transparent)',
    '--ui-card-violet-bg': 'var(--bg-elevated)',
    '--ui-button-dashed-border': 'var(--border-strong)',
    '--ui-button-dashed-text': 'var(--text-muted)',
    '--ui-button-dashed-bg': 'transparent',
    '--ui-button-default-bg': 'var(--bg-surface)',
    '--ui-button-default-text': 'var(--text)',
    '--ui-button-default-border': 'var(--border-strong)',
    '--ui-button-default-hover-border': 'var(--accent)',
    '--ui-button-default-hover-edge': 'var(--accent-edge)',
    '--ui-button-primary-text': 'var(--bg)',
    '--ui-button-success-text': 'var(--bg)',
    '--ui-button-danger-text': 'var(--danger)',
    '--ui-bar-fill': 'var(--accent)',
    '--ui-bar-track': 'var(--bg-muted)',
    '--ui-link-plain-hover-bg': 'var(--bg-muted)',
    '--ui-link-plain-focus-ring': 'var(--accent)',
}
const COLOR_TOKENS = Object.keys(LIGHT)

/** Every token kind the guide table may name. */
const KINDS = [
    'color',
    'radius',
    'font',
    'size',
    'weight',
    'border-width',
    'letter-spacing',
    'line-height',
]

/** The declarations of a block body, by property name. */
function declarations(body: string): Record<string, string> {
    const out: Record<string, string> = {}
    for (const part of body.split(';')) {
        const colon = part.indexOf(':')
        if (colon < 0) continue
        out[part.slice(0, colon).trim()] = part.slice(colon + 1).trim()
    }
    return out
}

/** The body of the first block `pattern` matches (group 1), or a failure. */
function block(pattern: RegExp, what: string): Record<string, string> {
    const body = pattern.exec(CSS)?.[1]
    if (body === undefined) throw new Error(`tokens.css has no ${what} block`)
    return declarations(body)
}

const Q = `["']`
const firstRoot = () => block(/(?:^|\})\s*:root\s*\{([^}]*)\}/, ':root')
const dark = () =>
    block(
        new RegExp(
            `:root\\s*,\\s*html\\[data-theme=${Q}dark${Q}\\]\\s*\\{([^}]*)\\}`
        ),
        ':root, html[data-theme="dark"]'
    )
const mediaLight = () =>
    block(
        new RegExp(
            `@media\\s*\\(\\s*prefers-color-scheme:\\s*light\\s*\\)\\s*\\{\\s*:root:not\\(\\[data-theme=${Q}dark${Q}\\]\\)\\s*\\{([^}]*)\\}`
        ),
        '@media (prefers-color-scheme: light)'
    )
const forcedLight = () =>
    block(
        new RegExp(
            `(?:^|\\})\\s*html\\[data-theme=${Q}light${Q}\\]\\s*\\{([^}]*)\\}`
        ),
        'html[data-theme="light"]'
    )

const unticked = (cell: string) => cell.trim().replace(/^`(.*)`$/, '$1')

/** The guide's token table rows, keyed by the header cells. */
function tableRows(): Record<string, string>[] {
    const lines = readFileSync(GUIDE, 'utf8').split('\n')
    const cells = (line: string) => line.trim().slice(1, -1).split('|')
    const start = lines.findIndex(
        (line) =>
            line.trim().startsWith('|') &&
            cells(line)
                .map((cell) => cell.trim())
                .join(',') === 'Token,Kind,Dark,Light,Use'
    )
    if (start < 0) throw new Error('ui-kit-theme.md has no token table')
    const header = cells(lines[start] ?? '').map((cell) => cell.trim())
    const rows: Record<string, string>[] = []
    for (const line of lines.slice(start + 2)) {
        if (!line.trim().startsWith('|')) break
        const values = cells(line).map(unticked)
        rows.push(
            Object.fromEntries(header.map((key, i) => [key, values[i] ?? '']))
        )
    }
    return rows
}

describe('tokens.css and the theme guide', () => {
    test('the set of -- names in tokens.css equals the Token column of the guide table', () => {
        const names = new Set(CSS.match(/--[a-z0-9-]+(?=\s*:)/g) ?? [])
        const tokens = new Set(tableRows().map((row) => row.Token))
        expect([...tokens].sort()).toEqual([...names].sort())
        expect(names.has('--font-display')).toBe(true)
    })

    test('every color row has its Dark value in the dark block and its Light value in both light blocks', () => {
        const colors = tableRows().filter((row) => row.Kind === 'color')
        expect(colors.map((row) => row.Token).sort()).toEqual(
            [...COLOR_TOKENS].sort()
        )
        const darkValues = dark()
        const media = mediaLight()
        const forced = forcedLight()
        for (const row of colors) {
            const token = row.Token ?? ''
            expect({ token, value: row.Dark }).toEqual({
                token,
                value: darkValues[token],
            })
            expect({ token, value: row.Light }).toEqual({
                token,
                value: media[token],
            })
            expect({ token, value: row.Light }).toEqual({
                token,
                value: forced[token],
            })
        }
    })

    test('the light values are the contract values', () => {
        for (const light of [mediaLight(), forcedLight()]) {
            for (const token of COLOR_TOKENS)
                expect({ token, value: light[token] }).toEqual({
                    token,
                    value: LIGHT[token],
                })
        }
    })
})

describe('token kinds', () => {
    test('every row names a known Kind', () => {
        const unknown = tableRows()
            .filter((row) => !KINDS.includes(row.Kind ?? ''))
            .map((row) => `${row.Token}: ${row.Kind}`)
        expect(unknown).toEqual([])
    })

    test('every token that is not a color is set once, in the first :root block, to its table value', () => {
        const shared = firstRoot()
        const schemes = [dark(), mediaLight(), forcedLight()]
        for (const row of tableRows().filter((r) => r.Kind !== 'color')) {
            const token = row.Token ?? ''
            expect({ token, value: shared[token] }).toEqual({
                token,
                value: row.Dark,
            })
            expect({ token, light: row.Light }).toEqual({
                token,
                light: row.Dark,
            })
            for (const scheme of schemes)
                expect({ token, inScheme: token in scheme }).toEqual({
                    token,
                    inScheme: false,
                })
        }
    })

    test('the guide says which Kinds there are', () => {
        const guide = readFileSync(GUIDE, 'utf8')
        for (const kind of KINDS) expect(guide).toContain(`\`${kind}\``)
    })
})

describe('tokens.css schemes', () => {
    test('the dark block and both light blocks set color-scheme and define every color token', () => {
        const schemes = [
            { scheme: 'dark', values: dark() },
            { scheme: 'light', values: mediaLight() },
            { scheme: 'light', values: forcedLight() },
        ]
        for (const { scheme, values } of schemes) {
            expect(values['color-scheme']).toBe(scheme)
            for (const token of COLOR_TOKENS)
                expect({ token, defined: token in values }).toEqual({
                    token,
                    defined: true,
                })
        }
    })

    test('the first :root block defines --font-display as var(--font-sans)', () => {
        expect(firstRoot()['--font-display']).toBe('var(--font-sans)')
    })
})
