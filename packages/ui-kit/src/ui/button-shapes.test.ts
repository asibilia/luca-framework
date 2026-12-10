import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { renderHtml } from '../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the view with the kit's
// own preload before importing it.
await import('../test/solid-preload.ts')
const { ButtonShapesView } =
    await import('../../testing/button-shapes-view.tsx')

const noop = () => {}
const CSS = readFileSync(
    join(import.meta.dir, 'styles', 'components.css'),
    'utf8'
).replace(/\/\*[^]*?\*\//g, '')

/** The first `:root` block of tokens.css: the tokens every scheme shares. */
const TOKENS: Record<string, string> = Object.fromEntries(
    (
        /:root\s*\{([^}]*)\}/.exec(
            readFileSync(
                join(import.meta.dir, 'styles', 'tokens.css'),
                'utf8'
            ).replace(/\/\*[^]*?\*\//g, '')
        )?.[1] ?? ''
    )
        .split(';')
        .map((part) => part.split(':').map((side) => side.trim()))
        .filter((pair) => pair.length === 2)
)

/** The declarations of the CSS rule whose selector list is exactly `selector`. */
function rule(selector: string): string {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const match = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(
        CSS
    )
    return match?.[1] ?? ''
}

describe('Button and SubmitButton shapes: server markup', () => {
    const page = renderHtml({ view: ButtonShapesView, state: null, send: noop })
    /** The opening tag of the button with `testId`. */
    const tag = (testId: string) =>
        new RegExp(`<button\\b[^>]*data-testid="${testId}"[^>]*>`).exec(
            page.html
        )?.[0] ?? ''
    const classes = (testId: string) =>
        (/class="([^"]*)"/.exec(tag(testId))?.[1] ?? '').split(/\s+/)

    test('a button with no shape props has only its base class, as before', () => {
        expect(classes('plain')).toEqual(['ui-button'])
        expect(classes('medium')).toEqual(['ui-button'])
    })

    test('size lg, fullWidth and edge add their classes to Button', () => {
        expect(classes('cta')).toEqual(
            expect.arrayContaining([
                'ui-button',
                'ui-button--primary',
                'ui-button--lg',
                'ui-button--full',
                'ui-button--edge',
            ])
        )
        expect(classes('secondary')).toEqual(
            expect.arrayContaining(['ui-button--sm', 'ui-button--edge'])
        )
        expect(classes('secondary')).not.toContain('ui-button--primary')
    })

    test('SubmitButton takes the same size, fullWidth and edge', () => {
        expect(tag('submit')).toContain('type="submit"')
        expect(classes('submit')).toEqual(
            expect.arrayContaining([
                'ui-button--primary',
                'ui-button--lg',
                'ui-button--full',
                'ui-button--edge',
            ])
        )
    })
})

describe('LinkButton and the success variant: server markup', () => {
    const page = renderHtml({ view: ButtonShapesView, state: null, send: noop })
    /** The opening tag of the element with `testId`. */
    const tag = (testId: string) =>
        new RegExp(`<(?:a|button)\\b[^>]*data-testid="${testId}"[^>]*>`).exec(
            page.html
        )?.[0] ?? ''
    const classes = (testId: string) =>
        (/class="([^"]*)"/.exec(tag(testId))?.[1] ?? '').split(/\s+/)

    test('LinkButton is a real link with the button class, and no type or disabled', () => {
        const link = page.getByRole('link', 'Plain link')
        expect(link.attributes.href).toBe('/plain')
        expect(tag('link-plain')).toMatch(/^<a\b/)
        expect(classes('link-plain')).toEqual(['ui-button'])
        for (const id of ['link-plain', 'link-cta', 'link-danger']) {
            expect(tag(id)).not.toContain('type=')
            expect(tag(id)).not.toContain('disabled')
        }
    })

    test('LinkButton takes each variant and shape class Button takes', () => {
        expect(classes('link-cta')).toEqual(
            expect.arrayContaining([
                'ui-button--primary',
                'ui-button--lg',
                'ui-button--full',
                'ui-button--edge',
            ])
        )
        expect(classes('link-danger')).toEqual(
            expect.arrayContaining(['ui-button--danger', 'ui-button--sm'])
        )
        expect(classes('link-ghost')).toContain('ui-button--ghost')
        expect(classes('link-success')).toEqual(
            expect.arrayContaining(['ui-button--success', 'ui-button--edge'])
        )
    })

    test('variant success is ui-button--success on Button and SubmitButton', () => {
        expect(classes('approve')).toContain('ui-button--success')
        expect(classes('approve')).not.toContain('ui-button--primary')
        expect(classes('submit-success')).toContain('ui-button--success')
        expect(classes('submit-success')).not.toContain('ui-button--primary')
    })
})

