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

describe('Button shapes: styles', () => {
    test('lg is 52 px tall; full fills the width', () => {
        expect(rule('.ui-button--lg')).toContain('min-height: 52px')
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
