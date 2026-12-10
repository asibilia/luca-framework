import { describe, expect, test } from 'bun:test'

import { formIdle, formSubmitting } from '../logic/form-state.ts'
import { renderHtmlAsync } from '../test/index.ts'

// Plain `bun test` has no Solid preload: compile the view with the kit's own.
await import('../test/solid-preload.ts')
const { FormPartsView } = await import('../../testing/form-parts-view.tsx')

type State = Parameters<typeof FormPartsView>[0]['state']

const render = (state: State) =>
    renderHtmlAsync({ view: FormPartsView, state, send: () => {} })

/** The opening tag of the element with `testId`. */
const tag = (html: string, testId: string) =>
    new RegExp(`<[a-z]+\\b[^>]*data-testid="${testId}"[^>]*>`).exec(
        html
    )?.[0] ?? ''
const classes = (html: string, testId: string) =>
    (/class="([^"]*)"/.exec(tag(html, testId))?.[1] ?? '').split(/\s+/)

describe('FormSubmit takes a shape', () => {
    test('size, fullWidth, edge and variant reach the submit button', async () => {
        const page = await render({ status: formIdle })
        expect(classes(page.html, 'redeem-submit')).toEqual(
            expect.arrayContaining([
                'ui-button--primary',
                'ui-button--lg',
                'ui-button--full',
                'ui-button--edge',
            ])
        )
        expect(page.getByRole('button', 'Redeem').attributes.type).toBe(
            'submit'
        )
    })

    test('while pending it keeps its shape, is disabled and shows the pending label', async () => {
        const page = await render({ status: formSubmitting })
        const button = page.getByRole('button', 'Redeeming...')
        expect(button.attributes.disabled).toBeDefined()
        expect(classes(page.html, 'redeem-submit')).toEqual(
            expect.arrayContaining(['ui-button--lg', 'ui-button--full'])
        )
    })
})

describe('Form errorTitle and layout', () => {
    const failed = {
        _tag: 'Failed',
        message: 'That code didn’t work.',
    } as const

    test('a failed submit shows errorTitle over the message', async () => {
        const page = await render({
            status: failed,
            errorTitle: 'That didn’t work',
        })
        expect(page.html).toContain('That didn’t work')
        expect(page.html).toContain('That code didn’t work.')
        expect(page.html).not.toContain('Couldn&#39;t submit')
        expect(page.html).not.toContain("Couldn't submit")
    })

    test('without errorTitle the title is "Couldn\'t submit"', async () => {
        const page = await render({ status: failed })
        expect(page.html).toMatch(/Couldn(?:'|&#39;)t submit/)
    })

    test('layout inline adds its class; the default does not', async () => {
        const inline = await render({ status: formIdle, layout: 'inline' })
        expect(classes(inline.html, 'redeem-form')).toEqual([
            'ui-form',
            'ui-form--inline',
        ])
        const stack = await render({ status: formIdle })
        expect(classes(stack.html, 'redeem-form')).toEqual(['ui-form'])
    })
})

describe('FormField text attributes', () => {
    test('given attributes are rendered on the input', async () => {
        const page = await render({ status: formIdle })
        const code = page.getByRole('textbox', 'Code').attributes
        expect(code).toMatchObject({
            maxlength: '9',
            inputmode: 'text',
            autocapitalize: 'characters',
            spellcheck: 'false',
            placeholder: 'K4F7-9QXM',
        })
    })

    test('none of them is rendered when not given', async () => {
        const note = (await render({ status: formIdle })).getByRole(
            'textbox',
            'Note'
        ).attributes
        for (const name of [
            'maxlength',
            'inputmode',
            'autocapitalize',
            'spellcheck',
            'placeholder',
        ])
            expect({ name, present: name in note }).toEqual({
                name,
                present: false,
            })
    })
})
