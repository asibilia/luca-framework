import { describe, expect, test } from 'bun:test'

import { formIdle } from '../logic/form-state.ts'
import { err } from '../logic/result.ts'
import { formActionHandler, readFormFlash } from '../server/form-actions.ts'
import { renderHtmlAsync } from '../test/index.ts'

// Plain `bun test` has no Solid preload: compile the view with the kit's own.
await import('../test/solid-preload.ts')
const { FormFieldsView } = await import('../../testing/form-fields-view.tsx')
const { codeBoxes } = await import('./form-fields.tsx')

type Status = Parameters<typeof FormFieldsView>[0]['state']['status']

const render = (status: Status, locals?: Record<string, unknown>) =>
    renderHtmlAsync({
        view: FormFieldsView,
        state: { status },
        send: () => {},
        locals,
    })

const rejected = (field_errors: { field: string; message: string }[]) =>
    ({ _tag: 'Rejected', message: 'Check the form', field_errors }) as const

/** The opening tag of the element with `testId`. */
const tag = (html: string, testId: string) =>
    new RegExp(`<[a-z]+\\b[^>]*data-testid="${testId}"[^>]*>`).exec(
        html
    )?.[0] ?? ''

describe('FormTextArea', () => {
    test('a labelled <textarea> posting under its name, with its maxlength and rows', async () => {
        const page = await render(formIdle)
        const area = page.getByRole('textbox', 'How did you hear about us?')
        expect(area.tagName).toBe('TEXTAREA')
        expect(area.attributes).toMatchObject({
            name: 'heard_from',
            maxlength: '200',
            rows: '3',
        })
    })

    test('its field error shows under it and marks it invalid', async () => {
        const page = await render(
            rejected([
                { field: 'heard_from', message: 'At most 200 characters' },
            ])
        )
        expect(page.html).toContain('At most 200 characters')
        expect(tag(page.html, 'heard-from')).toContain('aria-invalid="true"')
    })
})

