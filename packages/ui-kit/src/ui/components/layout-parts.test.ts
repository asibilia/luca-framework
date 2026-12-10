import { describe, expect, test } from 'bun:test'

import { renderHtml } from '../../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the views with the kit's
// own preload before importing them.
await import('../../test/solid-preload.ts')
const { ClassicStackView, LayoutPartsView } =
    await import('../../../testing/layout-view.tsx')

/** Markup with Solid's hydration keys and markers left out. */
const bare = (html: string) =>
    html.replace(/ _hk=[^ >]+/g, '').replace(/<!--[$/]-->/g, '')

describe('Stack', () => {
    test("today's props render today's markup", () => {
        expect(
            bare(renderHtml({ view: ClassicStackView, state: null }).html)
        ).toBe(
            '<div class="ui-stack ui-stack--row ui-stack--gap-md ui-stack--align-center ui-stack--justify-between"><span>a</span></div>'
        )
    })

    const html = bare(renderHtml({ view: LayoutPartsView, state: null }).html)

    test('stackBelow wraps the row in its container frame, with the new gap, align, justify and wrap classes', () => {
        expect(html).toContain(
            '<div class="ui-stack-frame"><div class="ui-stack ui-stack--row ui-stack--gap-xl ui-stack--align-baseline ui-stack--justify-around ui-stack--nowrap ui-stack--below-sm">'
        )
        expect(html).toContain(
            '<div class="ui-stack ui-stack--gap-none ui-stack--align-end ui-stack--justify-center ui-stack--wrap"><span>column</span></div>'
        )
    })

    test('StackItem sizes its child from a closed set', () => {
        expect(html).toContain(
            '<div class="ui-stack-item ui-stack-item--grow ui-stack-item--fixed ui-stack-item--basis-md"><span>grows</span></div>'
        )
    })
})

describe('Grid', () => {
    test('columns="auto" adds its class', () => {
        const html = bare(
            renderHtml({ view: LayoutPartsView, state: null }).html
        )
        expect(html).toContain(
            '<div class="ui-grid ui-grid--cols-auto"><span>tile</span></div>'
        )
    })

    test('2, 3 and 4 drop columns by their own width, with no query', async () => {
        const css = await Bun.file(
            new URL('../styles/layout.css', import.meta.url)
        ).text()
        for (const n of [2, 3, 4])
            expect(css).toMatch(
                new RegExp(
                    `\\.ui-grid--cols-${n} \\{\\s*grid-template-columns: repeat\\(\\s*auto-fill,[^;]*var\\(--ui-grid-min-column\\)[^;]*/ ${n}\\)`
                )
            )
    })
})
