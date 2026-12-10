import { readFileSync } from 'node:fs'

import { describe, expect, test } from 'bun:test'

import { renderHtml } from '../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the views with the kit's
// own preload before importing them.
await import('../test/solid-preload.ts')
const {
    StaticPartsView,
    AllIconsView,
    ImageVariantsView,
    ImageFallbackView,
    ICON_NAMES,
} = await import('../../testing/static-parts-view.tsx')
const ui = await import('./index.ts')

const noop = () => {}

describe('static parts: /ui exports', () => {
    test('exports Disclosure, Progress, Image and Icon', () => {
        expect(ui.Disclosure).toBeFunction()
        expect(ui.Progress).toBeFunction()
        expect(ui.Image).toBeFunction()
        expect(ui.Icon).toBeFunction()
    })
})

describe('static parts: server markup', () => {
    const page = renderHtml({ view: StaticPartsView, state: null, send: noop })

    test('Disclosure renders details with a summary, and its content is in the HTML while closed', () => {
        expect(page.html).toMatch(/<details(?![^>]*\sopen)[^>]*>/)
        expect(page.html).toMatch(
            /<summary[^>]*>[^]*More details[^]*<\/summary>/
        )
        expect(page.html).toContain('Hidden but present')
    })

    test('Progress renders a progress element with value and max', () => {
        const tag = /<progress\b[^>]*>/.exec(page.html)?.[0] ?? ''
        expect(tag).toMatch(/value="30"/)
        expect(tag).toMatch(/max="120"/)
    })

    test('Icon with a label has that accessible name; without one it is aria-hidden', () => {
        const svgs = page.html.match(/<svg\b[^>]*>/g) ?? []
        expect(svgs).toHaveLength(2)
        expect(svgs[0]).toMatch(/aria-label="Close dialog"/)
        expect(svgs[0]).not.toMatch(/aria-hidden="true"/)
        expect(svgs[1]).toMatch(/aria-hidden="true"/)
        expect(svgs[1]).not.toMatch(/aria-label/)
    })

    test('Image renders width, height and alt', () => {
        const tag = /<img\b[^>]*>/.exec(page.html)?.[0] ?? ''
        expect(tag).toMatch(/width="64"/)
        expect(tag).toMatch(/height="32"/)
        expect(tag).toMatch(/alt="Gear art"/)
    })

    test('none of them render a style attribute', () => {
        expect(page.html).not.toMatch(/\sstyle=/)
        const icons = renderHtml({
            view: AllIconsView,
            state: null,
            send: noop,
        })
        expect(icons.html).not.toMatch(/\sstyle=/)
    })
})

describe('static parts: Icon names', () => {
    test('draws each of the twenty-six names as an inline SVG in currentColor', () => {
        expect(ICON_NAMES).toHaveLength(26)
        const html = renderHtml({
            view: AllIconsView,
            state: null,
            send: noop,
        }).html
        expect(html.match(/<svg\b/g)).toHaveLength(26)
        expect(html).toContain('currentColor')
        expect(html).not.toMatch(/<img\b/)
    })
})

