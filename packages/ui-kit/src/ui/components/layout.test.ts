import { describe, expect, test } from 'bun:test'

import { renderHtml } from '../../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the views with the kit's
// own preload before importing them.
await import('../../test/solid-preload.ts')
const { DocumentShell } = await import('../index.ts')

const shell = () => DocumentShell({ lang: 'en', children: 'Hello' })

/** The attributes of the rendered `<html>` element, by name. */
function htmlAttributes(request?: Request): Record<string, string> {
    const page = renderHtml({ view: shell, state: null, request })
    const tag = /<html\b[^>]*>/.exec(page.html)?.[0] ?? ''
    const attributes: Record<string, string> = {}
    for (const match of tag.matchAll(/\s([a-z-]+)(?:="([^"]*)")?/g))
        attributes[match[1] ?? ''] = match[2] ?? ''
    return attributes
}

describe('DocumentShell: the ui_theme cookie', () => {
    test('writes data-theme on html from the request cookie, and none for a request with no cookie or no request', () => {
        const request = new Request('https://example.com/', {
            headers: { Cookie: 'ui_theme=light' },
        })
        expect(htmlAttributes(request)).toEqual({
            lang: 'en',
            'data-theme': 'light',
        })
        expect(
            htmlAttributes(new Request('https://example.com/'))
        ).not.toHaveProperty('data-theme')
        expect(htmlAttributes()).not.toHaveProperty('data-theme')
        expect(htmlAttributes()).toHaveProperty('lang', 'en')
    })
})

/** Markup with Solid's hydration keys and markers left out. */
const bare = (html: string) =>
    html.replace(/ _hk=[^ >]+/g, '').replace(/<!--[$/]-->/g, '')

describe('Header', () => {
    test("today's props render today's markup", async () => {
        const { ClassicHeaderView } =
            await import('../../../testing/display-parts-view.tsx')
        const html = renderHtml({ view: ClassicHeaderView, state: null }).html
        expect(bare(html)).toBe(
            '<header class="ui-header"><div class="ui-header-main"><h1 class="ui-heading ui-heading--1">Plans</h1><p class="ui-text ui-text--muted">All of them</p><div class="ui-header-meta"><span class="ui-badge ui-badge--info">3</span></div></div><div class="ui-header-meta">Act</div></header>'
        )
    })

    test('plain, display, eyebrow and back: back link, eyebrow, h1, lede in order, no card', async () => {
        const { PageHeadView } =
            await import('../../../testing/display-parts-view.tsx')
        const html = bare(renderHtml({ view: PageHeadView, state: null }).html)
        expect(html).toMatch(/^<header class="ui-header ui-header--plain">/)
        const order = [
            '<a class="ui-header-back" href="/trainers">',
            '<p class="ui-header-eyebrow">Step 2 of 3</p>',
            '<h1 class="ui-heading ui-heading--1 ui-header-title--display">Pick a starter</h1>',
            '<p class="ui-text ui-text--muted ui-header-lede">You can change it later.</p>',
        ].map((part) => html.indexOf(part))
        expect(order.every((at) => at >= 0)).toBe(true)
        expect([...order].sort((a, b) => a - b)).toEqual(order)
        expect(html).toMatch(/ui-header-back[^]*aria-hidden="true"[^]*Trainers/)
    })
})
