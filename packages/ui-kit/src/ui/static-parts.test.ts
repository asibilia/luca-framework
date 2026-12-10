import { readFileSync } from 'node:fs'

import { describe, expect, test } from 'bun:test'

import { renderHtml } from '../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the views with the kit's
// own preload before importing them.
await import('../test/solid-preload.ts')
const { StaticPartsView, AllIconsView, ImageVariantsView, ICON_NAMES } =
    await import('../../testing/static-parts-view.tsx')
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
    test('draws each of the twenty-three names as an inline SVG in currentColor', () => {
        expect(ICON_NAMES).toHaveLength(23)
        const html = renderHtml({
            view: AllIconsView,
            state: null,
            send: noop,
        }).html
        expect(html.match(/<svg\b/g)).toHaveLength(23)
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