describe('the dashed variant', () => {
    const page = renderHtml({ view: ButtonShapesView, state: null, send: noop })
    const classes = (testId: string) =>
        (
            /class="([^"]*)"/.exec(
                new RegExp(
                    `<(?:a|button)\\b[^>]*data-testid="${testId}"[^>]*>`
                ).exec(page.html)?.[0] ?? ''
            )?.[1] ?? ''
        ).split(/\s+/)

    test('is ui-button--dashed on Button, SubmitButton and LinkButton, with its shape', () => {
        expect(classes('dashed')).toEqual([
            'ui-button',
            'ui-button--dashed',
            'ui-button--sm',
        ])
        expect(classes('submit-dashed')).toEqual([
            'ui-button',
            'ui-button--dashed',
        ])
        expect(classes('link-dashed')).toEqual(
            expect.arrayContaining(['ui-button--dashed', 'ui-button--full'])
        )
    })

    test('edge does nothing on it: its dashes go all round', () => {
        expect(classes('link-dashed')).not.toContain('ui-button--edge')
    })

    test('draws its dashes, label and fill from its tokens', () => {
        const dashed = rule('.ui-button--dashed')
        expect(dashed).toContain('border-style: dashed')
        expect(dashed).toContain(
            'border-width: var(--ui-button-dashed-border-width)'
        )
        expect(dashed).toContain('border-color: var(--ui-button-dashed-border)')
        expect(dashed).toContain('color: var(--ui-button-dashed-text)')
        expect(dashed).toContain('background: var(--ui-button-dashed-bg)')
        expect(TOKENS['--ui-button-dashed-border-width']).toBe('2px')
    })
})

describe('Button shapes: styles', () => {
    test('each size reads its height and radius tokens, lg its weight', () => {
        expect(rule('.ui-button')).toContain(
            'min-height: var(--ui-button-height-md)'
        )
        expect(rule('.ui-button')).toContain(
            'border-radius: var(--ui-button-radius-md)'
        )
        expect(rule('.ui-button--sm')).toContain(
            'min-height: var(--ui-button-height-sm)'
        )
        expect(rule('.ui-button--sm')).toContain(
            'border-radius: var(--ui-button-radius-sm)'
        )
        expect(rule('.ui-button--lg')).toContain(
            'min-height: var(--ui-button-height-lg)'
        )
        expect(rule('.ui-button--lg')).toContain(
            'border-radius: var(--ui-button-radius-lg)'
        )
        expect(rule('.ui-button--lg')).toContain(
            'font-weight: var(--ui-button-font-weight-lg)'
        )
    })

    test('the shape tokens default to the look before them', () => {
        expect(TOKENS).toMatchObject({
            '--ui-button-height-sm': 'auto',
            '--ui-button-height-md': 'auto',
            '--ui-button-height-lg': '52px',
            '--ui-button-radius-sm': 'var(--radius-sm)',
            '--ui-button-radius-md': 'var(--radius-sm)',
            '--ui-button-radius-lg': 'var(--radius-md)',
            '--ui-button-font-weight-lg': '700',
        })
    })

    test('a LinkButton is centred and not underlined; success draws from tokens', () => {
        const link = rule('a.ui-button')
        expect(link).toContain('display: inline-flex')
        expect(link).toContain('justify-content: center')
        expect(link).toContain('text-decoration: none')
        expect(rule('.ui-button--success')).toContain(
            'background: var(--success)'
        )
        expect(
            rule(
                '.ui-button--success.ui-button--edge,\n.ui-button--success.ui-button--edge:hover:not(:disabled)'
            )
        ).toContain('border-bottom-color: var(--success-edge)')
    })

    test('full fills the width', () => {
        expect(rule('.ui-button--full')).toContain('width: 100%')
    })

    test('the edge is a 3 px bottom border drawn from tokens', () => {
        const base = rule('.ui-button--edge')
        expect(base).toContain('border-bottom-width: 3px')
        expect(base).toContain('var(--border-strong)')
        expect(
            rule(
                '.ui-button--primary.ui-button--edge,\n.ui-button--primary.ui-button--edge:hover:not(:disabled)'
            )
        ).toContain('border-bottom-color: var(--accent-edge)')
        expect(
            rule(
                '.ui-button--danger.ui-button--edge,\n.ui-button--danger.ui-button--edge:hover:not(:disabled)'
            )
        ).toContain('border-bottom-color: var(--danger)')
    })
})

