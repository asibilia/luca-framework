import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

/**
 * The kit's theme tokens as a public contract: each token sheet
 * (`tokens.css`, and `text-form-tokens.css` for the text, feedback and form
 * parts) holds a `:root` block of non-color tokens, a dark block, and two
 * light blocks (the `prefers-color-scheme` one and the forced `data-theme`
 * one), and the theme guides list every token in their token tables.
 */
const KIT = join(import.meta.dir, '..', '..', '..')
const SHEETS = ['tokens.css', 'text-form-tokens.css'].map((name) => ({
    name,
    css: readFileSync(join(import.meta.dir, name), 'utf8').replace(
        /\/\*[^]*?\*\//g,
        ''
    ),
}))
const GUIDES = [
    'ui-kit-theme.md',
    'ui-kit-theme-parts.md',
    'ui-kit-theme-forms.md',
].map((name) => join(KIT, 'docs', name))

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
    '--ui-header-back-text': 'var(--text-muted)',
    '--ui-header-back-bg': 'transparent',
    '--ui-header-back-border': 'transparent',
    '--ui-button-danger-bg': 'var(--danger-soft)',
    '--ui-button-danger-border':
        'color-mix(in srgb, var(--danger) 40%, transparent)',
    '--ui-card-muted-bg': 'var(--bg-surface)',
    '--ui-card-muted-border': 'transparent',
    '--ui-card-edge-color': 'var(--border)',
    '--ui-tabs-underline-active-text': 'var(--ui-tabs-underline-color)',
    '--ui-status-dot-online-text': 'var(--text-muted)',
    '--ui-link-color': 'var(--accent)',
    '--ui-popover-trigger-bg': 'var(--ui-button-default-bg)',
    '--ui-popover-trigger-border': 'var(--ui-button-default-border)',
    '--ui-bar-value-color': 'var(--text-muted)',
    '--ui-input-border-color': 'var(--border-strong)',
    '--ui-text-danger': 'var(--danger)',
    '--ui-text-warning': 'var(--warning)',
    '--ui-text-success': 'var(--success)',
    '--ui-notice-info-bg': 'var(--accent-soft)',
    '--ui-notice-info-border':
        'color-mix(in srgb, var(--accent) 35%, transparent)',
    '--ui-notice-info-title': 'var(--text)',
    '--ui-notice-info-text': 'var(--text-muted)',
    '--ui-notice-success-bg': 'var(--success-soft)',
    '--ui-notice-success-border':
        'color-mix(in srgb, var(--success) 35%, transparent)',
    '--ui-notice-success-title': 'var(--text)',
    '--ui-notice-success-text': 'var(--text-muted)',
    '--ui-notice-warning-bg': 'var(--warning-soft)',
    '--ui-notice-warning-border':
        'color-mix(in srgb, var(--warning) 35%, transparent)',
    '--ui-notice-warning-title': 'var(--text)',
    '--ui-notice-warning-text': 'var(--text-muted)',
    '--ui-notice-danger-bg': 'var(--danger-soft)',
    '--ui-notice-danger-border':
        'color-mix(in srgb, var(--danger) 40%, transparent)',
    '--ui-notice-danger-title': 'var(--text)',
    '--ui-notice-danger-text': 'var(--text-muted)',
    '--ui-disclosure-bg': 'var(--bg-surface)',
    '--ui-disclosure-border': 'var(--border)',
    '--ui-field-label-color': 'var(--text-muted)',
    '--ui-code-field-box-bg': 'var(--bg-input)',
    '--ui-choice-tile-checked-border': 'var(--accent)',
    '--ui-choice-tile-checked-bg': 'var(--accent-soft)',
    '--ui-choice-tile-check-color': 'transparent',
    '--ui-segmented-track-bg': 'var(--ui-tabs-segmented-bg)',
    '--ui-segmented-thumb-bg': 'var(--ui-tabs-segmented-active-bg)',
    '--ui-bottom-bar-bg':
        'color-mix(in srgb, var(--bg-elevated) 94%, transparent)',
    '--ui-bottom-bar-border': 'var(--border-strong)',
    '--ui-field-error-color': '#fca5a5',
    '--ui-list-marker-color': 'var(--text-muted)',
    '--ui-card-accent-title': 'var(--text)',
    '--ui-card-success-title': 'var(--text)',
    '--ui-card-warning-title': 'var(--text)',
    '--ui-card-danger-title': 'var(--text)',
    '--ui-card-violet-title': 'var(--text)',
    '--ui-notice-neutral-bg': 'var(--bg-surface)',
    '--ui-notice-neutral-border': 'var(--border)',
    '--ui-notice-neutral-title': 'var(--text)',
    '--ui-notice-neutral-text': 'var(--text-muted)',
    '--ui-disclosure-marker-end-color': 'var(--text-muted)',
    '--ui-status-dot-offline-text': 'var(--text-muted)',
    '--ui-status-dot-warning-text': 'var(--text-muted)',
    '--ui-status-dot-danger-text': 'var(--text-muted)',
    '--ui-badge-neutral-solid-bg': 'var(--text)',
    '--ui-badge-neutral-solid-text': 'var(--bg)',
    '--ui-badge-info-solid-bg': 'var(--accent)',
    '--ui-badge-info-solid-text': 'var(--bg)',
    '--ui-badge-success-solid-bg': 'var(--success)',
    '--ui-badge-success-solid-text': 'var(--bg)',
    '--ui-badge-warning-solid-bg': 'var(--warning)',
    '--ui-badge-warning-solid-text': 'var(--bg)',
    '--ui-badge-danger-solid-bg': 'var(--danger)',
    '--ui-badge-danger-solid-text': 'var(--bg)',
    '--ui-badge-violet-solid-bg': 'var(--violet)',
    '--ui-badge-violet-solid-text': 'var(--bg)',
    '--ui-code-field-box-border': 'var(--ui-input-border-color)',
    '--ui-code-field-box-failed-border': 'var(--ui-code-field-box-border)',
    '--ui-field-hint-color': 'var(--text-muted)',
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
    'content',
    'keyword',
    'shadow',
    'opacity',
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