describe('Image: pixel art and loading', () => {
    const view = ImageVariantsView
    const { html } = renderHtml({ view, state: null, send: noop })
    const tags = html.match(/<img\b[^>]*>/g) ?? []
    const tagOf = (alt: string) => {
        const needle = `alt="${alt}"`
        return tags.find((t) => t.includes(needle)) ?? ''
    }

    test('Image pixelated adds a class, and plain keeps ui-image', () => {
        const pixel = 'class="ui-image ui-image--pixelated"'
        expect(tagOf('Pixel')).toContain(pixel)
        expect(tagOf('Plain')).toContain('class="ui-image"')
    })

    test('Image loads lazily by default and eagerly when asked', () => {
        expect(tagOf('Plain')).toContain('loading="lazy"')
        expect(tagOf('Eager')).toContain('loading="eager"')
        expect(tagOf('Plain')).toContain('decoding="async"')
        expect(tagOf('Plain')).not.toContain('style=')
    })

    test('components.css has the .ui-image--pixelated rule', () => {
        const url = new URL('./styles/components.css', import.meta.url)
        const css = readFileSync(url, 'utf8')
        const rule = /\.ui-image--pixelated\s*\{[^}]*image-rendering:/
        expect(css).toMatch(rule)
        expect(css).toMatch(/image-rendering:\s*pixelated;/)
    })

    test('Image JSDoc names the lazy default and eager for first screen', () => {
        const url = new URL('./components/static.tsx', import.meta.url)
        const src = readFileSync(url, 'utf8')
        const re = /\/\*\*((?:(?!\*\/)[^])*)\*\/\s*export function Image\b/
        const doc = re.exec(src)?.[1]
        expect(doc).toBeDefined()
        expect(doc).toMatch(/loading/)
        expect(doc).toMatch(/'lazy'/)
        expect(doc).toMatch(/'eager'/)
        expect(doc).toMatch(/first screen/)
    })
})

describe('Image: fallback', () => {
    /** Markup with Solid's hydration keys and markers left out. */
    const bare = (html: string) =>
        html.replace(/ _hk=[^ >]+/g, '').replace(/<!--[$/]-->/g, '')

    test('without fallback it is exactly the bare <img> it was', () => {
        const html = bare(
            renderHtml({ view: StaticPartsView, state: null, send: noop }).html
        )
        expect(html).toContain(
            '<img class="ui-image" src="/art.png" alt="Gear art" width="64" height="32" loading="lazy" decoding="async">'
        )
        expect(html).not.toContain('ui-image-frame')
    })

    const html = bare(
        renderHtml({ view: ImageFallbackView, state: null, send: noop }).html
    )

    test('with fallback: a frame sized by a hidden svg, holding the <img> and an aria-hidden label', () => {
        expect(html).toContain(
            '<span class="ui-image-frame"><svg class="ui-image-panel" width="96" height="80" viewBox="0 0 96 80" aria-hidden="true"></svg><img class="ui-image" src="/mon.png" alt="Pikachu" width="96" height="80" loading="lazy" decoding="async" data-fallback="Pikachu"><span class="ui-image-fallback" aria-hidden="true">Pikachu</span></span>'
        )
    })

    test('with fallback and no src: a sized svg panel named by alt, the label, and no <img>', () => {
        const frame =
            /<span class="ui-image-frame ui-image-frame--empty">[^]*?<\/span><\/span>/.exec(
                html
            )?.[0] ?? ''
        expect(frame).toContain(
            '<svg class="ui-image-panel" width="48" height="40" viewBox="0 0 48 40" role="img" aria-label="No picture yet"></svg>'
        )
        expect(frame).toContain(
            '<span class="ui-image-fallback" aria-hidden="true">Eevee</span>'
        )
        expect(frame).not.toContain('<img')
    })

    test('the frame hides a failed picture and shows the panel; broken images are covered with JS off', async () => {
        const css = await Bun.file(
            new URL('./styles/display.css', import.meta.url)
        ).text()
        expect(css).toMatch(
            /\.ui-image-frame\[data-ui-image="failed"\] > \.ui-image \{\s*visibility: hidden;/
        )
        expect(css).toMatch(
            /\.ui-image::after \{[^}]*content: attr\(data-fallback\)/
        )
        expect(css).toContain('var(--ui-image-fallback-bg)')
    })

    test("the no-JS panel over a broken image is square, so Chromium's broken-image icon in the corner stays covered (#44)", async () => {
        const css = (
            await Bun.file(
                new URL('./styles/display.css', import.meta.url)
            ).text()
        ).replace(/\/\*[^]*?\*\//g, '')
        const before =
            /\.ui-image-frame > \.ui-image::before \{([^}]*)\}/.exec(
                css
            )?.[1] ?? ''
        expect(before).toContain('inset: 0;')
        expect(before).toContain('border-radius: 0;')
        expect(before).not.toContain('--ui-image-fallback-radius')
    })
})
