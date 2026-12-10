import { describe, expect, test } from 'bun:test'

import { renderHtml } from '../../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the views with the kit's
// own preload before importing them.
await import('../../test/solid-preload.ts')
const { DisplayPartsView } =
    await import('../../../testing/display-parts-view.tsx')

const html = renderHtml({ view: DisplayPartsView, state: null }).html.replace(
    / _hk=[^ >]+/g,
    ''
)
/** The opening tag of the element with `data-testid` `id`. */
const tag = (id: string) =>
    new RegExp(`<[a-z]+[^>]*data-testid="${id}"[^>]*>`).exec(html)?.[0] ?? ''

describe('Avatar', () => {
    test('is an image named by its label, with a size class, and no link without href', () => {
        const plain = tag('plain')
        expect(plain).toMatch(/^<span/)
        expect(plain).toContain('role="img"')
        expect(plain).toContain('aria-label="Your account"')
        expect(plain).toMatch(/class="ui-avatar ui-avatar--sm"/)
    })

    test('with href it is a link named by its label, its letters decorative', () => {
        const linked = tag('linked')
        expect(linked).toMatch(/^<a/)
        expect(linked).toContain('href="/account"')
        expect(linked).toContain('aria-label="Lyra\'s account"')
        expect(linked).toMatch(/ui-avatar--xl/)
        expect(linked).toMatch(/ui-avatar--square/)
        expect(html).toMatch(
            /<span class="ui-avatar-initial" aria-hidden="true">lb<\/span>/
        )
    })
})

describe('StatusDot', () => {
    test('has its tone class, an aria-hidden dot and the words', () => {
        expect(tag('on')).toMatch(/class="ui-status-dot ui-status-dot--online"/)
        expect(tag('off')).toMatch(/ui-status-dot--offline/)
        expect(html).toMatch(
            /data-testid="on"[^>]*><span class="ui-status-dot-mark" aria-hidden="true"><\/span><span>Online now<\/span>/
        )
    })
})

describe('Badge', () => {
    test('tone="strong" adds its class', () => {
        expect(tag('owner')).toMatch(/class="ui-badge ui-badge--strong"/)
    })
})

describe('the display stylesheet', () => {
    test('reads the part tokens for each look', async () => {
        const css = await Bun.file(
            new URL('../styles/display.css', import.meta.url)
        ).text()
        for (const token of [
            '--ui-header-display-size',
            '--ui-header-eyebrow-color',
            '--ui-avatar-bg',
            '--ui-avatar-square-radius',
            '--ui-status-dot-online',
            '--ui-status-dot-offline',
            '--ui-badge-strong-bg',
        ])
            expect(css).toContain(`var(${token})`)
    })
})