/** Every sheet's first block `pattern` matches (group 1), merged, or a failure. */
function block(pattern: RegExp, what: string): Record<string, string> {
    const out: Record<string, string> = {}
    for (const sheet of SHEETS) {
        const body = pattern.exec(sheet.css)?.[1]
        if (body === undefined)
            throw new Error(`${sheet.name} has no ${what} block`)
        for (const [name, value] of Object.entries(declarations(body)))
            if (!(name in out)) out[name] = value
    }
    return out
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

/** Every token table row in the theme guides, keyed by the header cells. */
function tableRows(): Record<string, string>[] {
    const rows: Record<string, string>[] = []
    for (const guide of GUIDES) {
        const lines = readFileSync(guide, 'utf8').split('\n')
        const cells = (line: string) => line.trim().slice(1, -1).split('|')
        const isHeader = (line: string) =>
            line.trim().startsWith('|') &&
            cells(line)
                .map((cell) => cell.trim())
                .join(',') === 'Token,Kind,Dark,Light,Use'
        const starts = lines.flatMap((line, i) => (isHeader(line) ? [i] : []))
        if (starts.length === 0) throw new Error(`${guide} has no token table`)
        for (const start of starts) {
            const header = cells(lines[start] ?? '').map((cell) => cell.trim())
            for (const line of lines.slice(start + 2)) {
                if (!line.trim().startsWith('|')) break
                const values = cells(line).map(unticked)
                rows.push(
                    Object.fromEntries(
                        header.map((key, i) => [key, values[i] ?? ''])
                    )
                )
            }
        }
    }
    return rows
}

describe('tokens.css and the theme guide', () => {
    test('the set of -- names in the token sheets equals the Token column of the guide tables', () => {
        const names = new Set(
            SHEETS.flatMap((s) => s.css.match(/--[a-z0-9-]+(?=\s*:)/g) ?? [])
        )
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
        const guide = readFileSync(GUIDES[0] ?? '', 'utf8')
        for (const kind of KINDS) expect(guide).toContain(`\`${kind}\``)
    })
})

describe('the token sheets', () => {
    test('a token is declared in one sheet only', () => {
        const [first, second] = SHEETS.map(
            (s) => new Set(s.css.match(/--[a-z0-9-]+(?=\s*:)/g) ?? [])
        )
        expect([...(first ?? [])].filter((n) => second?.has(n))).toEqual([])
    })

    test('styles.css loads text-form-tokens.css right after tokens.css', () => {
        const styles = readFileSync(
            join(import.meta.dir, '..', 'styles.css'),
            'utf8'
        )
        expect(styles).toContain(
            "@import './styles/tokens.css';\n@import './styles/text-form-tokens.css';"
        )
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