describe('FormCodeField', () => {
    test('one real input for the code, and length boxes hidden from assistive tech', async () => {
        const page = await render(formIdle)
        const input = page.getByRole('textbox', 'Code on your BLOCK')
        expect(input.attributes).toMatchObject({
            name: 'code',
            autocomplete: 'one-time-code',
            autocapitalize: 'characters',
            spellcheck: 'false',
            // Eight characters, the one gap between groups and two spare:
            // a pasted "ABCD-EFGH" or "ABCD - EFGH" fits whole (#961).
            maxlength: '11',
        })
        // Eight boxes for the code, and six for the ungrouped PIN.
        expect(page.html.match(/class="ui-code-field-box[ "]/g)?.length).toBe(
            14
        )
        expect(page.html).toMatch(
            /<div class="ui-code-field-boxes" aria-hidden="true">/
        )
    })

    test('the gap is drawn after each group but the last', async () => {
        const page = await render(formIdle)
        expect(page.html.match(/ui-code-field-box--group-end/g)?.length).toBe(1)
        expect(
            codeBoxes({ length: 8, groups: [4, 4] }).boxes.map(
                (b) => b.groupEnd
            )
        ).toEqual([false, false, false, true, false, false, false, false])
        expect(
            codeBoxes({ length: 6, groups: [2, 2, 2] })
                .boxes.filter((b) => b.groupEnd)
                .map((b) => b.id)
        ).toEqual(['1', '3'])
        expect(codeBoxes({ length: 4 }).boxes.some((b) => b.groupEnd)).toBe(
            false
        )
    })

    test('maxLength is the length, plus one per gap between groups, plus two spare', () => {
        expect(codeBoxes({ length: 8, groups: [4, 4] }).maxLength).toBe(11)
        expect(codeBoxes({ length: 6, groups: [2, 2, 2] }).maxLength).toBe(10)
        // No groups: still room for a pasted "123 456".
        expect(codeBoxes({ length: 6 }).maxLength).toBe(8)
        expect('123 456'.length).toBeLessThanOrEqual(
            codeBoxes({ length: 6 }).maxLength
        )
        // Groups past the length draw no gap, so they add none.
        expect(codeBoxes({ length: 4, groups: [4, 4] }).maxLength).toBe(6)
    })

    test('the input is wider than its boxes by a fixed margin, so a pasted separator never scrolls it', async () => {
        const css = await Bun.file(
            new URL('../ui/styles/fields.css', import.meta.url)
        ).text()
        const input = /\.ui-code-field-input \{([^}]*)\}/.exec(css)?.[1] ?? ''
        expect(input).toContain('width: calc(100% + 12ch)')
    })

    test('required sets minlength to length; non-required omits minlength (#981)', async () => {
        const page = await render(formIdle)
        const requiredCode = page.getByRole('textbox', 'Code on your BLOCK')
        expect(requiredCode.attributes.required).toBeDefined()
        expect(requiredCode.attributes.minlength).toBe('8')
        const optionalPin = page.getByRole('textbox', 'Six-digit PIN')
        expect(optionalPin.attributes.required).toBeUndefined()
        expect(optionalPin.attributes.minlength).toBeUndefined()
    })

    test('marks boxes with ui-code-field--failed on Failed and Rejected statuses, on JS and no-JS re-render (#981)', async () => {
        const idle = await render(formIdle)
        expect(idle.html).not.toContain('ui-code-field--failed')

        const jsFailed = await render({
            _tag: 'Failed',
            message: 'That code does not match a BLOCK.',
        })
        expect(jsFailed.html).toContain(
            'class="ui-code-field ui-code-field--failed"'
        )

        const jsRejected = await render(
            rejected([{ field: 'heard_from', message: 'Too long' }])
        )
        expect(jsRejected.html).toContain(
            'class="ui-code-field ui-code-field--failed"'
        )

        if (!Reflect.has(globalThis, '__SOLID_SECRET__'))
            Reflect.set(
                globalThis,
                '__SOLID_SECRET__',
                'test-secret-0123456789abcdef0123456789abcdef'
            )
        for (const outcome of [
            err({ _tag: 'InvalidCode', message: 'Not found' }),
            err({
                _tag: 'ValidationFailed',
                message: 'Check fields',
                field_errors: [{ field: 'code', message: 'Wrong' }],
            }),
        ]) {
            const fields = { code: 'BADCODE1', _return: '/join' }
            const request = new Request('http://127.0.0.1:4849/_server/join', {
                method: 'POST',
                headers: {
                    'content-type': 'application/x-www-form-urlencoded',
                },
                body: new URLSearchParams(fields),
            })
            const response = await formActionHandler(outcome, request, [
                new URLSearchParams(fields),
            ])
            const cookie = response.headers
                .getSetCookie()
                .find((c) => c.startsWith('flash='))
            const back = await readFormFlash(
                new Request('http://127.0.0.1:4849/join', {
                    headers: { cookie: cookie?.split(';')[0] ?? '' },
                })
            )
            const noJs = await render(formIdle, { formFlash: back.flash })
            expect(noJs.html).toContain(
                'class="ui-code-field ui-code-field--failed"'
            )
        }
    })
})

describe('FormChoiceTiles and FormSegmentedControl', () => {
    test('tiles are native radios of one name, the initial one checked, each with its media', async () => {
        const page = await render(formIdle)
        for (const label of ['Ember', 'Frost', 'Moss'])
            expect(page.getByRole('radio', label).attributes.name).toBe('look')
        expect(
            page.getByRole('radio', 'Frost').attributes.checked
        ).toBeDefined()
        expect(
            page.getByRole('radio', 'Ember').attributes.checked
        ).toBeUndefined()
        for (const look of ['ember', 'frost', 'moss'])
            expect(page.html).toContain(`data-testid="media-${look}"`)
        expect(page.html).toContain('ui-choice-tiles-grid--3')
    })

    test('the aside option is a radio of the same name, outside the segment row', async () => {
        const page = await render(formIdle)
        const aside = page.getByRole('radio', 'Haven’t used it')
        expect(aside.attributes.name).toBe('rating')
        expect(page.getByRole('radio', '2').attributes.name).toBe('rating')
        expect(page.html).toMatch(
            /<div [^>]*class="ui-segmented-aside"><label [^>]*class="ui-segmented-option ui-segmented-option--aside">/
        )
        // The segments are the fieldset's own children; the aside is in its own box.
        expect(page.html).not.toMatch(/ui-segmented-aside[^]*value="2"/)
    })

    test('their field errors show under them', async () => {
        const page = await render(
            rejected([
                { field: 'look', message: 'Pick a look' },
                { field: 'rating', message: 'Rate it' },
            ])
        )
        expect(page.html).toContain('Rate it')
        expect(page.html).toMatch(/role="alert"[^>]*>Pick a look</)
    })
})