describe('the filled variants: label colour tokens', () => {
    const tokensCss = readFileSync(
        join(import.meta.dir, 'styles', 'tokens.css'),
        'utf8'
    )
    const labels: Record<string, string> = {
        primary: 'var(--bg)',
        success: 'var(--bg)',
        danger: 'var(--danger)',
    }

    test('primary, success and danger read their label from a token', () => {
        for (const variant of Object.keys(labels))
            expect(rule(`.ui-button--${variant}`)).toContain(
                `color: var(--ui-button-${variant}-text)`
            )
    })

    test("each is set in all three scheme blocks, defaulting to today's label", () => {
        for (const [variant, value] of Object.entries(labels)) {
            const lines = tokensCss.match(
                new RegExp(`--ui-button-${variant}-text: ([^;]+);`, 'g')
            )
            expect(lines).toEqual([
                `--ui-button-${variant}-text: ${value};`,
                `--ui-button-${variant}-text: ${value};`,
                `--ui-button-${variant}-text: ${value};`,
            ])
        }
    })
})

describe('the default variant: tokens', () => {
    test('its fill, label and border read tokens that default to today', () => {
        const base = rule('.ui-button')
        expect(base).toContain('background: var(--ui-button-default-bg)')
        expect(base).toContain('color: var(--ui-button-default-text)')
        expect(base).toContain(
            'border: 1px solid var(--ui-button-default-border)'
        )
        const tokens = readFileSync(
            join(import.meta.dir, 'styles', 'tokens.css'),
            'utf8'
        )
        expect(
            tokens.match(/--ui-button-default-bg: var\(--bg-surface\);/g)
        ).toHaveLength(3)
    })

    test('its hover border reads --ui-button-default-hover-border', () => {
        expect(rule('.ui-button:hover:not(:disabled)')).toContain(
            'border-color: var(--ui-button-default-hover-border)'
        )
    })

    test('an edge button colours its bottom edge on hover from --ui-button-default-hover-edge', () => {
        expect(rule('.ui-button--edge')).toContain(
            'border-bottom-color: var(--border-strong)'
        )
        expect(rule('.ui-button--edge:hover:not(:disabled)')).toContain(
            'border-bottom-color: var(--ui-button-default-hover-edge)'
        )
    })

    test('a ghost edge keeps its grey bottom edge on hover, as before', () => {
        expect(
            rule(
                '.ui-button--ghost.ui-button--edge,\n.ui-button--ghost.ui-button--edge:hover:not(:disabled)'
            )
        ).toContain('border-bottom-color: var(--border-strong)')
        expect(rule('.ui-button--ghost:hover:not(:disabled)')).toContain(
            'border-color: var(--border)'
        )
    })

    test("both hover tokens are set in all three scheme blocks, defaulting to today's accent", () => {
        const tokens = readFileSync(
            join(import.meta.dir, 'styles', 'tokens.css'),
            'utf8'
        )
        expect(
            tokens.match(/--ui-button-default-hover-border: var\(--accent\);/g)
        ).toHaveLength(3)
        expect(
            tokens.match(
                /--ui-button-default-hover-edge: var\(--accent-edge\);/g
            )
        ).toHaveLength(3)
    })
})
