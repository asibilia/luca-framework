import { describe, expect, test } from 'bun:test'

import { formIdle, formStatusOf } from '../logic/form-state.ts'
import { err } from '../logic/result.ts'
import { renderHtmlAsync } from '../test/index.ts'

// Plain `bun test` has no Solid preload: compile the view with the kit's own.
await import('../test/solid-preload.ts')
const { FormOptionsView } = await import('../../testing/form-options-view.tsx')

type Status = Parameters<typeof FormOptionsView>[0]['state']['status']

/** The page, its markup without hydration keys and markers. */
const render = async (status: Status, locals?: Record<string, unknown>) => {
    const page = await renderHtmlAsync({
        view: FormOptionsView,
        state: { status },
        send: () => {},
        locals,
    })
    const html = page.html
        .replace(/ _hk=[^ >]+/g, '')
        .replace(/<!--[^>]*-->/g, '')
    return { html, getByRole: page.getByRole }
}

const failed = (tag: string, message: string) =>
    formStatusOf(err({ _tag: tag, message }))

/** A no-JS post that came back refused with `tag`. */
const flashOf = (tag: string, message: string) => ({
    formFlash: {
        action: '/_server/add-block',
        values: {},
        outcome: {
            _tag: 'Returned',
            result: { _tag: 'Err', error: { _tag: tag, message } },
        },
    },
})

describe('errorTitle by error tag (#22)', () => {
    test("the model's failure shows its tag's title", async () => {
        const page = await render(failed('RateLimited', 'Try again later.'))
        expect(page.html).toContain('Too many tries. Wait a minute.')
        expect(page.html).not.toContain("That code doesn't match a BLOCK.")
    })

    test("a no-JS post's failure shows its tag's title too", async () => {
        const page = await render(
            formIdle,
            flashOf('BlockNotFound', 'No BLOCK has that code.')
        )
        expect(page.html).toContain("That code doesn't match a BLOCK.")
        expect(page.html).toContain('No BLOCK has that code.')
    })

    test("a tag with no title keeps the kit's default", async () => {
        const page = await render(failed('Unexpected', 'Something broke.'))
        expect(page.html).toContain("Couldn't submit")
    })
})

describe('hideLabel and optional (#20)', () => {
    test('a hidden label is still the field name, drawn for screen readers only', async () => {
        const page = await render(formIdle)
        expect(
            page.getByRole('textbox', 'Email to invite').attributes.name
        ).toBe('invite')
        expect(page.html).toMatch(
            /<label class="ui-field-label kit-sr-only" for="[^"]*-invite">Email to invite<\/label>/
        )
    })

    test('optional draws its words after the label, a separate word in the name', async () => {
        const page = await render(formIdle)
        expect(page.html).toMatch(
            />Why do you want in\? <span class="ui-field-optional">Optional<\/span><\/label>/
        )
        expect(
            page.getByRole('textbox', 'Why do you want in? Optional').attributes
                .name
        ).toBe('why')
        expect(page.getByRole('textbox', 'Code Optional').attributes.name).toBe(
            'code'
        )
        expect(page.html).toMatch(
            /<legend class="ui-field-label">Balance <span class="ui-field-optional">Optional<\/span><\/legend>/
        )
    })

    test('FormChoiceTiles hides its legend and passes a full-width option through', async () => {
        const page = await render(formIdle)
        expect(page.html).toContain(
            '<legend class="ui-field-label kit-sr-only">Pick a look</legend>'
        )
        expect(page.html).toContain(
            'class="ui-choice-tile ui-choice-tile--full"'
        )
    })

    test('FormSegmentedControl takes the track variant', async () => {
        const page = await render(formIdle)
        expect(page.html).toContain('class="ui-segmented ui-segmented--track"')
    })

    test('a StickyBottomBar inside the form holds its submit', async () => {
        const page = await render(formIdle)
        expect(page.html).toMatch(
            /<div class="ui-bottom-bar">[^]*<button type="submit"/
        )
    })
})