describe('no JS: a failed post comes back with what was typed', () => {
    test('the text area, the code, the tile and the aside option keep their posted values', async () => {
        if (!Reflect.has(globalThis, '__SOLID_SECRET__'))
            Reflect.set(
                globalThis,
                '__SOLID_SECRET__',
                'test-secret-0123456789abcdef0123456789abcdef'
            )
        const fields = {
            heard_from: 'A friend on the bus',
            code: 'K4F79QXZ',
            look: 'moss',
            rating: 'none',
            _return: '/join',
        }
        const request = new Request('http://127.0.0.1:4849/_server/join', {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams(fields),
        })
        const failed = err({
            _tag: 'ValidationFailed',
            message: 'x',
            field_errors: [{ field: 'code', message: 'That code didn’t work' }],
        })
        const response = await formActionHandler(failed, request, [
            new URLSearchParams(fields),
        ])
        const cookie = response.headers
            .getSetCookie()
            .find((c) => c.startsWith('flash='))
        const back = await readFormFlash(
            new Request('http://127.0.0.1:4849/join', {
                headers: { cookie: cookie?.split(';')[0] ?? '' },
            })
        )
        const page = await render(formIdle, { formFlash: back.flash })
        expect(page.html).toMatch(
            /<textarea[^>]*>A friend on the bus<\/textarea>/
        )
        expect(
            page.getByRole('textbox', 'Code on your BLOCK').attributes.value
        ).toBe('K4F79QXZ')
        expect(page.html).toContain('That code didn’t work')
        expect(page.getByRole('radio', 'Moss').attributes.checked).toBeDefined()
        expect(
            page.getByRole('radio', 'Frost').attributes.checked
        ).toBeUndefined()
        expect(
            page.getByRole('radio', 'Haven’t used it').attributes.checked
        ).toBeDefined()
    })
})

describe('no JS: codes pasted with their separators', () => {
    test('"ABCD-EFGH" and an ungrouped "123 456" post whole and come back whole, within the maxlength', async () => {
        if (!Reflect.has(globalThis, '__SOLID_SECRET__'))
            Reflect.set(
                globalThis,
                '__SOLID_SECRET__',
                'test-secret-0123456789abcdef0123456789abcdef'
            )
        const fields = { code: 'ABCD-EFGH', pin: '123 456', _return: '/join' }
        const request = new Request('http://127.0.0.1:4849/_server/join', {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams(fields),
        })
        const failed = err({
            _tag: 'ValidationFailed',
            message: 'x',
            field_errors: [{ field: 'code', message: 'That code didn’t work' }],
        })
        const response = await formActionHandler(failed, request, [
            new URLSearchParams(fields),
        ])
        const cookie = response.headers
            .getSetCookie()
            .find((c) => c.startsWith('flash='))
        const back = await readFormFlash(
            new Request('http://127.0.0.1:4849/join', {
                headers: { cookie: cookie?.split(';')[0] ?? '' },
            })
        )
        const page = await render(formIdle, { formFlash: back.flash })
        const input = page.getByRole('textbox', 'Code on your BLOCK')
        expect(input.attributes.value).toBe('ABCD-EFGH')
        expect(fields.code.length).toBeLessThanOrEqual(
            Number(input.attributes.maxlength)
        )
        const pin = page.getByRole('textbox', 'Six-digit PIN')
        expect(pin.attributes.value).toBe('123 456')
        expect(fields.pin.length).toBeLessThanOrEqual(
            Number(pin.attributes.maxlength)
        )
    })
})
