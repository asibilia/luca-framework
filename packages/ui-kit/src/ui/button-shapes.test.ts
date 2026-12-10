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

    test('the edge is a 3 px bottom border drawn from tokens, kept on hover', () => {
        const base = rule(
            '.ui-button--edge,\n.ui-button--edge:hover:not(:disabled)'
        )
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
