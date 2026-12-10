import { describe, expect, test } from 'bun:test'

import { formIdle, formSubmitting } from '../logic/form-state.ts'
import { err } from '../logic/result.ts'
import { formActionHandler, readFormFlash } from '../server/form-actions.ts'
import { renderHtmlAsync } from '../test/index.ts'

// Plain `bun test` has no Solid preload: compile the view with the kit's own.
await import('../test/solid-preload.ts')
const { FormPartsView } = await import('../../testing/form-parts-view.tsx')

type State = Parameters<typeof FormPartsView>[0]['state']

const render = (state: State, locals?: Record<string, unknown>) =>
    renderHtmlAsync({ view: FormPartsView, state, send: () => {}, locals })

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
        const page = await render({
            status: formSubmitting,
            failedLabel: 'Try again',
        })
        const button = page.getByRole('button', 'Redeeming...')
        expect(button.attributes.disabled).toBeDefined()
        expect(classes(page.html, 'redeem-submit')).toEqual(
            expect.arrayContaining(['ui-button--lg', 'ui-button--full'])
        )
    })

    test('failedLabel is shown on both Failed and Rejected statuses, on JS and no-JS re-render (#981)', async () => {
        const jsFailed = await render({
            status: { _tag: 'Failed', message: 'No match' },
            failedLabel: 'Try again',
        })
        expect(
            jsFailed.getByRole('button', 'Try again').attributes.disabled
        ).toBeUndefined()

        const jsRejected = await render({
            status: {
                _tag: 'Rejected',
                message: 'Check fields',
                field_errors: [{ field: 'code', message: 'Invalid' }],
            },
            failedLabel: 'Try again',
        })
        expect(jsRejected.getByRole('button', 'Try again')).toBeDefined()

        const succeeded = await render({
            status: { _tag: 'Succeeded' },
            failedLabel: 'Try again',
        })
        expect(succeeded.getByRole('button', 'Redeem')).toBeDefined()

        if (!Reflect.has(globalThis, '__SOLID_SECRET__'))
            Reflect.set(
                globalThis,
                '__SOLID_SECRET__',
                'test-secret-0123456789abcdef0123456789abcdef'
            )
        for (const outcome of [
            err({ _tag: 'NotFound', message: 'No match' }),
            err({
                _tag: 'ValidationFailed',
                message: 'Check fields',
                field_errors: [{ field: 'code', message: 'Bad code' }],
            }),
        ]) {
            const fields = { code: 'BADCODE1', _return: '/redeem' }
            const request = new Request(
                'http://127.0.0.1:4849/_server/redeem',
                {
                    method: 'POST',
                    headers: {
                        'content-type': 'application/x-www-form-urlencoded',
                    },
                    body: new URLSearchParams(fields),
                }
            )
            const response = await formActionHandler(outcome, request, [
                new URLSearchParams(fields),
            ])
            const cookie = response.headers
                .getSetCookie()
                .find((c) => c.startsWith('flash='))
            const back = await readFormFlash(
                new Request('http://127.0.0.1:4849/redeem', {
                    headers: { cookie: cookie?.split(';')[0] ?? '' },
                })
            )
            const noJs = await render(
                { status: formIdle, failedLabel: 'Try again' },
                { formFlash: back.flash }
            )
            expect(noJs.getByRole('button', 'Try again')).toBeDefined()
        }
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
