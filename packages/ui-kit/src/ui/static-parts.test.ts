import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { renderHtml } from '../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the views with the kit's
// own preload before importing them.
await import('../test/solid-preload.ts')
const { StaticPartsView, AllIconsView, ICON_NAMES } =
    await import('../../testing/static-parts-view.tsx')
const ui = await import('./index.ts')

const KIT_DIR = join(import.meta.dir, '../..')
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
    test('draws each of the twelve names as an inline SVG in currentColor', () => {
        expect(ICON_NAMES).toHaveLength(12)
        const html = renderHtml({
            view: AllIconsView,
            state: null,
            send: noop,
        }).html
        expect(html.match(/<svg\b/g)).toHaveLength(12)
        expect(html).toContain('currentColor')
        expect(html).not.toMatch(/<img\b/)
    })
})

describe('static parts: types', () => {
    test('a missing width, height or alt on Image, and an unknown Icon name, are type errors', () => {
        const proc = Bun.spawnSync(
            [
                process.execPath,
                'x',
                '--bun',
                'tsc',
                '--noEmit',
                '-p',
                'packages/ui-kit',
            ],
            {
                cwd: join(KIT_DIR, '../..'),
                stdout: 'pipe',
                stderr: 'pipe',
            }
        )
        const mine = proc.stdout
            .toString()
            .split('\n')
            .filter((line) => line.includes('static-parts.check.tsx'))
        expect(mine).toEqual([])
    }, 120_000)
})
