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

    test('minColumn adds its class, and the default grid has none', () => {
        const html = bare(
            renderHtml({ view: LayoutPartsView, state: null }).html
        )
        expect(html).toContain(
            '<div class="ui-grid ui-grid--cols-2 ui-grid--min-sm"><span>small</span></div>'
        )
        expect(html).toContain(
            '<div class="ui-grid ui-grid--cols-auto ui-grid--min-lg"><span>large</span></div>'
        )
    })

    test('minColumn reflows 2, 3, 4 and auto by its own token, through one private variable', async () => {
        const read = (name: string) =>
            Bun.file(new URL(`../styles/${name}`, import.meta.url)).text()
        const [layout, base, tokens] = await Promise.all([
            read('layout.css'),
            read('base.css'),
            read('tokens.css'),
        ])
        for (const cols of ['2', '3', '4', 'auto'])
            expect(layout).toMatch(
                new RegExp(
                    `\\.ui-grid--cols-${cols} \\{[^}]*var\\(--ui-grid-min, var\\(--ui-grid-min-column\\)\\)`
                )
            )
        // A nested grid does not inherit its parent's choice.
        expect(base).toMatch(/\.ui-grid \{\s*--ui-grid-min: initial;\s*\}/)
        for (const size of ['sm', 'lg'])
            expect(base).toContain(
                `.ui-grid--min-${size} { --ui-grid-min: var(--ui-grid-min-column-${size}); }`
            )
        expect(tokens).toContain('--ui-grid-min-column-sm: 9rem;')
        expect(tokens).toContain('--ui-grid-min-column-lg: 20rem;')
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

describe('Page', () => {
    const read = (name: string) =>
        Bun.file(new URL(`../styles/${name}`, import.meta.url))
            .text()
            .then((css) => css.replace(/\/\*[^]*?\*\//g, ''))

    test('fills its parent: an inline-size container in a flex parent would shrink to its padding', async () => {
        const rules = [
            ...(await read('layout.css')).matchAll(/\.ui-page \{([^}]*)\}/g),
        ].map((match) => match[1])
        const container = rules.find((body) =>
            body?.includes('container-type: inline-size')
        )
        expect(container).toContain('inline-size: 100%')
    })

    test('its side padding is a token, 24px by default', async () => {
        const page =
            /\.ui-page \{([^}]*)\}/.exec(await read('components.css'))?.[1] ??
            ''
        expect(page).toContain(
            'padding: var(--ui-page-padding-top) var(--ui-page-padding-inline) var(--ui-page-padding-bottom)'
        )
        expect(await read('tokens.css')).toContain(
            '--ui-page-padding-inline: 24px;'
        )
    })
})

describe('Card', () => {
    const html = bare(renderHtml({ view: LayoutPartsView, state: null }).html)

    test('tone="warning" adds its class', () => {
        expect(html).toMatch(
            /<article data-testid="warning" class="ui-card ui-card--warning">/
        )
    })

    test("each tone reads its border and fill tokens, which default to today's look", async () => {
        const read = (name: string) =>
            Bun.file(new URL(`../styles/${name}`, import.meta.url)).text()
        const [css, tokens] = await Promise.all([
            read('components.css'),
            read('tokens.css'),
        ])
        const mix: Record<string, string> = {
            accent: '35%',
            success: '35%',
            warning: '40%',
            danger: '40%',
            violet: '40%',
        }
        for (const [tone, percent] of Object.entries(mix)) {
            const rule =
                new RegExp(`\\.ui-card--${tone} \\{([^}]*)\\}`).exec(
                    css
                )?.[1] ?? ''
            expect(rule).toContain(
                `border-color: var(--ui-card-${tone}-border)`
            )
            expect(rule).toContain(`background: var(--ui-card-${tone}-bg)`)
            expect(tokens).toContain(
                `--ui-card-${tone}-border: color-mix(in srgb, var(--${tone}) ${percent}, transparent);`
            )
            expect(tokens).toContain(
                `--ui-card-${tone}-bg: var(--bg-elevated);`
            )
        }
    })
})
